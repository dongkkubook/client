// 서버와 함께 이야기를 만든다. 화면은 그대로 쓰고, 다음에 갈 화면과 거기에 쓸 글을 서버의 장면에 맞춘다.
// 서버가 장면을 만드는 동안에는 로딩창을 띄운다(app/engine.ts의 wait). 고른 아이가 없으면(로그인 전 개발 화면) 정해진 이야기 그대로다.
import { ApiError } from '../../api/request'
import { OFFLINE, passing } from '../../api/offline'
import { SCREEN } from '../../figma/ids'
import { storyClient, type Scene } from '../../api/storyClient'
import { createId } from '../../api/createId'
import { cloudStepOf } from './cloudScreens'
import { askOf, isRiver, TALES, tellOf, type Tale, type Telling } from './live'
import { isOver, sceneOf } from './stageControl'

/** 만드는 중인 장면을 다시 물어보는 간격과, 인터넷이 끊겼을 때 다시 해 보는 간격(ms) */
const POLL_MS = 1000
const RETRY_MS = 3000

const NO_CONSENT = '어른에게 먼저 물어봐 주세요'
const BROKEN = '이야기를 처음부터 다시 해 볼까요?'

/** 무엇을 기다리는지: first 첫 장면, answer 아이의 답으로 만드는 장면, between 묻지 않고 이어지는 장면 */
export type Waiting = 'first' | 'answer' | 'between'

export type LiveHost = {
  child(): string
  cur(): string | null
  go(id: string): void
  toast(text: string): void
  /** 서버를 기다리기 시작했다. place는 기다리다 뒤로를 누르면 나가기를 물을 장면이고, now면 이미 기다리던 중이다. null이면 더 기다리지 않는다 */
  wait(what: Waiting | null, place?: string, now?: boolean): void
  /** 방금 그린 그림(PNG). 말로 답했으면 null */
  drawing(): Promise<Blob | null>
  /** 말로 답한 것을 서버가 그린 그림을 받는다. 돌려준 것을 부르면 새 친구가 된다. null이면 친구 없이 간다 */
  paint(url: string | null): Promise<() => void>
  /** 새 이야기를 시작한다 */
  begin(): void
}

type Run = {
  tale: Tale
  /** 이야기를 고른 화면 */
  from: string | null
  id: string
  /** 떠나면 하던 요청을 그만둔다 */
  left: AbortController
  outline: string[]
  /** 서버의 지금 장면. 다 만들었으면 null */
  scene?: Scene | null
  /** 화면에 보이는 장면과, 몇째 글인지 */
  shown?: Scene
  page: number
  again: boolean
  book: string[]
  /** 마지막 답이 말이면 그 말. 그려서 답했으면 비운다 */
  said?: string
  /** 받아 온 서버의 그림과, 화면이 바뀔 때 새 친구로 바꾸는 일 */
  painted?: string
  dress?: () => void
  /** 답한 장면들과, 거기에 나온 앞 답의 그림들 */
  answered: string[]
  old: Set<string>
  busy: boolean
  /** 서버를 기다리느라 아직 못 간 화면 */
  wanted: string | null
}

const picturesOf = ({ actors }: Scene) => actors?.flatMap(({ role, asset }) => (role === 'drawn' && asset ? asset : [])) ?? []
const messageOf = (error: unknown) => (passing(error) ? OFFLINE : error instanceof ApiError && error.code === 'CONSENT_REQUIRED' ? NO_CONSENT : BROKEN)

