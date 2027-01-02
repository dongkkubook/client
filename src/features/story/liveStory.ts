// 서버와 함께 이야기를 만든다. 화면은 그대로 쓰고, 다음에 갈 화면과 거기에 쓸 글을 서버의 장면에 맞춘다.
// 구름 놀이를 하는 동안 서버가 장면을 만든다. 고른 아이가 없으면(로그인 전 개발 화면) 정해진 이야기 그대로다.
import { toPages, type BookPage } from '../../api/booksClient'
import { ApiError } from '../../api/request'
import { passing, type Keep } from '../../api/offline'
import { sceneNews } from '../../api/sceneNews'
import { SCREEN } from '../../figma/ids'
import { storyClient, type Scene } from '../../api/storyClient'
import { createId } from '../../api/createId'
import { CLOUD_WAIT_MS, cloudOf, cloudStepOf, waitingCloud } from './cloudScreens'
import { askOf, isRiver, TALES, tellOf, type Tale, type Telling } from './live'
import { pollReady, readAhead, until } from './scenePolling'
import { LIMIT_MS, prepareFirstLine } from './narration'
import { isOver, sceneOf } from './stageControl'

/** 알림에 연결돼 있으면 이만큼(ms)마다만 물어본다. 혹시 놓친 알림에 대비한다 */
const SLOW_MS = 5000
const CUTOUT_MS = 3000
/** 이만큼(ms) 기다리면 만드는 중이라고 알린다 */
const LATE_MS = 800

const WAITING = '이야기를 만들고 있어요!'
const NO_CONSENT = '어른에게 먼저 물어봐 주세요'
const BROKEN = '이야기를 처음부터 다시 해 볼까요?'

export type LiveHost = {
  child(): string
  cur(): string | null
  go(id: string, immediate?: boolean): void
  /** 공개할 배경·인물이 기기에서 준비됐는지 */
  ready(id: string): boolean
  prepare(id: string): Promise<void>
  defaultActor(): Promise<void>
  toast(text: string): void
  /** 인터넷이 끊기면 구름을 띄우고 될 때까지 다시 한다 */
  keep: Keep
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
  /** 들려준 장면들과, 다 만든 뒤에 거기서 고른 완성 책의 장들 */
  told: Set<Scene>
  book: BookPage[]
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
  /** 이번 답의 첫 화면. 준비 중에도 현재 화면과 책은 바꾸지 않는다. */
  destination?: string
  preparing?: boolean
  stuckAt?: number
  defaultFriend?: Scene
}

const picturesOf = ({ actors }: Scene) => actors?.flatMap(({ role, asset }) => (role === 'drawn' && asset ? asset : [])) ?? []
const usable = (asset: ReturnType<typeof picturesOf>[number]) => asset.status === 'cutout_ready' || asset.status === 'done'
const messageOf = (error: unknown) => (error instanceof ApiError && error.code === 'CONSENT_REQUIRED' ? NO_CONSENT : BROKEN)

