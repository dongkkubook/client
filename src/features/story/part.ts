// 이야기 담당: 무대(stages/story)와 마이크, 구름 놀이, 멈춤 커튼, 책이 펼쳐지는 첫 장면을 맡는다. 화면 바꾸는 쪽(screen-player)이 시키는 대로 한다.
import type { Command } from '../../drawing-engine'
import { dressMusic } from '../../screen-player/music'
import type { Desk, ScreenPart } from '../../screen-player/part'
import { createTimers } from '../../screen-player/timers'
import type { Item } from '../../screen-player/view'
import { dismiss, isHint, rubCloud, showCloudPlay } from '../minigames/clouds'
import { cloudNext, cloudStepOf, staticLayers } from './cloudScreens'
import { curtainImages, hangCurtain, OPENING } from './curtain'
import { isFor, type Guest } from './guest'
import type { GuestArtMaker } from './guestArt'
import { leaveAskOf } from './leaveAsk'
import { isLive } from './live'
import { makeMic, micImages } from './mic'
import type { Microphone, MicState } from './microphone'
import { popupImages, raisePopup } from './popup'
import { restOf } from './rest'
import { isOver, isScenery, sceneOf, TALK_DELAY, uncover, type StoryStageControl } from './stageControl'
import { openStory, STORY_STARTS, storyImages } from './storyOpen'
import { bookImages, makeBooks } from './storyPick'
import { talkingAfter, turnBefore } from './talk'

export type StoryPartOptions = {
  /** 이야기의 사건과 질문에서 배경과 주인공을 그리는 무대 */
  stage: StoryStageControl
  /** 진짜 마이크 */
  mic: Microphone
  /** 마이크를 못 쓸 때 알린다 */
  noMic: () => void
  /** 마이크를 못 쓸 때 갈 그리기 화면 */
  draws: () => string
  /** 아이 그림을 이야기와 책에 넘겨주는 곳 */
  art: GuestArtMaker
  /** 도화지에 그려진 것. 빈 도화지면 null */
  drawn: () => Command[] | null
  /** 이야기에 나오는 손님 */
  guest: () => Guest
  /** 음악을 켰는지 */
  music: () => boolean
  /** 서버와 만드는 이야기인지. 그때는 답을 보낼 때(app/engine.ts) 그림을 넘겨받는다 */
  live?: () => boolean
  /** 로딩창이 아직 화면을 가리고 있는 시간(ms). 일어서는 조각은 이만큼 더 기다린다 */
  lead?: () => number
  /** 스스로 움직이던 화면이 자리를 잡았다. 이제 누를 곳을 놓는다 */
  arrive: (id: string, hurried: boolean) => void
  /** 무대를 열지 못해 층으로 그린 주인공과 친구를 누르면 하는 몸짓 */
  respond: (o: Item) => void
}