export function createLiveStory(host: LiveHost, client = storyClient) {
  let run: Run | null = null

  const stop = () => {
    run?.left.abort()
    run = null
  }
  const wait = (ms: number, { signal }: AbortController) =>
    new Promise<void>((done, fail) => {
      const timer = setTimeout(done, ms)
      signal.addEventListener('abort', () => { clearTimeout(timer); fail(signal.reason) }, { once: true })
    })

  /** 인터넷이 끊기면 알리고, 될 때까지 다시 한다. 홈 버튼은 그동안에도 눌린다 */
  const keep = async <T>(mine: Run, ask: () => Promise<T>): Promise<T> => {
    for (;;) {
      try {
        return await ask()
      } catch (error) {
        mine.left.signal.throwIfAborted()
        if (!passing(error)) throw error
        host.toast(OFFLINE)
        await wait(RETRY_MS, mine.left)
      }
    }
  }
  /** 시작이 늦을 뿐이면(TIMEOUT) 될 때까지 다시 부른다. 같은 id라 이야기가 두 개 생기지 않는다. 인터넷이 끊겼으면 고르던 화면에서 다시 누르게 둔다 */
  const open = async (mine: Run) => {
    for (;;) {
      try {
        return await client.start(host.child(), mine.id, mine.tale.classic, mine.left.signal)
      } catch (error) {
        if (mine.left.signal.aborted || !(error instanceof ApiError) || error.code !== 'TIMEOUT') throw error
      }
    }
  }
  /** 장면이 다 만들어질 때까지 본다 */
  const watch = async (mine: Run, id: string) => {
    for (;;) {
      const scene = await keep(mine, () => client.scene(id, mine.left.signal))
      mine.scene = scene
      if (scene.status !== 'generating') return
      await wait(POLL_MS, mine.left)
    }
  }

  /** 앞에서 답한 그림인지. 서버는 새 그림이 없으면 앞 그림을 준다. 늦게 온 그림도 제 장면에 붙으므로 그 장면을 다시 읽는다 */
  const isOld = async (mine: Run, id: string) => {
    if (mine.old.has(id)) return true
    try {
      const before = await Promise.all(mine.answered.slice(0, -1).map((one) => client.scene(one, mine.left.signal)))
      before.flatMap(picturesOf).forEach((one) => mine.old.add(one.asset_id))
      return mine.old.has(id)
    } catch {
      // 모르면 틀린 그림보다 없는 쪽이 낫다. 다음 장면에서 다시 본다
      return true
    }
  }
  /** 말로 답했으면 서버가 그린 그림을 미리 받아 둔다. 늦게 그려졌으면 다음 장면에서 받는다 */
  const fetchPainted = async (mine: Run) => {
    const { scene, said } = mine
    if (!said || scene?.status !== 'ready') return
    const river = isRiver(scene)
    // 앱에 든 고래를 탄다
    if (river && said.includes('고래')) return
    const friend = picturesOf(scene).at(-1)
    const url = friend && friend.asset_id !== mine.painted && !(await isOld(mine, friend.asset_id)) ? friend.cutout_url : null
    mine.left.signal.throwIfAborted()
    if (!url && (mine.painted || !river)) return
    mine.dress = await host.paint(url)
    if (url) mine.painted = friend!.asset_id
    mine.left.signal.throwIfAborted()
  }

  /** 서버의 일을 하고, 그 사이에 못 간 화면이 있으면 간다 */
  const work = (mine: Run, job: () => Promise<void>) => {
    mine.busy = true
    job().then(
      () => {
        mine.busy = false
        if (run === mine) land(mine)
      },
      (error: unknown) => {
        if (run !== mine) return
        stop()
        host.wait(null)
        host.toast(messageOf(error))
        if (mine.shown) host.go(SCREEN.home)
      },
    )
  }
  const land = (mine: Run) => {
    const at = host.cur()
    // 나가기 확인이나 커튼 뒤에 있으면, 이야기로 돌아올 때 간다
    if (!mine.wanted || !at || isOver(at)) return
    // 기다리는 사이에 다른 주인공을 골랐다
    if (!mine.shown && at !== mine.from) {
      host.wait(null)
      return stop()
    }
    const next = decide(mine, mine.wanted)
    if (next) host.go(next)
  }

  const start = (tale: Tale, from: string | null) => {
    stop()
    const mine: Run = { tale, from, id: createId(), left: new AbortController(), outline: [], page: 0, again: false, book: [], answered: [], old: new Set(), busy: false, wanted: null }
    run = mine
    host.begin()
    work(mine, async () => {
      const story = await open(mine)
      mine.outline = story.outline
      await watch(mine, story.current_scene!.id)
    })
    return mine
  }
  /** 아이의 답을 보내고 다음 장면을 기다린다 */
  const send = (mine: Run, asked: Scene, keyword?: string) =>
    work(mine, async () => {
      const { signal } = mine.left
      const drawing = await host.drawing()
      signal.throwIfAborted()
      if (!drawing && !keyword) {
        mine.wanted = mine.tale.question
        return
      }
      Object.assign(mine, { said: drawing ? undefined : keyword, painted: undefined, dress: undefined })
      const answer = drawing ? { drawing, keyword } : { keyword: keyword! }
      let sent = false
      const result = await keep(mine, async () => {
        // 답은 닿았는데 응답만 끊겼을 수 있다. 서버가 아직 기다릴 때만 다시 보낸다
        if (sent && (await client.scene(asked.id, signal)).status !== 'waiting_input') return 'accepted'
        sent = true
        return client.answer(asked.id, answer, signal).catch((error: unknown) => {
          if (error instanceof ApiError && error.code === 'SCENE_NOT_WAITING') return 'accepted' as const
          throw error
        })
      })
      if (result === 'accepted') {
        mine.answered.push(asked.id)
        await watch(mine, asked.id)
        return fetchPainted(mine)
      }
      mine.again = true
      mine.wanted = mine.tale.question
    })

  const questionOf = ({ tale }: Run, scene: Scene) => (isRiver(scene) ? tale.question : askOf(tale.question))
  /** 서버의 지금 장면을 화면에 올린다 */
  const reveal = (mine: Run): string => {
    const { scene, tale } = mine
    if (!scene) return SCREEN.bookCover
    mine.dress?.()
    Object.assign(mine, { shown: scene, page: 0, again: false, dress: undefined })
    if (scene.status === 'waiting_input') return questionOf(mine, scene)
    const text = scene.lines.join(' ')
    mine.book[0] ??= text
    if (scene.question) mine.book[1] = text
    return tellOf(tale.question)
  }
  /** 다음 글이나 다음 장면. 아직이면 null */
  const advance = (mine: Run): string | null => {
    const { shown, scene, tale } = mine
    if (shown?.status === 'ready') {
      if (mine.page + 1 < shown.lines.length) {
        mine.page++
        return tellOf(tale.question)
      }
      if (scene === shown && !mine.busy) {
        work(mine, async () => {
          const story = await keep(mine, () => client.next(mine.id, shown.scene_no, mine.left.signal))
          if (story.current_scene) {
            await watch(mine, story.current_scene.id)
            await fetchPainted(mine)
          } else mine.scene = null
        })
      }
    }
    return mine.busy ? null : reveal(mine)
  }

  /** 아직 못 간 화면이 있으면 기다린다고 알린다 */
  const announce = (mine: Run, from: string | null, now = false) => {
    const { tale, shown, wanted } = mine
    if (!wanted) return
    if (wanted === tale.start) host.wait('first')
    // 답은 질문에서 했다. 그리기나 말하기에서 나가도 질문에서 묻는다
    else if (cloudStepOf(wanted)) host.wait('answer', questionOf(mine, shown!), now)
    else host.wait('between', sceneOf(from!), now)
  }

  /** 이야기의 연결이 가리키는 화면을 서버의 장면에 맞는 화면으로 바꾼다. 아직 갈 수 없으면 null */
  const decide = (mine: Run, to: string): string | null => {
    const { tale, shown } = mine
    const step = cloudStepOf(to)
    let next: string | null = to
    if (to === tale.start) {
      if (mine.busy) next = null
      else reveal(mine)
    } else if (to === tale.event || to === SCREEN.bookCover) next = advance(mine)
    else if (step === 'open') {
      if (mine.busy) next = null
      else {
        reveal(mine)
        // 강은 강을 건너는 장면에만 나온다. 다른 장면은 바로 원래 무대로 간다
        if (mine.shown && !isRiver(mine.shown)) next = tellOf(tale.question)
      }
    } else if (step === 'play') next = shown && isRiver(shown) ? to : tellOf(tale.question)
    else if (!step && shown && to.startsWith(tale.question) && !to.startsWith(askOf(tale.question))) next = to.replace(tale.question, questionOf(mine, shown))
    mine.wanted = next ? null : to
    return next
  }

  const answer = (mine: Run, keyword?: string) => {
    if (mine.shown?.status === 'waiting_input' && !mine.busy) send(mine, mine.shown, keyword)
  }

  return {
    /** 길잡이가 화면을 옮기기 전에 묻는다 (screen-player/guide.ts의 reroute) */
    route(to: string, from: string | null, keyword?: string): string | null {
      if (to === SCREEN.home) stop()
      const tale = TALES.find(({ start: first }) => first === to)
      const over = !!from && isOver(from)
      // 첫 장면의 그림을 받는 사이에 같은 화면에서 또 누른 것은 새 이야기가 아니다
      if (tale && !over && host.child() && (run?.tale !== tale || (run.shown && run.from !== from))) start(tale, from)
      // 나가기 확인이나 커튼을 여는 동안에도 가려던 화면은 잊지 않는다
      if (!run || isOver(to)) return to
      // 나가기 확인이나 커튼에서 이야기로 돌아왔다. 그동안 준비된 화면이 있으면 바로 그리 간다
      if (over && to === sceneOf(from)) {
        const next = run.wanted && decide(run, run.wanted)
        announce(run, to, true)
        return next || to
      }
      // "다 했어요!"를 눌렀다. 답을 보내고 기다린다
      if (cloudStepOf(to) === 'open' && !cloudStepOf(from ?? '')) answer(run, keyword)
      const next = decide(run, to)
      if (!next) announce(run, from)
      return next
    },
    /** 화면이 자리를 잡았다. 나가기 확인에서 돌아오는 사이에 다 만들어졌으면 이어서 간다 */
    settled() {
      if (run?.wanted && !run.busy) land(run)
    },
    /** 아이가 기다리다 그만뒀다 */
    quit: stop,
    /** 구름 놀이(minigames)를 다시 이으면 쓴다. 화면이 바뀐다. 구름에 막 들어왔으면 그림이나 말로 답한 것이다 */
    entered(id: string, from: string | null, keyword?: string) {
      if (!run || cloudStepOf(id) !== 'cloud' || (from && cloudStepOf(sceneOf(from)))) return
      answer(run, keyword)
    },
    /** 다음에 갈 수 있는 화면들. 그림을 미리 받는 데 쓴다 */
    ahead(ids: string[]): string[] {
      if (!run?.shown) return ids
      const { tale, shown, outline } = run
      return [...new Set(ids.flatMap((id) => {
        if (id === tale.event || id === SCREEN.bookCover) return shown.scene_no < outline.length ? [askOf(tale.question), tellOf(tale.question)] : [SCREEN.bookCover]
        return ['open', 'play'].includes(cloudStepOf(id) ?? '') && !isRiver(shown) ? [tellOf(tale.question)] : [id]
      }))]
    },
    /** 화면에 담을 장면. 정해진 이야기면 null */
    now(): Telling | null {
      if (!run?.shown) return null
      const { shown: scene, page, again, book, outline } = run
      const stars = outline.slice(0, scene.scene_no - (scene.status === 'ready' ? 0 : 1)).filter((kind) => kind === 'participate').length
      return { scene, page, again, stars, book }
    },
    dispose: stop,
  }
}