export function createLiveStory(host: LiveHost, client = storyClient) {
  let run: Run | null = null
  let held = false

  const stop = () => {
    run?.left.abort()
    run = null
    sceneNews.close()
  }

  /** 구름은 다음 화면으로 못 가고 있을 때만 띄운다. 놀고 있거나 나가기 확인을 보는 동안에는 뒤에서 다시 한다 */
  const stuck = (mine: Run) => !isOver(host.cur() ?? '') && (!!mine.wanted || performance.now() >= (mine.stuckAt ?? Infinity))
  const keep = <T>(mine: Run, ask: () => Promise<T>) =>
    host.keep(ask, mine.left.signal, { stuck: () => stuck(mine) })
  /** 장면이 다 만들어질 때까지 본다 */
  const watch = async (mine: Run, id: string, answer = false) => {
    const { signal } = mine.left
    for (;;) {
      sceneNews.reading(id)
      const { result: scene, done } = await readAhead(() => client.scene(id, signal), host.keep, signal, () => stuck(mine))
      signal.throwIfAborted()
      if (scene.id !== id) throw new ApiError('INVALID_RESPONSE')
      mine.scene = scene
      if (answer && scene.status === 'ready') return { scene, done }
      await done
      if (scene.status !== 'generating') return { scene, done }
      await sceneNews.next(id, signal, SLOW_MS)
    }
  }

  /** 앞에서 답한 그림인지. 서버는 새 그림이 없으면 앞 그림을 준다. 늦게 온 그림도 제 장면에 붙으므로 그 장면을 다시 읽는다 */
  const isOld = async (mine: Run, id: string, signal = mine.left.signal, disconnected?: () => void) => {
    if (mine.old.has(id)) return true
    try {
      const before = await Promise.all(mine.answered.slice(0, -1).map((one) => client.scene(one, signal)))
      signal.throwIfAborted()
      if (before.some((one, i) => one.id !== mine.answered[i] || one.status !== 'ready')) return true
      before.flatMap(picturesOf).forEach((one) => mine.old.add(one.asset_id))
      return mine.old.has(id)
    } catch (error) {
      if (!signal.aborted && passing(error)) disconnected?.()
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
    const url = friend && usable(friend) && friend.asset_id !== mine.painted && !(await isOld(mine, friend.asset_id)) ? friend.cutout_url : null
    mine.left.signal.throwIfAborted()
    if (!url && (mine.painted || !river)) return
    mine.dress = await host.paint(url)
    if (url) mine.painted = friend!.asset_id
    mine.left.signal.throwIfAborted()
  }

  /** 두 준비 작업은 같은 조회를 공유하지만 각자 기한에 맞춰 결과를 확정한다. */
  const prepareAnswer = async (mine: Run, scene: Scene, submitted: number, recovered: Promise<void>) => {
    const { signal } = mine.left
    const deadline = performance.now() + LIMIT_MS
    const poll = pollReady(scene, signal, host.keep, () => stuck(mine), client, recovered)
    const voice = async () => {
      await until(deadline, signal, async active => {
        while (scene.narration?.status === 'generating' && !scene.narration.line_urls?.[0]) {
          const fresh = await poll.next()
          active.throwIfAborted()
          scene.narration = fresh.narration
        }
      })
      await prepareFirstLine(scene, signal, deadline)
    }
    const actor = async () => {
      if (mine.said) return fetchPainted(mine)
      // 이미 승인됐으면 글 생성 시간을 빼고 이전 그림인지 확인할 시간만 따로 둔다.
      const initial = picturesOf(scene).at(-1)
      const since = initial && usable(initial) ? performance.now() : submitted
      const approved = await until(since + CUTOUT_MS, signal, async active => {
        let asset = picturesOf(scene).at(-1)
        while (asset?.status === 'processing') {
          const fresh = await poll.next()
          active.throwIfAborted()
          scene.actors = fresh.actors
          asset = picturesOf(scene).at(-1)
        }
        return asset && usable(asset) && !(await isOld(mine, asset.asset_id, active, poll.disconnected))
      })
      signal.throwIfAborted()
      if (!approved) {
        await host.defaultActor()
        mine.defaultFriend = scene
      }
    }
    try {
      await Promise.all([voice(), actor()])
      // 음원과 그림 기한이 끝나도 이미 확인된 연결 장애는 복구한 뒤에만 공개한다.
      await poll.recovered()
    } finally {
      poll.stop()
    }
  }

  const fail = (mine: Run, error: unknown) => {
    if (run !== mine) return
    stop()
    host.toast(messageOf(error))
    if (mine.shown) host.go(SCREEN.home)
  }

  /** 서버의 일을 하고, 그 사이에 못 간 화면이 있으면 간다 */
  const work = (mine: Run, job: () => Promise<void>) => {
    mine.busy = true
    const late = setInterval(() => { if (run === mine && mine.wanted) host.toast(WAITING) }, LATE_MS)
    job()
      .then(
        () => {
          mine.busy = false
          mine.stuckAt = undefined
          if (run === mine) land(mine)
        },
        (error: unknown) => fail(mine, error),
      )
      .finally(() => clearInterval(late))
  }
  const consume = (mine: Run, to: string) => {
    mine.destination = undefined
    mine.wanted = null
    reveal(mine)
    return to
  }
  const land = (mine: Run) => {
    const at = host.cur()
    if (run !== mine || !at || isOver(at)) return
    const to = mine.destination
    if (to) {
      if (held || !waitingCloud(at) || mine.preparing) return
      if (!host.ready(to)) {
        mine.preparing = true
        const missing = new Error('필수 그림 준비 실패')
        let tries = 0
        void host.keep(async () => {
          mine.left.signal.throwIfAborted()
          await host.prepare(to)
          if (run !== mine || held || !waitingCloud(host.cur())) return
          if (!host.ready(to)) throw missing
        }, mine.left.signal, { when: error => error === missing && ++tries < 3 }).then(() => {
          mine.preparing = false
          land(mine)
        }, (error: unknown) => fail(mine, error))
        return
      }
      host.go(consume(mine, to), true)
      return
    }
    if (!mine.wanted) return
    // 기다리는 사이에 다른 주인공을 골랐다
    if (!mine.shown && at !== mine.from) return stop()
    const next = decide(mine, mine.wanted)
    if (next) host.go(next)
  }

  const start = (tale: Tale, from: string | null) => {
    stop()
    const mine: Run = { tale, from, id: createId(), left: new AbortController(), outline: [], page: 0, again: false, told: new Set(), book: [], answered: [], old: new Set(), busy: false, wanted: null }
    run = mine
    sceneNews.open(host.child())
    host.begin()
    work(mine, async () => {
      const { signal } = mine.left
      // 같은 id로 다시 부르므로 이야기가 두 개 생기지 않는다
      const story = await keep(mine, () => client.start(host.child(), mine.id, tale.classic, signal))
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
      let submitted = performance.now()
      mine.stuckAt = submitted + CLOUD_WAIT_MS
      let sent = false
      const sentAnswer = await readAhead(async () => {
        // 답은 닿았는데 응답만 끊겼을 수 있다. 서버가 아직 기다릴 때만 다시 보낸다
        if (sent) {
          const current = await client.scene(asked.id, signal)
          if (current.status === 'ready') return current
          if (current.status !== 'waiting_input') return 'accepted' as const
        }
        if (sent) submitted = performance.now()
        sent = true
        return client.answer(asked.id, answer, signal).catch((error: unknown) => {
          if (error instanceof ApiError && error.code === 'SCENE_NOT_WAITING') return 'accepted' as const
          throw error
        })
      }, host.keep, signal, () => stuck(mine))
      const { result } = sentAnswer
      if (typeof result === 'string') await sentAnswer.done
      if (result !== 'retry') {
        const { scene, done } = result === 'accepted' ? await watch(mine, asked.id, true) : { scene: result, done: sentAnswer.done }
        mine.scene = scene
        if (scene.status === 'waiting_input') {
          mine.wanted = mine.tale.question
          return
        }
        if (scene.id !== asked.id || !scene.lines[0]?.trim() || scene.scene_no !== asked.scene_no) throw new ApiError('INVALID_RESPONSE')
        mine.answered.push(asked.id)
        await prepareAnswer(mine, scene, submitted, done)
        signal.throwIfAborted()
        mine.dress?.()
        mine.dress = undefined
        mine.destination = isRiver(scene) ? cloudOf(mine.tale.question, 'play') : tellOf(mine.tale.question)
        return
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
    mine.told.add(scene)
    return tellOf(tale.question)
  }
  /** 완성 책의 장: 첫 장면, 아이가 답한 장면 모두, 마지막 장면. 그림이 늦게 붙었을 수 있어 장면을 다시 읽는다 */
  const bind = async ({ told, left }: Run) => {
    const kept = [...told].filter((scene, i, { length }) => !i || i === length - 1 || scene.question)
    return toPages(await Promise.all(kept.map((scene) => client.scene(scene.id, left.signal).catch(() => scene))))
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
          } else {
            mine.book = await bind(mine)
            mine.scene = null
          }
        })
      }
    }
    return mine.busy ? null : reveal(mine)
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
    else if (!step && shown && to.startsWith(tale.question) && !to.startsWith(askOf(tale.question))) next = to.replace(tale.question, questionOf(mine, shown))
    mine.wanted = next ? null : to
    return next
  }

  return {
    /** 길잡이가 화면을 옮기기 전에 묻는다 (screen-player/guide.ts의 reroute) */
    route(to: string, from: string | null, tapped: boolean): string | null {
      if (to === SCREEN.home) stop()
      const tale = TALES.find(({ start: first }) => first === to)
      const over = !!from && isOver(from)
      // 첫 장면의 그림을 받는 사이에 같은 화면에서 또 누른 것은 새 이야기가 아니다
      if (tale && !over && host.child() && (run?.tale !== tale || (run.shown && run.from !== from))) start(tale, from)
      // 나가기 확인이나 커튼을 여는 동안에도 가려던 화면은 잊지 않는다
      if (!run || isOver(to)) return to
      // 나가기 확인이나 커튼에서 이야기로 돌아왔다. 그동안 준비된 화면이 있으면 바로 그리 간다
      if (over && to === sceneOf(from)) {
        if (!held && !run.preparing && waitingCloud(to) && run.destination && host.ready(run.destination)) return consume(run, run.destination)
        return (run.wanted && decide(run, run.wanted)) || to
      }
      // 구름 타이머와 마지막 탭은 서버 답을 대신 공개할 수 없다.
      const step = cloudStepOf(to)
      if (step === 'open' || step === 'play' || (step === 'last' && (!from || cloudStepOf(from) !== 'cloud'))) {
        if (from && waitingCloud(from) && run.busy) run.stuckAt = 0
        return null
      }
      const requested = !!run.wanted
      const next = decide(run, to)
      if (!next && ((tapped && requested) || cloudStepOf(to))) host.toast(WAITING)
      return next
    },
    /** 화면이 바뀐다. 구름에 막 들어왔으면 그림이나 말로 답한 것이다 */
    entered(id: string, from: string | null, keyword?: string) {
      if (run && waitingCloud(id) && run.destination) {
        const mine = run
        queueMicrotask(() => land(mine))
        return
      }
      if (!run || cloudStepOf(id) !== 'cloud' || (from && cloudStepOf(sceneOf(from)))) return
      if (run.shown?.status === 'waiting_input' && !run.busy) send(run, run.shown, keyword)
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
    answerShown: () => !!run?.shown && run.shown.status === 'ready' && run.answered.includes(run.shown.id),
    /** 화면에 담을 장면. 정해진 이야기면 null */
    now(id?: string): Telling | null {
      if (!run?.shown) return null
      const { book, outline } = run
      const preview = id && id === run.destination ? run.scene : null
      const scene = preview || run.shown
      const page = preview ? 0 : run.page
      const again = !preview && run.again
      const asksIn = (kinds: string[]) => kinds.filter((kind) => kind === 'participate').length
      const stars = asksIn(outline.slice(0, scene.scene_no - (scene.status === 'ready' ? 0 : 1)))
      return { scene, page, again, stars, asks: asksIn(outline), book, defaultFriend: run.defaultFriend === scene }
    },
    hold(on: boolean) {
      if (run && held !== on) {
        // 화면을 보지 않는 동안에는 연결을 쥐고 있지 않는다
        if (on) sceneNews.close()
        else sceneNews.open(host.child())
      }
      held = on
      if (!on && run?.destination) land(run)
    },
    dispose: stop,
  }
}