export function createStoryPart(desk: Desk, { stage, mic, noMic, draws, art, drawn, guest, music, live = () => false, lead = () => 0, arrive, respond }: StoryPartOptions) {
  const { screens, images } = desk
  /** 답을 마치고 강이나 구름으로 처음 들어가는지. 이때 도화지의 그림을 넘겨받는다 */
  const starts = (id: string) => !live() && !!cloudStepOf(id) && !cloudStepOf(sceneOf(desk.id()))
  /** 넘겨받은 그림의 마지막 획. 넘겨받은 뒤 화면이 바뀌기 전에 더 그으면 달라지므로 다시 넘겨받는다 */
  const lastLine = () => drawn()?.at(-1) ?? null
  let handing: { line: ReturnType<typeof lastLine>; done: boolean; wait: Promise<void> } | undefined
  /** 도화지의 그림을 넘겨받는다. 기다리는 사이에 또 눌러도 처음부터 다시 오리지 않는다 */
  const hand = () => {
    const line = lastLine()
    if (handing && handing.line === line) return handing.wait
    const mine = { line, done: false, wait: art.take(drawn()).then(() => { mine.done = true }) }
    handing = mine
    return mine.wait
  }
  /** 다리가 무너진 뒤에 글을 띄우는 타이머와, 아직 글을 띄우지 않은 화면 */
  const talk = createTimers()
  let silent = ''
  /** 화면을 보고 있지 않다 */
  let away = false
  /** 멈췄던 커튼이 아직 열리는 중이다 */
  let shut = false
  /** 지금 서 있는 무대의 조각. 같은 무대로 돌아오면 다시 일어서지 않는다 */
  let standing: ReadonlySet<string> = new Set()
  /** 이 화면을 띄운 때 */
  let shownAt = 0
  /** 지금 화면의 배경과 주인공을 무대가 그린다 */
  let staged = false
  /** 첫 장면에서 사건으로: 뒤에 준비해 둔 무대가 같은 그림에서 이어 간다 */
  let opens = false
  /** 이 화면을 무대가 그려야 하는데 아직 준비되지 않았는지 */
  const unsettled = (id: string) => stage.isStaged(screens[id]) && !stage.settled(desk.def(id))
  /** 보고 있고, 나가기 확인도 커튼도 없을 때만 무대를 움직인다 */
  const playStory = () => {
    const id = desk.id()
    if (screens[id] && stage.draws(desk.def(id))) stage.play(!away && !shut && !isOver(id))
  }
  /** 내 차례에서 마이크를 껐다(뒤로, 기기가 가져감). 큰 마이크를 누르거나 앱이나 말하기를 나갔다 올 때까지 저절로 다시 켜지 않는다 */
  let off = false
  let asking: Promise<MicState> | null = null
  const refuse = () => {
    noMic()
    desk.go(draws())
  }
  /** 마이크를 켠다. 못 쓰면 그리기로 보낸다. 묻는 동안 큰 마이크를 눌러도 한 번만 묻고 한 번만 알린다 */
  const ask = () => {
    if (asking) return asking
    const at = desk.id()
    const mine: Promise<MicState> = mic.open(lost).then((state) => {
      if (asking === mine) asking = null
      if (state === 'refused' && desk.live(at)) refuse()
      return state
    })
    return (asking = mine)
  }
  /** 내 차례가 되면 누르지 않아도 듣는다. 아이가 말을 시작하면 마이크가 알린다(app/engine.ts의 spoke) */
  const listen = () => { if (talkingAfter(desk.id()) && !off && !away && !mic.on()) void ask() }
  const shutMic = () => {
    asking = null
    mic.close()
  }
  /** 마이크를 끈다. 말하는 중이었으면 내 차례로 돌아가 다시 듣는다 */
  const stopTalk = () => {
    const at = desk.id()
    const turn = turnBefore(at)
    shutMic()
    if (turn) desk.go(turn)
    else off ||= !!talkingAfter(at)
  }
  /** 기기가 마이크를 가져갔거나 녹음이 가득 찼다. 내 차례에서 녹음기가 켜지지 않으면(broken) 마이크를 못 쓰는 것이다 */
  const lost = (broken = false) => {
    if (!desk.live()) return
    if (broken && talkingAfter(desk.id())) refuse()
    else stopTalk()
  }

  /** 무대가 다음 장면을 준비하는 동안 지금 장면을 같은 모습의 그림으로 가려 둔다. 다음 화면이 뜨면 앞 화면과 함께 사라진다 */
  const cover = async () => {
    const [at, id] = [desk.view(), desk.id()]
    if (!at || !screens[id] || !stage.draws(desk.def(id))) return
    const scene = staticLayers(desk.def(id).layers).filter((L) => L.k && isScenery(L.p))
    await images.ensure(scene.map((L) => L.k!))
    if (desk.view() !== at || at.root.querySelector(':scope > .kid-story-fill')) return
    const fill = document.createElement('div')
    fill.className = 'kid-story-fill'
    fill.append(...scene.map((L) => at.make(L).g))
    at.root.prepend(fill)
  }

  /** 무대가 층 뒤에서 그리는 배경과 주인공의 층. 층이 다 그리는 화면이면 비어 있다 */
  const sceneryOf = (id: string) => {
    const def = desk.def(id)
    return stage.draws(def) ? staticLayers(def.layers).filter((L) => L.k && isScenery(L.p)) : []
  }
  /** 그 그림들을 미리 받아 둔다 */
  const scenery = (id: string) => images.ensure(sceneryOf(id).map((L) => L.k!))
  /** 무대가 층 뒤에서 그리는 배경과 주인공을 같은 모습의 그림으로 만든다. 층이 다 그리는 화면이면 null */
  const still = async () => {
    const scene = sceneryOf(desk.id())
    if (!scene.length) return null
    await images.ensure(scene.map((L) => L.k!))
    const fill = document.createElement('div')
    fill.className = 'kid-story-fill'
    const view = desk.view()
    if (view) fill.append(...scene.map((L) => view.make(L).g))
    return fill
  }

  /** 나가기 확인의 조각만 만든다: 어두운 층, 두 버튼, 말풍선. 로딩창 위에 얹는다 */
  const leaveAsk = async () => {
    const layers = desk.def(leaveAskOf(STORY_STARTS[0])).layers.filter(({ id }) => id?.startsWith('leave-'))
    await images.ensure(layers.flatMap(({ k }) => k ?? []))
    return layers.map((L) => desk.view()!.make(L).g)
  }

  /** 그림을 넘겨받고, 무대를 열고, 마이크를 켠다. 마이크를 묻는 동안 그림을 함께 받는다 */
  const prepare = async (one: string, load: () => Promise<unknown>) => {
    const at = desk.id()
    if (starts(one)) await hand()
    if (unsettled(one)) {
      // 무대를 바꾸면 되돌릴 수 없으므로 층의 그림부터 받는다
      await Promise.all([cover(), ...desk.waits(one).map(images.ensure)])
      if (!desk.live(at)) return false
      await stage.prepare(desk.def(one))
    }
    const turn = turnBefore(one)
    if (!turn) return
    const pictures = load()
    const opened = await ask()
    // prepare가 끝나기 전에 go를 불러야 guide.go의 대기(waitId)가 취소되어 다시 묻지 않는다
    if (opened !== 'on') {
      if (opened === 'closed' && desk.live(at)) {
        off = true
        desk.go(turn)
      }
      return false
    }
    await pictures
    if (!mic.on() && desk.live(at)) desk.go(turn)
    return false
  }

  return {
    still,
    scenery,
    leaveAsk,
    // 준비해
    /** 층으로 그릴 것. 무대가 그리는 배경과 주인공은 뺀다 */
    trim: (def) => ({ ...def, layers: stage.draws(def) ? def.layers.filter((L) => !isScenery(L.p)) : staticLayers(def.layers) }),
    images: (layers, id) => [...bookImages(layers), ...micImages(layers), ...storyImages(id), ...curtainImages(layers), ...popupImages(layers)],
    // 장면이 열릴 때는 실패를 준비 완료로 보지 않는다
    strict: (id) => cloudStepOf(id) === 'open',
    ready: (id) => (!turnBefore(id) || mic.on()) && (!starts(id) || (!!handing?.done && handing.line === lastLine())) && stage.settled(desk.def(id)),
    // 할 일이 없는 화면에서는 기다리지 않는다. 그림을 부르는 때가 늦어지지 않는다
    prepare: (id, load) => (starts(id) || unsettled(id) || turnBefore(id) ? prepare(id, load) : undefined),
    settled(now, near, busy) {
      listen()
      // 이야기 밖에서는 준비하지 않는다. 그리기의 뒤로는 동화마다 다른 질문으로 가서 어느 무대가 필요할지 모른다
      const soon = stage.keeps(screens[now]) && near.find((one) => screens[one] && stage.isStaged(screens[one]))
      // 책이 펼쳐지는 동안에는 무대를 준비하지 않는다. 다 펼쳐지면 다시 불린다
      if (soon && !busy) void stage.prepare(desk.def(soon))
    },
    // 나와
    enter(next, from) {
      if (turnBefore(next)) mic.begin()
      // 이름을 다시 물을 때는 같은 화면이라 이어서 듣는다
      else if (next !== from) shutMic()
      if (!talkingAfter(next)) off = false
      handing = undefined
      shownAt = performance.now()
      if (STORY_STARTS.includes(next)) standing = new Set()
      const step = cloudStepOf(next)
      if (step) stage.enter(step)
      talk.clear()
      staged = stage.draws(desk.def(next))
      opens = staged && !!from && STORY_STARTS.includes(from)
      // 커튼이 열린 뒤에 이어 간다. 커튼에 가려 못 보는 장면이 없게 한다
      shut = from === restOf(next)
      if (shut) talk.after(OPENING, () => {
        shut = false
        playStory()
      })
      playStory()
    },
    // 첫 장면의 입체 마을은 층 밖에 있다. 서버 배경이 달라지면 새 화면으로 함께 교체한다.
    redraws: ({ next, def }, before) => isLive(next) && before.named('무대 배경')?.L.k !== def.layers.find((L) => L.n === '무대 배경')?.k,
    follows: () => opens,
    join(before, { next, from, def, duration }) {
      const late = shut ? OPENING : 0
      if (opens) {
        uncover(before, duration)
        silent = next
      }
      if (silent === next) {
        before.morph({ ...def, layers: def.layers.filter((L) => !L.n.endsWith('내레이션')) }, duration, late)
        talk.after(TALK_DELAY + late, () => {
          silent = ''
          before.morph(def, 300)
        })
      } else before.morph(def, duration, late)
      if (from === leaveAskOf(next)) before.returnTop()
      hangCurtain(before)
      return true
    },
    mount(view, { next, from, def }) {
      if (!STORY_STARTS.includes(next)) return false
      desk.plays((ended) => openStory(view, def, from ? screens[from] : undefined, () => {
        const hurried = ended()
        if (!music()) dressMusic(view, false, false)
        arrive(next, hurried)
      }, lead()))
      return true
    },
    attach(view, _id, fresh) {
      if (fresh) {
        silent = ''
        makeBooks(view)
        standing = raisePopup(view, standing, lead())
      }
      makeMic(view, mic)
      showCloudPlay(view, stage.clouds())
    },
    // 무대는 층의 바탕 뒤에 있다. 무대에서 떠날 때는 새 화면이 다 덮은 뒤에 칠한다
    appear: ({ from }) => ({ behind: staged, leaves: !staged && !!from && stage.draws(desk.def(from)) }),
    painted(id) {
      if (!stage.keeps(screens[id])) stage.drop()
    },
    // 눌렸어
    press(hot) {
      // 뒤로를 누른 뒤에 들린 소리로 말하기가 시작되지 않게 한다
      if (hot.n === '뒤로' && talkingAfter(desk.id())) stopTalk()
      if (cloudStepOf(desk.id()) !== 'play' || !hot.layer) return
      const rider = hot.n.startsWith('주인공 / ')
      if (!rider && !hot.n.startsWith('아이 그림 / ')) return
      stage.river()?.touch(rider ? 'rider' : 'friend')
      // 무대를 열지 못했으면 층이 움직인다
      const view = desk.view()
      const flat = view?.find(hot.layer)
      if (flat) respond(flat)
      dismiss(view?.items.find(({ L }) => isHint(L.n)))
    },
    hides: (hot) => !isFor(hot, guest()),
    // 들어가
    /** 화면을 보고 있지 않은 동안(true) 이야기를 멈춘다 */
    pause(on) {
      away = on
      talk.hold(on)
      playStory()
      if (on) return stopTalk()
      off = false
      listen()
    },
    dispose() {
      shutMic()
      talk.clear()
      stage.drop()
      art.dispose()
    },
    /** 이야기 안의 화면인지. 나가기 확인과 멈춤 커튼은 뺀다 */
    inStory: (id: string) => (stage.keeps(screens[id]) || isLive(id)) && !isOver(id),
    /** 문지르는 화면이 떠 있는지 */
    rubs: () => !!stage.clouds(),
    /** 구름을 문지른다. 다음 소식을 들을 때까지 문지를 거리를 돌려주고, 손길을 그만 들으려면 0이다 */
    rub(x: number, y: number, start: boolean) {
      const [clouds, step, view] = [stage.clouds(), cloudStepOf(desk.id()), desk.view()]
      if (!step || !clouds || !view || away || shut) return 0
      return rubCloud(view, clouds, step, x, y, start, performance.now() - shownAt, () => desk.go(cloudNext(desk.id())))
    },
  } satisfies ScreenPart & { still(): Promise<HTMLElement | null>; scenery(id: string): Promise<void>; leaveAsk(): Promise<HTMLElement[]>; inStory(id: string): boolean; rubs(): boolean; rub(x: number, y: number, start: boolean): number }
}
