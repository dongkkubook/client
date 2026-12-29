import { drawAfterTalk } from '../features/story/drawTalk'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import type { ShelfBook } from '../api/booksClient'
import { screenData } from './screenData'
import { cloudOf } from '../features/story/cloudScreens'
import { DRAW } from '../features/drawing/screens'
import { FRIEND_ART, HELLO } from '../features/friends/draw'
import { firstFriends, friendScreen, friendVars, HOME_FRIENDS, isBubble, NEW_FRIEND, TALK_PAPER, withFriend, type HomeFriend } from '../features/friends/picks'
import { SWAP, swapWith, withFriends } from '../features/friends/swap'
import { leaveAskOf } from '../features/story/leaveAsk'
import { BOOKS, type ShelfEntry } from '../features/shelf/books'
import { askOf, tellOf } from '../features/story/live'
import { MIC, talkingOf, turnOf } from '../features/story/talk'
import { restOf } from '../features/story/rest'
import { FRIEND_HERO } from '../figma/ids'
import { createFriendArt } from '../features/friends/art'
import { createGuestArt } from '../features/story/guestArt'
import { imagesOf } from '../screen-player/cover'
import type { ImageCache } from '../screen-player/images'
import { createMicrophone, type Microphone } from '../features/story/microphone'
import type { StageProps } from '../stages/story/StoryStage'
import { createPlayer, type PlayerOptions } from './player'
import { createGuide, FRESH_MS, initialGuideState, SAME_SPOT_MS } from '../screen-player/guide'
import { HOME, type HomeScreen } from '../features/home/home'
import { loadedScreen, loadingScreen, startScreen } from '../features/home/loading'
import { BOOK_SLOT, FIRST, SHELF } from '../features/shelf/bookScreens'
import { BARE_SHELF } from '../features/shelf/shelf'
import { OPENING } from '../features/story/curtain'
import { createStoryStageControl, TALK_DELAY } from '../features/story/stageControl'
import type { Hot, Layer, Say, ScreenDef } from '../screen-player/types'
import type { View } from '../screen-player/view'

const { screens } = screenData
const keysOf = (id: string) => screens[id].layers.flatMap((L) => (L.k ? imagesOf(L.k) : []))
let root: HTMLElement
/** 다 온 그림 */
let came: Set<string>
let waiting: { keys: string[]; done: () => void }[]
let homeReady: boolean
let music: boolean
let friend: HomeFriend
let shelf: ShelfEntry[]
/** 층 뒤에 깔린 무대 */
let stage: StageProps | null
const arrived = vi.fn()
/** 쥐고 있으라고 한 그림 */
const keep = vi.fn<(keys: string[]) => void>()
const go = vi.fn()
const noMic = vi.fn()
const prepareHome = vi.fn(async () => { homeReady = true })
const releaseHome = vi.fn()
const fakeMic = (): Microphone => {
  let on = false
  return { open: async () => ((on = true), 'on'), begin() {}, on: () => on, level: () => 0, close: () => { on = false } }
}

/** 그림이 왔다고 알리고, 밀린 일을 끝낸다 */
const arrive = async (keys: string[]) => {
  keys.forEach((key) => came.add(key))
  waiting = waiting.filter((w) => (w.keys.every((key) => came.has(key)) ? w.done() : true))
  await vi.advanceTimersByTimeAsync(0)
}
const make = (mic: Microphone = fakeMic(), over: Partial<PlayerOptions> = {}) => {
  const ready = (keys: string[]) => keys.every((key) => came.has(key))
  const images = {
    take: (key: string) => Object.assign(document.createElement('img'), { alt: key }),
    ready,
    ensure: (keys: string[]) => new Promise<void>((done) => { if (ready(keys)) done(); else waiting.push({ keys, done }) }),
    retryFailed: async () => {}, keep, clear: vi.fn(),
  } as unknown as ImageCache
  const home = { ids: [HOME], images: () => [], ready: () => homeReady, prepare: prepareHome, release: releaseHome, hold: vi.fn(), hover: vi.fn(), mount: (view: View) => view.fill(screens[HOME]) } as unknown as HomeScreen
  const story = createStoryStageControl((next) => { stage = next })
  return createPlayer(root, { screens, images, home, friend: () => friend, hero: () => 'pig', art: createGuestArt(), made: createFriendArt({ drawings: () => new Map(), keep() {} }), draw: vi.fn(), draws: () => DRAW.blank, mic, noMic, refresh: vi.fn(), story, books: () => shelf, openBook: vi.fn(), music: () => music, resting: () => false, go, arrive: (id) => arrived(id), ...over })
}
const shown = () => [...root.querySelectorAll('img')].map((i) => i.alt)

beforeEach(() => {
  vi.useFakeTimers()
  Element.prototype.animate = vi.fn(() => ({ finish() {}, cancel() {}, pause() {}, play() {}, finished: Promise.resolve() })) as unknown as Element['animate']
  root = document.body.appendChild(document.createElement('div')).appendChild(document.createElement('div'))
  came = new Set()
  waiting = []
  homeReady = false
  music = true
  friend = HOME_FRIENDS[0]
  shelf = []
  stage = null
  keep.mockClear()
  go.mockClear()
  noMic.mockClear()
  prepareHome.mockClear()
  releaseHome.mockClear()
})
afterEach(() => {
  document.body.replaceChildren()
  Reflect.deleteProperty(Element.prototype, 'animate')
  vi.useRealTimers()
})

test('막대 그림만 오면 로딩을 바로 띄우고, 마을은 다 온 뒤에 나타난다. 홈은 그다음에 준비한다', async () => {
  const player = make()
  expect(player.ready(loadingScreen)).toBe(false)
  await arrive(['xbar0', 'xbar100n', 'xstar'])
  expect(player.ready(loadingScreen)).toBe(true)
  player.show(loadingScreen, null, 0)
  player.settled(loadingScreen, [loadedScreen])
  await vi.advanceTimersByTimeAsync(0)
  expect(shown()).toEqual(['xbar0', 'xbar100n', 'xstar'])
  expect(prepareHome).not.toHaveBeenCalled()

  await arrive(keysOf(loadingScreen))
  expect(shown()).toHaveLength(keysOf(loadingScreen).length + 2)
  expect(prepareHome).toHaveBeenCalled()
  player.dispose()
})

test('이어진 화면의 그림은 앞의 것이 다 온 뒤에 다음 것을 부르고, 그 사이에 화면이 바뀌면 남은 것은 부르지 않는다', async () => {
  const stories = '685:19325'
  const asked = (id: string) => waiting.some(({ keys }) => keysOf(id).every((key) => keys.includes(key)))
  for (const left of [false, true]) {
    came = new Set()
    waiting = []
    const player = make()
    player.show(HOME, null, 0)
    player.settled(HOME, [stories, SHELF])
    await vi.advanceTimersByTimeAsync(0)
    expect([asked(stories), asked(SHELF)]).toEqual([true, false])
    if (left) player.show(stories, HOME, 0)
    await arrive(waiting.flatMap(({ keys }) => keys))
    expect(asked(SHELF)).toBe(!left)
    player.dispose()
  }
})

test('막대는 홈과 시작 화면의 그림까지 준비돼야 다 찬다', async () => {
  const player = make()
  await arrive([...keysOf(loadingScreen), 'xbar100n', 'xstar'])
  player.show(loadingScreen, null, 0)
  expect(player.ready(loadedScreen)).toBe(false)
  homeReady = true
  expect(player.ready(loadedScreen)).toBe(false)
  await arrive(keysOf(startScreen))
  expect(player.ready(loadedScreen)).toBe(true)
  homeReady = false
  expect(player.ready(loadedScreen)).toBe(false)
  player.dispose()
})

/** 길잡이와 이어 붙인다. press는 이름으로 누르고 ms만큼 기다린다 */
const play = async (first: string) => {
  let state = initialGuideState(screenData.flow)
  homeReady = true
  await arrive(Object.keys(screens).flatMap(keysOf))
  let loading = false
  let loadTime = 0
  const prepare = async () => { await new Promise((done) => setTimeout(done, loadTime)); loading = false }
  const host = { ...make(), ready: () => !loading, prepare, toast: vi.fn(), toggle: vi.fn(), open: vi.fn() }
  const guide = createGuide({ ...screenData, host, store: { get: () => state, set: (part) => { state = { ...state, ...part } } } })
  guide.go(first)
  await vi.advanceTimersByTimeAsync(3000)
  return {
    cur: () => state.cur,
    async press(word: string, ms: number) {
      const hot = state.hots.find((h) => h.name.includes(word))
      if (hot) guide.tap(hot.index)
      await vi.advanceTimersByTimeAsync(ms)
    },
    /** 다음 화면의 그림이 아직 없고, 부르면 ms 뒤에 온다 */
    unload(ms: number) { loading = true; loadTime = ms },
    end() { guide.dispose(); host.dispose() },
  }
}

test.each([20, 100, 300, 500])('책을 %i밀리초마다 바꿔 눌러도 누른 책이 매번 골라진다', async (ms) => {
  const [hood, pigs, race] = [['빨간 모자', '685:19350'], ['아기돼지', '685:17269'], ['토끼와 거북이', '685:19375']]
  const app = await play('685:19325')
  for (const [book, id] of [hood, pigs, race, hood, pigs, hood, pigs, race, pigs]) {
    await app.press(book, ms)
    expect(app.cur(), book).toBe(id)
  }
  app.end()
})

test('고른 화면에서 뒤로를 연달아 눌러도 한 화면만 돌아가고, 화면이 다 바뀐 뒤에는 다시 눌린다', async () => {
  const [hood, stories] = ['714:16246', '685:19350']
  const app = await play(hood)
  await app.press('뒤로', 500)
  expect(app.cur()).toBe(stories)
  await app.press('뒤로', 1000)
  expect(app.cur()).toBe(stories)
  await app.press('뒤로', 350)
  expect(app.cur()).toBe(HOME)
  app.end()
})

test.each([[0, 50], [120, 150]])('그림을 %i밀리초 기다렸다 넘어가도 뒤로를 %i밀리초마다 누르면 한 화면만 돌아간다', async (ms, gap) => {
  const [hood, stories] = ['714:16246', '685:19350']
  const app = await play(hood)
  app.unload(ms)
  for (let i = 0; i < 3; i++) await app.press('뒤로', gap)
  await vi.advanceTimersByTimeAsync(300)
  expect(app.cur()).toBe(stories)
  app.end()
})

test.each([[HOME, 'music-off-home'], ['685:19325', 'music-off']])('음악을 끄고 켜면 그 층의 그림만 바뀌고, 끈 채로 들어온 화면은 꺼진 모습으로 열린다 (%s)', async (id, off) => {
  const button = () => shown().filter((key) => key === off || key === on)
  const on = screens[id].layers.find((L) => L.n === '음악')!.k!
  const player = make()
  player.show(id, null, 0)
  const before = shown()
  player.setMusic(false)
  await vi.advanceTimersByTimeAsync(0)
  expect(button()).toEqual([off])
  player.setMusic(true)
  await vi.advanceTimersByTimeAsync(0)
  expect(shown()).toEqual(before)
  player.dispose()

  music = false
  const again = make()
  again.show(id, null, 0)
  expect(button()).toEqual([off])
  again.dispose()
})

test('나가기 확인은 보던 장면 위에 뜨고, 돌아오면 책을 다시 열지 않으며 꺼 둔 음악도 꺼져 있다', () => {
  const scene = '1054:17600'
  music = false
  const player = make()
  player.show(scene, null, 0)
  const before = shown()
  const hero = root.querySelector('img[alt=story-turtle]')
  player.show(leaveAskOf(scene), scene, 0)
  expect(root.querySelector('img[alt=story-turtle]')).toBe(hero)
  expect(shown()).toEqual(expect.arrayContaining(['story-v-house', 'pc1304b52c3', 'p34881a0da3']))
  expect(shown()).not.toContain('music-off')
  expect(root.querySelectorAll('.kid-dim')).toHaveLength(1)
  player.show(scene, leaveAskOf(scene), 0)
  expect(player.opening()).toBe(false)
  expect(shown().sort()).toEqual(before.sort())
  player.dispose()
})

test('멈추면 보던 장면 위에 커튼이 닫히고, 이어 보면 커튼이 열린 뒤 사라지고 장면만 남는다', async () => {
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)
  const scene = '685:19973'
  const player = make()
  player.show(scene, null, 0)
  const before = shown()
  const hero = root.querySelector('img[alt=story-hood]')
  player.show(restOf(scene), scene, 300)
  expect(root.querySelectorAll('.kid-rest.on canvas')).toHaveLength(1)
  expect(root.querySelector('img[alt=story-hood]')).toBe(hero)
  expect(shown()).toEqual(expect.arrayContaining(['rest-floor', 'rest-valance', TALK_PAPER, 'rest-go']))
  await vi.advanceTimersByTimeAsync(2000)
  player.show(scene, restOf(scene), 300)
  expect(root.querySelector('.kid-rest.on')).toBeNull()
  await vi.advanceTimersByTimeAsync(4000)
  expect(root.querySelector('.kid-rest')).toBeNull()
  expect(shown().sort()).toEqual(before.sort())
  player.dispose()
})

const [START, EVENT, QUESTION] = ['1054:17014', '1054:17332', '1054:17440']
const BACK = 'p8c63801ab7'
const HERO = screens[EVENT].layers.find((L) => L.n.startsWith('주인공 / '))!.k!
/** 대화창에 쓴 이름과 말. 한 번에 하나만 보인다 */
const talks = () => [...root.querySelectorAll('.kid-say')].map((el) => [el.querySelector('img')!.alt, ...[...el.querySelectorAll('b, span, mark')].map((one) => one.textContent)].join(' / '))
const talking = (id: string) => {
  const { k, say } = withFriend(screens[id], friend).layers.find((L) => L.n.endsWith('내레이션'))!
  return talks().includes([k, (say as Say).name, ...(say as Say).lines].join(' / '))
}

test('첫 장면을 보는 동안 무대를 멈춘 채 준비하고, 사건에서 움직이며 다리가 무너진 뒤에 말하고, 질문까지 같은 무대를 쓴다', async () => {
  music = false
  const player = make()
  player.show(START, null, 0)
  player.settled(START, [EVENT, leaveAskOf(START)])
  expect(stage?.paused).toBe(true)
  // 첫 장면에서 돌아와도 뒤에서 준비하던 무대는 아직 움직이지 않는다
  player.hold(true)
  player.hold(false)
  expect(stage?.paused).toBe(true)
  const { scene, onReady } = stage!
  await arrive([...keysOf(EVENT), ...keysOf(QUESTION), 'music-off', 'music-off-cut'])
  expect(player.ready(EVENT)).toBe(false)
  onReady!()
  expect(player.ready(EVENT)).toBe(true)

  const home = root.querySelector('img[alt=p35b5988ce3]')
  player.show(EVENT, START, 0)
  await vi.advanceTimersByTimeAsync(0)
  expect(stage).toMatchObject({ scene, paused: false })
  // 배경과 주인공은 무대가 그리고, 버튼은 다시 만들지 않고 이어 쓴다
  for (const key of [BACK, HERO, 'story-v-house', 'story-pig']) expect(shown()).not.toContain(key)
  expect(root.querySelector('img[alt=p35b5988ce3]')).toBe(home)
  expect(root.style.background).toBe('')
  expect(talking(EVENT)).toBe(false)

  // 다리가 무너지기 전에 나가기 확인을 열었다 돌아와도 말이 먼저 나오지 않는다
  player.show(leaveAskOf(EVENT), EVENT, 0)
  expect(stage).toMatchObject({ scene, paused: true })
  await vi.advanceTimersByTimeAsync(TALK_DELAY)
  expect(talking(EVENT)).toBe(false)
  player.show(EVENT, leaveAskOf(EVENT), 0)
  expect(stage?.paused).toBe(false)
  expect(talking(EVENT)).toBe(false)

  // 멈춤 커튼 뒤에서도 멈추고, 커튼이 열린 뒤에 이어 간다. 그 사이에 태블릿을 세웠다 돌아와도 같다
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)
  player.show(restOf(EVENT), EVENT, 0)
  await vi.advanceTimersByTimeAsync(TALK_DELAY)
  expect(stage).toMatchObject({ scene, paused: true })
  player.show(EVENT, restOf(EVENT), 0)
  player.hold(true)
  player.hold(false)
  await vi.advanceTimersByTimeAsync(OPENING - 1)
  expect(stage?.paused).toBe(true)
  await vi.advanceTimersByTimeAsync(1)
  expect(stage?.paused).toBe(false)

  // 태블릿을 세워 든 동안에는 무대와 말이 함께 멈추고, 돌아오면 남은 만큼 이어 간다
  await vi.advanceTimersByTimeAsync(TALK_DELAY - 500)
  player.hold(true)
  expect(stage).toMatchObject({ scene, paused: true })
  await vi.advanceTimersByTimeAsync(TALK_DELAY)
  expect(talking(EVENT)).toBe(false)
  player.hold(false)
  expect(stage?.paused).toBe(false)
  await vi.advanceTimersByTimeAsync(499)
  expect(talking(EVENT)).toBe(false)
  await vi.advanceTimersByTimeAsync(1)
  expect(talking(EVENT)).toBe(true)

  player.show(QUESTION, EVENT, 0)
  await vi.advanceTimersByTimeAsync(0)
  expect(stage?.scene).toBe(scene)
  // 말하기에 다녀와도 같은 무대를 이어 쓴다
  const [turn, listening] = [turnOf(QUESTION), talkingOf(QUESTION)]
  for (const [next, from] of [[turn, QUESTION], [listening, turn], [QUESTION, listening]]) {
    player.show(next, from, 0)
    await vi.advanceTimersByTimeAsync(0)
    expect(stage).toMatchObject({ scene, paused: false })
    expect(shown()).not.toContain(HERO)
    expect(root.querySelectorAll('.kid-mic')).toHaveLength(next === QUESTION ? 0 : 1)
  }
  expect(shown()).toEqual(expect.arrayContaining(['pe625755402', 'p49cce6bde4', 'music-off-cut']))
  expect(shown()).not.toContain('p5e44f5b72f')
  player.show(leaveAskOf(QUESTION), QUESTION, 0)
  // 나가기 확인이 떠 있으면 돌아와도 멈춰 있다
  player.hold(true)
  player.hold(false)
  expect(stage?.paused).toBe(true)
  await vi.advanceTimersByTimeAsync(0)
  expect(shown()).not.toContain('pe625755402')
  expect(root.querySelectorAll('.kid-dim')).toHaveLength(1)

  // 새 화면이 다 덮은 뒤에 무대를 치운다
  player.show(HOME, leaveAskOf(QUESTION), 0)
  expect(stage?.scene).toBe(scene)
  expect(root.style.background).toBe('')
  await vi.advanceTimersByTimeAsync(0)
  expect(stage).toBeNull()
  expect(root.style.background).not.toBe('')
  player.dispose()
})

test.each(HOME_FRIENDS)('정한 친구 $name 이(가) 사건과 질문, 나가기 확인, 내 차례에서 말한다', async (chosen) => {
  friend = chosen
  const player = make()
  player.show(START, null, 0)
  player.settled(START, [EVENT, leaveAskOf(START)])
  stage!.onReady!()
  player.show(EVENT, START, 0)
  await vi.advanceTimersByTimeAsync(TALK_DELAY)
  const said = [talks()]
  for (const [next, from] of [[restOf(EVENT), EVENT], [leaveAskOf(EVENT), restOf(EVENT)], [EVENT, leaveAskOf(EVENT)], [QUESTION, EVENT], [turnOf(QUESTION), QUESTION]]) {
    player.show(next, from, 0)
    await vi.advanceTimersByTimeAsync(0)
    said.push(talks())
  }
  const start = `${TALK_PAPER}${chosen.key ? `-${chosen.key}` : ''} / ${chosen.name}`
  const words = ['어? 다리가 / 없어졌어요!', '잠깐 쉬어요! / 이어 볼까요?', '더 볼까요, / 그만 볼까요?', '어? 다리가 / 없어졌어요!', '누가 막내 돼지를 / 도와줄까요?', '누가 도와줄까요? / 말해 봐요!']
  expect(said).toEqual(words.map((one) => [`${start} / ${one}`]))
  player.dispose()
})

test.each(['무대를 열지 못하면', '9초 안에 준비되지 않으면'])('%s 사건과 질문을 Figma 그림으로 보여 준다', async (why) => {
  const player = make()
  player.show(START, null, 0)
  player.settled(START, [EVENT, leaveAskOf(START)])
  if (why.startsWith('9초')) await vi.advanceTimersByTimeAsync(9000)
  else stage!.onError!()
  expect(stage).toBeNull()
  await arrive([...keysOf(EVENT), ...keysOf(QUESTION), 'music-off', 'music-off-cut'])
  expect(player.ready(EVENT)).toBe(true)
  player.show(EVENT, START, 0)
  await vi.advanceTimersByTimeAsync(0)
  expect(shown().sort()).toEqual(keysOf(EVENT).sort())
  player.settled(EVENT, [QUESTION])
  expect(stage).toBeNull()
  player.show(QUESTION, EVENT, 0)
  await vi.advanceTimersByTimeAsync(0)
  expect(shown().sort()).toEqual(keysOf(QUESTION).filter(Boolean).sort())
  player.dispose()
})

test('질문을 바로 열면 다리가 이미 무너진 모습이 다 그려진 뒤에 보여 주고, 떠나면 무대를 치운다', async () => {
  const player = make()
  await arrive([...keysOf(QUESTION), 'music-off-cut'])
  void player.prepare(QUESTION)
  await vi.advanceTimersByTimeAsync(0)
  expect(stage).toMatchObject({ paused: false, scene: { motion: { duration: 0 } } })
  expect(player.ready(QUESTION)).toBe(false)
  stage!.onEnd!()
  expect(player.ready(QUESTION)).toBe(true)
  player.show(QUESTION, null, 0)
  expect(shown()).not.toContain(BACK)
  player.dispose()
  expect(stage).toBeNull()
})

test('이어 그린 화면에서 줄곧 보이던 책은 새로 나온 것이 아니고, 가자! 버튼은 새로 나온 것이다', () => {
  const [none, hood, pigs] = ['685:19325', '685:19350', '685:17269']
  const player = make()
  const appears = (id: string, name: string) => player.appears(screens[id].layers.find((L) => L.n === name)!.id)
  player.show(none, null, 0)
  expect(appears(none, '책 / 빨간 모자')).toBe(0)
  player.show(hood, none, 300)
  expect(appears(hood, '가자! 버튼')).toBeGreaterThan(0)
  player.show(pigs, hood, 300)
  expect(appears(pigs, '책 / 빨간 모자')).toBeNull()
})

test('나가기 확인에서 돌아오면 위쪽 버튼은 기다리지 않고 바로 눌리고, 새로 뜨는 큰 버튼은 잠깐 쉰다', () => {
  const player = make()
  const appears = (name: string) => player.appears(screens[QUESTION].layers.find((L) => L.n === name)!.id)
  player.show(QUESTION, null, 0)
  player.show(leaveAskOf(QUESTION), QUESTION, 300)
  player.show(QUESTION, leaveAskOf(QUESTION), 300)
  expect([appears('홈'), appears('음악')]).toEqual([null, null])
  expect(appears('그릴래!')).toBeGreaterThan(0)
  player.dispose()
})

test('이야기 고르기 그림이 다 온 뒤에 내 친구 그림을 부르고, 그 사이에 떠났으면 부르지 않는다', async () => {
  const [stories, friends] = ['685:19325', '819:21784']
  const asked = (id: string) => waiting.some(({ keys }) => keysOf(id).every((key) => keys.includes(key)))
  for (const left of [false, true]) {
    came = new Set()
    waiting = []
    const player = make()
    player.show(HOME, null, 0)
    player.settled(HOME, [stories, friends])
    await arrive([])
    expect([asked(stories), asked(friends)]).toEqual([true, false])
    if (left) player.show(stories, HOME, 0)
    await arrive(waiting.flatMap(({ keys }) => keys))
    expect(asked(friends)).toBe(!left)
    player.dispose()
  }
})

test('이야기 첫 장면이 다 열리면 무대 준비 전에 홈을 치우고, 고르는 화면·나가기 확인에서만 홈을 유지하거나 다시 짓는다', async () => {
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)
  const order: string[] = []
  releaseHome.mockImplementation(() => { order.push('releaseHome') })
  const ready = (keys: string[]) => keys.every((key) => came.has(key))
  const images = {
    take: (key: string) => Object.assign(document.createElement('img'), { alt: key }),
    ready,
    ensure: (keys: string[]) => new Promise<void>((done) => { if (ready(keys)) done(); else waiting.push({ keys, done }) }),
    retryFailed: async () => {}, keep: vi.fn(), clear: vi.fn(),
  } as unknown as ImageCache
  const home = { ids: [HOME], images: () => [], ready: () => homeReady, prepare: prepareHome, release: releaseHome, hold: vi.fn(), hover: vi.fn(), mount: (view: View) => view.fill(screens[HOME]) } as unknown as HomeScreen
  const story = createStoryStageControl((next) => {
    if (next && !stage) order.push('prepareStory')
    stage = next
  })
  const player = createPlayer(root, { screens, images, home, friend: () => friend, hero: () => 'pig', art: createGuestArt(), made: createFriendArt({ drawings: () => new Map(), keep() {} }), draw: vi.fn(), draws: () => DRAW.blank, mic: fakeMic(), noMic, refresh: vi.fn(), story, books: () => [], openBook: vi.fn(), music: () => music, resting: () => false, go, arrive: (id) => arrived(id) })
  const flush = async () => {
    await vi.advanceTimersByTimeAsync(0)
    await arrive(waiting.flatMap(({ keys }) => keys))
  }

  // 고르는 화면에서는 홈을 유지한다
  const [storyPick, heroPick] = ['685:19325', '726:15233']
  player.show(storyPick, HOME, 0)
  player.settled(storyPick, [HOME, heroPick])
  await flush()
  expect(releaseHome).not.toHaveBeenCalled()
  expect(prepareHome).toHaveBeenCalledTimes(1)

  player.show(heroPick, storyPick, 0)
  player.settled(heroPick, [START])
  await flush()
  expect(releaseHome).not.toHaveBeenCalled()
  expect(prepareHome).toHaveBeenCalledTimes(2)

  // 책이 펼쳐지는 동안에는 홈을 치우지도, 무대를 준비하지도, 홈을 준비하지도 않는다
  prepareHome.mockClear()
  player.show(START, heroPick, 0)
  expect(player.opening()).toBe(true)
  player.settled(START, [EVENT, leaveAskOf(START)])
  await flush()
  expect(releaseHome).not.toHaveBeenCalled()
  expect(stage).toBeNull()
  expect(prepareHome).not.toHaveBeenCalled()

  // 책이 다 펼쳐지면 무대 준비보다 먼저 홈을 한 번 치우고, 홈을 다시 짓지 않는다
  while (player.opening()) await vi.advanceTimersByTimeAsync(100)
  player.settled(START, [EVENT, leaveAskOf(START)])
  await flush()
  expect(releaseHome).toHaveBeenCalledTimes(1)
  expect(order).toEqual(['releaseHome', 'prepareStory'])
  expect(prepareHome).not.toHaveBeenCalled()

  // 다음 이야기 장면에서도 홈을 준비하지 않는다
  stage!.onReady!()
  player.show(EVENT, START, 0)
  player.settled(EVENT, [QUESTION, leaveAskOf(EVENT)])
  await flush()
  expect(prepareHome).not.toHaveBeenCalled()

  // 나가기 확인에서는 홈을 뒤에서 준비하고, 이야기로 돌아가면 다시 치운다
  const releasesBeforeLeave = releaseHome.mock.calls.length
  player.show(leaveAskOf(EVENT), EVENT, 0)
  player.settled(leaveAskOf(EVENT), [EVENT, HOME])
  await flush()
  expect(releaseHome).toHaveBeenCalledTimes(releasesBeforeLeave)
  expect(prepareHome).toHaveBeenCalledTimes(1)

  player.show(EVENT, leaveAskOf(EVENT), 0)
  player.settled(EVENT, [QUESTION])
  await flush()
  expect(releaseHome).toHaveBeenCalledTimes(releasesBeforeLeave + 1)
  expect(prepareHome).toHaveBeenCalledTimes(1)

  // 멈춤 커튼에서는 홈을 준비하지 않는다. 커튼에서 홈으로 가려면 나가기 확인을 거친다
  player.show(restOf(EVENT), EVENT, 0)
  player.settled(restOf(EVENT), [EVENT])
  await flush()
  expect(prepareHome).toHaveBeenCalledTimes(1)

  player.show(EVENT, restOf(EVENT), 0)
  player.settled(EVENT, [QUESTION])
  await flush()
  expect(releaseHome).toHaveBeenCalledTimes(releasesBeforeLeave + 2)
  expect(prepareHome).toHaveBeenCalledTimes(1)

  // 나가기 확인 그림이 오기 전에 이야기로 돌아가면 늦게 도착한 뒤에도 홈을 준비하지 않는다
  came.delete('pc1304b52c3')
  player.show(leaveAskOf(EVENT), EVENT, 0)
  player.settled(leaveAskOf(EVENT), [EVENT, HOME])
  await vi.advanceTimersByTimeAsync(0)
  player.show(EVENT, leaveAskOf(EVENT), 0)
  await arrive(['pc1304b52c3'])
  expect(prepareHome).toHaveBeenCalledTimes(1)
  player.dispose()
})

// 7×7 종이에서 가장자리 한 칸은 투명하고 가운데 5×5만 불투명하다.
function cloudPixels() {
  const data = new Uint8ClampedArray(7 * 7 * 4)
  for (let y = 1; y <= 5; y++) for (let x = 1; x <= 5; x++) data[(7 * y + x) * 4 + 3] = 255
  return vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
    drawImage() {}, getImageData: () => ({ data }),
  } as unknown as CanvasRenderingContext2D)
}

test('구름으로 갈 때는 지금 장면을 그림으로 가려 두고 무대를 바꾸고, 구름을 다 걷으면 다음으로 간다', async () => {
  const [cloud, last] = [cloudOf(QUESTION, 'cloud'), cloudOf(QUESTION, 'last')]
  const player = make()
  await arrive([...keysOf(QUESTION).filter((k) => k !== BACK), 'music-off-cut'])
  void player.prepare(QUESTION)
  await vi.advanceTimersByTimeAsync(0)
  stage!.onEnd!()
  player.show(QUESTION, null, 0)
  const broken = stage!.scene
  void player.prepare(cloud)
  await vi.advanceTimersByTimeAsync(0)
  expect(stage!.scene).toBe(broken)
  await arrive([BACK, ...keysOf(cloud), 'music-off'])
  // 앞 무대가 그리던 배경과 주인공이 층으로 그 자리를 지킨다
  expect(shown()).toEqual(expect.arrayContaining([BACK, 'pe10dd6cd51']))
  expect(stage!.scene).not.toBe(broken)
  expect(player.ready(cloud)).toBe(false)
  const canvas = cloudPixels()
  try {
    for (const layer of stage!.scene.layers) layer.onBitmap?.({ width: 7, height: 7 } as ImageBitmap)
  } finally {
    canvas.mockRestore()
  }
  stage!.onReady!()
  expect(player.ready(cloud)).toBe(true)
  player.show(cloud, QUESTION, 0)
  await vi.advanceTimersByTimeAsync(0)
  for (const key of [BACK, 'p8f862a23ec']) expect(shown()).not.toContain(key)
  expect(stage!.paused).toBe(false)

  // 나가기 확인이 떠 있는 동안에는 걷히지 않는다
  player.show(leaveAskOf(cloud), cloud, 0)
  const animate = vi.mocked(Element.prototype.animate)
  animate.mockClear()
  player.rub(800, 400, true)
  expect(stage!.paused).toBe(true)
  expect(animate).not.toHaveBeenCalled()
  player.show(cloud, leaveAskOf(cloud), 0)
  go.mockClear()
  const hint = root.querySelector<HTMLElement>('[style*="transform-origin: 169px"]')!
  const bar = root.querySelector<HTMLElement>('[style*="clip-path: inset"]')!
  const initial = bar.style.clipPath
  animate.mockClear()
  player.rub(597, 417, true)
  expect(hint.hidden).toBe(false)
  expect(animate.mock.contexts).toContain(hint.querySelector('img'))
  expect(bar.style.clipPath).toBe(initial)
  const points = [[990, 700], [195, 718], [528, 593], [1050, 600], [198, 588], [899, 484], [840, 258], [1002, 348], [204, 360], [990, 180], [672, 180], [246, 180]]
  for (const [x, y] of points) {
    expect(go).not.toHaveBeenCalled()
    player.rub(x, y, true)
  }
  expect(go.mock.calls).toEqual([[last]])
  expect(hint.hidden).toBe(true)
  // 마지막 구름은 다 내려온 뒤에 걷힌다. 내려오는 동안 문지르던 손을 떼지 않아도 된다
  player.show(last, cloud, 0)
  expect(player.rub(600, 400, true)).toBeGreaterThan(0)
  expect(player.rub(600, 400, false)).toBeGreaterThan(0)
  expect(go).toHaveBeenCalledTimes(1)
  await vi.advanceTimersByTimeAsync(1000)
  const pose = stage!.scene.motion!.poseAt
  pose(1)
  player.rub(600, 400, false)
  const open = cloudOf(QUESTION, 'open')
  expect(go.mock.calls).toEqual([[last], [open]])
  expect(player.ready(open)).toBe(false)
  expect(pose(2).cover.opacity).toBe(1)
  await arrive(keysOf(open))
  expect(player.ready(open)).toBe(true)
  player.show(open, last, 0)
  expect(pose(3).cover.opacity).toBe(0)
  player.dispose()
})

test('무대를 열지 못해도 구름은 그림으로 걷히고 주인공은 만지면 움직인다', async () => {
  const [cloud, play] = [cloudOf(QUESTION, 'cloud'), cloudOf(QUESTION, 'play')]
  const player = make()
  void player.prepare(cloud)
  await arrive([...keysOf(cloud), ...keysOf(play), 'music-off', 'music-off-cut'])
  stage!.onError!()
  player.show(cloud, null, 0)
  expect(shown()).toContain('cloud-cover')
  expect(shown()).not.toContain('p8f862a23ec')
  expect(shown()).not.toContain('story-pig')
  const animate = vi.mocked(Element.prototype.animate)
  animate.mockClear()
  const front = root.querySelector('img[alt="p41bca8bdcb"]')!
  Object.defineProperties(front, { naturalWidth: { value: 7 }, naturalHeight: { value: 7 } })
  const canvas = cloudPixels()
  try {
    player.rub(880, 360, true)
  } finally {
    canvas.mockRestore()
  }
  const fading = animate.mock.contexts.map((el) => (el as Element).querySelector('img')?.alt)
  expect(fading).toContain(screens[cloud].layers.find((L) => L.n === '구름 7')!.k)
  player.show(play, cloud, 0)
  expect(shown()).toEqual(expect.arrayContaining(['p8f862a23ec', 'story-pig']))
  animate.mockClear()
  player.pressed(screenData.flow.screens[play].hots.find((hot) => hot.n.startsWith('주인공 / '))!)
  expect(animate).toHaveBeenCalled()
  player.dispose()
})

test('빈 책장을 보고 있을 때 책이 도착하면 내 책장으로 가서 책을 꽂는다', () => {
  shelf = []
  const player = make()
  player.show(BARE_SHELF, null, 0)
  player.syncShelf()
  expect(go).not.toHaveBeenCalled()
  shelf = ['whale']
  player.syncShelf()
  expect(go).toHaveBeenCalledExactlyOnceWith(SHELF)
  player.show(SHELF, BARE_SHELF, 300)
  expect(root.querySelectorAll('.kid-book')).toHaveLength(1)
  // 책을 덮는 층 번호가 없다
  expect(root.querySelector('.kid-shelf')!.parentElement!.querySelector('[style*="z-index"]')).toBeNull()
  player.dispose()
})

test('책장에서 꺼낸 책은 배경이 같아도 이어 그리지 않고, 첫 장 위에서 표지가 넘어가며 펼쳐진다', () => {
  shelf = ['red']
  const player = make()
  player.show(SHELF, null, 0)
  expect(player.joins(FIRST)).toBe(true)
  vi.advanceTimersByTime(1000)
  root.querySelector<HTMLElement>('.kid-book')!.click()
  expect(player.joins(FIRST)).toBe(false)
  vi.advanceTimersByTime(4000)
  expect(go).toHaveBeenCalledExactlyOnceWith(FIRST)
  player.show(FIRST, SHELF, 300)
  expect(root.querySelector('.kid-pulled')).toBeNull()
  expect(root.querySelector<HTMLImageElement>('.kid-leaf img')!.alt).toBe('book-body-red')
  // 내레이션은 책이 다 펼쳐진 뒤에 올라온다
  const { calls, contexts } = vi.mocked(Element.prototype.animate).mock
  const last = (part: (el: Element) => boolean) => calls[contexts.map((el) => part(el as Element)).lastIndexOf(true)][1] as KeyframeAnimationOptions
  const say = root.querySelector(`img[alt^="${screens[FIRST].layers.find((L) => L.n.includes('내레이션'))!.k}"]`)!
  const open = last((el) => el.className === 'kid-leaf')
  expect(last((el) => el === say.parentElement).delay).toBeGreaterThanOrEqual(Number(open.duration))
  // 책장 위에서 펼쳐지므로 새 화면이 흐려지며 나타나지 않는다
  expect((calls[contexts.lastIndexOf(root.lastElementChild!)][0] as Keyframe[])[0].opacity).toBe(1)
  // 꺼낸 책을 읽는 동안에는 새 이야기에만 있는 화면(책장에 꽂기)의 그림을 쥐지 않는다
  const slot = keysOf(BOOK_SLOT).find((key) => key && !keysOf(FIRST).includes(key))!
  player.settled(FIRST, [BOOK_SLOT])
  expect(keep.mock.lastCall![0]).not.toContain(slot)
  player.dispose()
})

test('읽고 돌아온 책장은 밀어 둔 자리 그대로이고, 꺼낸 채 아이가 바뀌면 다음 아이의 책장은 처음 자리에서 바로 눌린다', async () => {
  shelf = [...BOOKS]
  const place = () => root.querySelector('.kid-shelf')!
  const pull = () => root.querySelectorAll<HTMLElement>('.kid-book')[4].click()
  const player = make()
  player.show(SHELF, null, 0)
  vi.advanceTimersByTime(FRESH_MS + 1)
  place().scrollLeft = 599.52
  pull()
  // 앞 화면이 치워지기를 기다린다
  player.show(FIRST, SHELF, 0)
  await vi.advanceTimersByTimeAsync(0)
  player.show(SHELF, FIRST, 0)
  await vi.advanceTimersByTimeAsync(0)
  expect(place().scrollLeft).toBe(599.52)
  vi.advanceTimersByTime(SAME_SPOT_MS + 1)
  pull()
  expect(root.querySelector('.kid-pulled')).not.toBeNull()
  // 아이가 바뀌면 플레이어를 새로 만든다 (Play)
  player.dispose()
  const next = make()
  next.show(SHELF, null, 0)
  expect(place().scrollLeft).toBe(0)
  vi.advanceTimersByTime(FRESH_MS + 1)
  root.querySelector<HTMLElement>('.kid-book')!.click()
  expect(root.querySelector('.kid-pulled')).not.toBeNull()
  next.dispose()
})

test('책장 화면이 떠 있을 때 ID나 제목이 바뀔 때만 다시 그리고, 비면 홈으로 돌아간다', () => {
  const saved = (id: string, title: string, cover: string): ShelfBook => ({ id, title, date: '', cover, voiceId: null })
  shelf = [saved('1', '첫 책', 'https://covers.example/1?sig=a'), saved('2', '둘째 책', 'https://covers.example/2?sig=a')]
  const player = make()
  player.show(SHELF, null, 0)
  const firstButton = root.querySelector('.kid-book')!

  // 서명 주소만 바뀌면 다시 그리지 않는다
  shelf = [saved('1', '첫 책', 'https://covers.example/1?sig=b'), saved('2', '둘째 책', 'https://covers.example/2?sig=b')]
  player.syncShelf()
  expect(root.querySelector('.kid-book')).toBe(firstButton)

  // 제목이나 목록이 바뀌면 다시 그린다
  shelf = [saved('1', '고친 제목', 'https://covers.example/1?sig=b')]
  player.syncShelf()
  expect(root.querySelectorAll('.kid-book')).toHaveLength(1)
  expect(root.querySelector('.kid-book')!.textContent).toBe('고친 제목')

  // 목록이 비면 홈으로 돌아간다
  shelf = []
  player.syncShelf()
  expect(go).toHaveBeenCalledExactlyOnceWith(HOME)
  player.dispose()
})

/** 진짜 길잡이와 플레이어에 마이크를 붙인다. blocked에 있는 그림 키만 늦게 온다 */
function playTalk(mic: Microphone, blocked = new Set<string>()) {
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)
  let state = initialGuideState(screenData.flow)
  const pending: { keys: string[]; done: () => void }[] = []
  const ready = (keys: string[]) => keys.every((k) => !blocked.has(k))
  const images = {
    take: (key: string) => Object.assign(document.createElement('img'), { alt: key }),
    ready, ensure: (keys: string[]) => new Promise<void>((done) => { if (ready(keys)) done(); else pending.push({ keys, done }) }),
    retryFailed: async () => {}, keep: vi.fn(), clear: vi.fn(),
  } as unknown as ImageCache
  const home = { ids: [], images: () => [], ready: () => true, prepare: async () => {}, release() {}, hold() {}, hover() {}, mount() {} } as unknown as HomeScreen
  const player = createPlayer(root, {
    screens, images, home, friend: () => friend, hero: () => 'hood', art: createGuestArt(), made: createFriendArt({ drawings: () => new Map(), keep() {} }), draw: (id) => guide.go(id),
    draws: () => drawAfterTalk(state.vars), mic, noMic, refresh: () => guide.refresh(), story: createStoryStageControl((next) => { stage = next }),
    books: () => [], openBook() {}, music: () => true, resting: () => false, go: (id) => guide.go(id), arrive() {},
  })
  const guide = createGuide({ ...screenData, shuts: player.shuts, hides: player.hides, host: { ...player, toast: vi.fn(), toggle: vi.fn(), open: vi.fn() }, store: { get: () => state, set: (part) => { state = { ...state, ...part } } } })
  const tap = async (word: string) => { guide.tap(state.hots.find((h) => h.name.includes(word))!.index); await vi.advanceTimersByTimeAsync(1000) }
  const unblock = async () => { blocked.clear(); pending.splice(0).forEach((w) => w.done()); await vi.advanceTimersByTimeAsync(0) }
  return { state: () => state, player, guide, tap, unblock, end: () => { guide.dispose(); player.dispose() } }
}

test('마이크가 켜지기 전에는 말하는 중을 띄우지 않고, 거절되면 도화지로 가되 되묻지 않는다', async () => {
  let on = false
  let allow!: (v: 'on' | 'refused' | 'closed') => void
  const open = vi.fn(() => new Promise<'on' | 'refused' | 'closed'>((r) => { allow = r }))
  const app = playTalk({ open, begin() {}, on: () => on, level: () => 0, close: () => { on = false } }, new Set(keysOf(DRAW.blank)))
  const q = '685:20009'
  app.guide.go(q); await vi.advanceTimersByTimeAsync(0); stage!.onEnd!(); await vi.advanceTimersByTimeAsync(1000)
  await app.tap('말할래!')
  await app.tap('큰 마이크')
  expect([app.state().cur, root.querySelectorAll('.kid-mic-bar').length]).toEqual([turnOf(q), 0])
  // 거절됐는데 도화지 그림이 아직 없어도 루프 없이 한 번만 묻고, 그림이 오면 도화지로 간다
  allow('refused'); await vi.advanceTimersByTimeAsync(500)
  expect([noMic.mock.calls.length, open.mock.calls.length, app.state().cur]).toEqual([1, 1, turnOf(q)])
  await app.unblock()
  expect([app.state().cur, open.mock.calls.length]).toEqual([DRAW.blank, 1])

  // 그리던 그림이 있으면 거절돼도 같은 그리기 화면으로 돌아오며 그림이 남는다
  const input = root.querySelector<HTMLElement>('.kid-draw-input')!
  for (const [type, x] of [['pointerdown', 0.2], ['pointermove', 0.6], ['pointerup', 0.6]] as const) {
    input.dispatchEvent(Object.assign(new MouseEvent(type, { bubbles: true, clientX: x, clientY: x }), { pointerId: 1, isPrimary: true, pointerType: 'touch' }))
  }
  await vi.advanceTimersByTimeAsync(1000)
  await app.tap('말할래!'); stage?.onEnd?.(); await vi.advanceTimersByTimeAsync(1000)
  await app.tap('큰 마이크')
  allow('refused'); await vi.advanceTimersByTimeAsync(500)
  expect([app.state().cur, open.mock.calls.length, noMic.mock.calls.length, root.querySelector('.kid-undo[data-off]')]).toEqual([DRAW.drawn, 2, 2, null])
  // 기다리는 중 closed가 와도 루프 없이 내 차례에 머물고, 켜지면 말하는 중이 열린다
  await app.tap('말할래!'); stage?.onEnd?.(); await vi.advanceTimersByTimeAsync(1000)
  await app.tap('큰 마이크')
  allow('closed'); await vi.advanceTimersByTimeAsync(200)
  expect([app.state().cur, open.mock.calls.length]).toEqual([turnOf(q), 3])
  await app.tap('큰 마이크')
  on = true; allow('on'); await vi.advanceTimersByTimeAsync(100)
  expect(app.state().cur).toBe(talkingOf(q))
  app.end(); vi.restoreAllMocks()
})

test('뒤로, 다 했어요!, hold(true), lost, dispose마다 마이크가 꺼지고, 내 차례로 돌아오면 다시 켜진다', async () => {
  const listeners = new Set<() => void>()
  const stop = vi.fn()
  const getUserMedia = vi.fn(async () => ({ getTracks: () => [{ stop, addEventListener: (_: string, fn: () => void) => listeners.add(fn), removeEventListener: (_: string, fn: () => void) => listeners.delete(fn) }] }))
  Object.defineProperty(navigator, 'mediaDevices', { value: { getUserMedia }, configurable: true })
  vi.stubGlobal('AudioContext', class {
    state = 'running'; close = vi.fn(async () => {})
    createMediaStreamSource = () => ({ connect: vi.fn() })
    createAnalyser = () => ({ fftSize: 8, getFloatTimeDomainData: (b: Float32Array) => b.fill(0) })
  })
  const mic = createMicrophone()
  const app = playTalk(mic)
  const q = '685:20009'
  const enterTalking = async () => {
    app.guide.go(turnOf(q)); await vi.advanceTimersByTimeAsync(0); stage?.onEnd?.(); await vi.advanceTimersByTimeAsync(1000)
    await app.tap('큰 마이크')
    expect([app.state().cur, mic.on()]).toEqual([talkingOf(q), true])
  }
  await enterTalking(); await app.tap('뒤로'); expect([app.state().cur, mic.on()]).toEqual([q, false])
  await enterTalking(); await app.tap('다 했어요!'); stage?.onReady?.(); await vi.advanceTimersByTimeAsync(1000); expect([app.state().cur, mic.on()]).toEqual([cloudOf(q, 'open'), false])
  await enterTalking()
  const calls = getUserMedia.mock.calls.length
  app.player.hold(true); await vi.advanceTimersByTimeAsync(200)
  expect([app.state().cur, mic.on()]).toEqual([turnOf(q), false])
  expect(getUserMedia).toHaveBeenCalledTimes(calls)
  // 권한을 묻는 동안 앱을 나갔으면, 뒤늦게 허락해도 켜지 않는다
  let allow!: () => void
  const once = getUserMedia.getMockImplementation()!
  getUserMedia.mockImplementationOnce(() => new Promise((done) => { allow = () => void once().then(done) }))
  app.player.hold(false); app.player.hold(true); allow(); await vi.advanceTimersByTimeAsync(1000)
  expect([app.state().cur, mic.on()]).toEqual([turnOf(q), false])
  app.player.hold(false); await vi.advanceTimersByTimeAsync(500)
  expect([app.state().cur, mic.on()]).toEqual([turnOf(q), true])
  const lose = async () => { for (const fn of [...listeners]) fn(); await vi.advanceTimersByTimeAsync(1000) }
  await enterTalking(); await lose()
  expect([app.state().cur, mic.on()]).toEqual([turnOf(q), true])
  // 기다리는 중에 또 꺼지면 켰다 껐다 되풀이하지 않는다. 큰 마이크를 누르면 켜진다
  await lose()
  expect([app.state().cur, mic.on()]).toEqual([turnOf(q), false])
  await enterTalking(); app.end()
  expect([mic.on(), stop.mock.calls.length]).toEqual([false, getUserMedia.mock.calls.length])
  vi.unstubAllGlobals(); vi.restoreAllMocks()
})

test('내 차례에서 녹음기를 다시 켜지 못하면 거절한 때처럼 알리고 도화지로 간다. 말하는 중이면 내 차례로 돌아가 다시 켠다', async () => {
  let on = false
  let lost!: (broken?: boolean) => void
  const open = vi.fn(async (fn: typeof lost) => { lost = fn; on = true; return 'on' as const })
  const app = playTalk({ open, begin() {}, on: () => on, level: () => 0, close: () => { on = false } })
  const q = '685:20009'
  const fail = async () => { on = false; lost(true); await vi.advanceTimersByTimeAsync(1000) }
  app.guide.go(turnOf(q)); await vi.advanceTimersByTimeAsync(0); stage?.onEnd?.(); await vi.advanceTimersByTimeAsync(1000)
  await app.tap('큰 마이크')
  expect(app.state().cur).toBe(talkingOf(q))
  await fail()
  expect([app.state().cur, on, noMic.mock.calls.length]).toEqual([turnOf(q), true, 0])
  await fail()
  expect([app.state().cur, on, noMic.mock.calls.length]).toEqual([DRAW.blank, false, 1])
  app.end(); vi.restoreAllMocks()
})

/** 부른 그림을 세는 그림 창고. extra는 준비해 둔 장수보다 더 꺼내 쓴 그림 */
const countImages = () => {
  const had = new Map<string, number>()
  const used: string[] = []
  const want = (keys: string[]) => {
    for (const key of keys) had.set(key, Math.max(had.get(key) ?? 0, keys.filter((one) => one === key).length))
    return true
  }
  const images = {
    take: (key: string) => { used.push(key); return Object.assign(document.createElement('img'), { alt: key }) },
    ready: want, ensure: async (keys: string[]) => void want(keys), retryFailed: vi.fn<(keys: string[]) => Promise<void>>(async () => {}), keep: vi.fn<(keys: string[]) => void>(), clear: vi.fn(),
  }
  return {
    images: images as unknown as typeof images & ImageCache,
    reset() { had.clear(); used.length = 0 },
    /** 앞 화면에서 이어 온 그림(before)은 세지 않는다 */
    extra: (before: string[] = []) => [...new Set(used)].filter((key) => !before.includes(key) && used.filter((one) => one === key).length > (had.get(key) ?? 0)),
  }
}
const HERO_PICK = '726:15233'

test.each<[string, string, string | null]>([
  ['멈춤 커튼', restOf('685:19973'), '685:19973'],
  ['책장', SHELF, null],
  ['첫 장면', START, HERO_PICK],
  ['펼친 책', '685:18842-reading', '685:18808'],
])('%s 화면은 준비해 둔 장수보다 그림을 더 꺼내 쓰지 않는다', async (_, id, from) => {
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)
  homeReady = true
  shelf = [...BOOKS]
  const count = countImages()
  const player = make(fakeMic(), { images: count.images })
  if (from) player.show(from, null, 0)
  const before = shown()
  count.reset()
  expect(player.ready(id)).toBe(true)
  player.show(id, from, 300)
  await vi.advanceTimersByTimeAsync(FRESH_MS + 1)
  // 책을 꺼내면 반짝이가 나온다
  root.querySelector<HTMLElement>('.kid-book')?.click()
  expect(count.extra(before)).toEqual([])
  player.dispose()
})

test('큰 마이크의 그림은 층과 원반에 한 장씩, 두 장을 받는다', () => {
  const { images } = countImages()
  const player = make(fakeMic(), { images })
  const turn = turnOf(QUESTION)
  player.show(turn, null, 0)
  player.settled(turn, [])
  const mic = screens[turn].layers.find((L) => L.n === MIC)!.k
  expect(images.keep.mock.calls[0][0].filter((key) => key === mic)).toHaveLength(2)
  player.dispose()
})

const hotOn = (id: string, name: string): Hot => {
  const L = screens[id].layers.find((one) => one.n.startsWith(name))!
  return { id: L.id, n: L.n, layer: L.id, on: [] }
}

test('누르면 눌린 모습이 된다. 옛날 동화와 "내가 만들어요!"의 이젤도 같다', async () => {
  const player = make()
  player.show(HERO_PICK, null, 0)
  player.pressed(hotOn(HERO_PICK, '뒤로'))
  expect(root.querySelectorAll('.kid-down')).toHaveLength(1)
  await vi.advanceTimersByTimeAsync(100)
  player.pressed(hotOn(HERO_PICK, '고르기 / 이젤'))
  expect(root.querySelectorAll('.kid-down')).toHaveLength(1)
  player.show(FRIEND_HERO.before, HERO_PICK, 0)
  player.pressed(hotOn(FRIEND_HERO.before, '고르기 / 이젤'))
  expect(root.querySelectorAll('.kid-down')).toHaveLength(1)
  player.dispose()
})

test('강에서 주인공을 누르면 배를, 새 친구를 누르면 친구를 움직인다', () => {
  const play = cloudOf(QUESTION, 'play')
  const touch = vi.fn()
  const story = createStoryStageControl((next) => { stage = next })
  const player = make(fakeMic(), { story: { ...story, river: () => ({ touch }) as never } })
  player.show(play, null, 0)
  player.pressed(hotOn(play, '주인공 / '))
  player.pressed(hotOn(play, '아이 그림 / '))
  player.pressed(hotOn(play, '홈'))
  expect(touch.mock.calls).toEqual([['rider'], ['friend']])
  player.dispose()
})

test('친구 바꾸기: 고르면 같은 액자가 움직여 자리를 바꾸고, 내 친구로 넘어가면 바꾸기의 액자는 남지 않는다', async () => {
  const mine = friendScreen(3, 1)
  const vars = { ...friendVars(firstFriends(3)), [NEW_FRIEND]: 'mine~8' }
  const player = make(fakeMic(), { screens: { ...screens, ...Object.fromEntries([SWAP, swapWith(1)].map((id) => [id, withFriends(screens, screens[id], vars)])) } })
  const frame = (key: string) => root.querySelector(`img[alt="${key}"]`)!.closest<HTMLElement>('.kid-view > .kid-item')!
  const spots = () => [frame('friend-face~8'), frame('pfa546b0e4d')].map(({ style }) => [style.left, style.top])
  player.show(SWAP, null, 0)
  const frames = [frame('friend-face~8'), frame('pfa546b0e4d')]
  expect(frames[0].style.transform).toContain('rotate(-3deg)')
  const [[newX, down], [oldX, wall]] = spots()
  player.show(swapWith(1), SWAP, 300)
  expect([frame('friend-face~8'), frame('pfa546b0e4d')]).toEqual(frames)
  expect(spots()).toEqual([[oldX, wall], [newX, down]])
  // 내려온 액자만 기울어져 있다
  expect(frames.map(({ style }) => style.transform.includes('rotate(0deg)'))).toEqual([true, false])
  player.show(mine, swapWith(1), 300)
  // 새 친구의 액자는 맨 앞에서 커지고, 내려온 액자는 그대로 치워진다
  expect(frames.map(({ style }) => style.zIndex === '101')).toEqual([true, false])
  await vi.advanceTimersByTimeAsync(0)
  expect(frames.map((one) => one.isConnected)).toEqual([false, false])
  player.dispose()
})

test('고른 친구를 다시 누르면 말이 바뀌고 친구가 움직인다', () => {
  const [friends, hot] = Object.keys(screens).filter((id) => screens[id].layers.some(isBubble)).flatMap((id) => screenData.flow.screens[id].hots.flatMap((one) => (one.n.startsWith('고른 친구 / ') ? [[id, one] as const] : [])))[0]
  const player = make()
  player.show(friends, null, 0)
  const says = () => [...root.querySelectorAll('[class*="say-friend"]')].map((bubble) => bubble.textContent)
  const before = says()
  const animate = vi.mocked(Element.prototype.animate)
  animate.mockClear()
  player.pressed(hot)
  expect(before).toHaveLength(1)
  expect(says()).toHaveLength(1)
  expect(says()).not.toEqual(before)
  const picture = root.querySelector(`img[alt^="${screens[friends].layers.find((L) => L.id === hot.layer)!.k}"]`)!
  expect(animate.mock.contexts).toContain(picture.parentElement)
  player.dispose()
})

test('화면을 보고 있지 않은 동안과 커튼이 열리는 동안에는 구름을 문질러도 걷히지 않는다', async () => {
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)
  const play = cloudOf(QUESTION, 'play')
  const player = make()
  void player.prepare(play)
  await arrive([...keysOf(play), 'music-off'])
  stage!.onReady!()
  player.show(play, null, 0)
  // 음악 버튼 위. 구름에 닿지 않아도 문지르는 손길은 계속 듣는다
  const rub = () => player.rub(1098, 86, false)
  expect(rub()).toBeGreaterThan(0)
  player.hold(true)
  expect(rub()).toBe(0)
  player.hold(false)
  expect(rub()).toBeGreaterThan(0)
  player.show(restOf(play), play, 0)
  player.show(play, restOf(play), 0)
  expect(rub()).toBe(0)
  await vi.advanceTimersByTimeAsync(OPENING)
  expect(rub()).toBeGreaterThan(0)
  player.dispose()
})

test('액자의 친구들과 서버의 글이 화면에 나오고, 서버의 글은 오린 친구까지 담긴 화면에 얹는다', () => {
  const put = (def: ScreenDef, k: string): ScreenDef => ({ ...def, layers: [...def.layers, { n: k, id: k, k, x: 0, y: 0, w: 1, h: 1 }] })
  const tell = vi.fn((def: ScreenDef) => put(def, 'from-server'))
  const made = { art: () => ({ n: 5, box: [1, 2, 3, 4], light: 'light' }), take: vi.fn() } as unknown as PlayerOptions['made']
  const player = make(fakeMic(), { made, tell, faces: (def) => put(def, 'from-frame') })
  player.show(HELLO, null, 0)
  expect(shown()).toEqual(expect.arrayContaining(['from-frame', 'from-server', `${FRIEND_ART}~5`]))
  const got = tell.mock.calls.flatMap(([def]) => (def.id === HELLO ? [def.layers.map((L: Layer) => L.k)] : []))
  for (const keys of got) expect(keys).toEqual(expect.arrayContaining(['from-frame', `${FRIEND_ART}~5`]))
  player.dispose()
})

test.each([['같으면 이어 그리고', true], ['바뀌면 새로 띄운다', false]])('서버 이야기에서 장면의 배경이 %s', async (_, same) => {
  const [ask, tell] = [askOf(QUESTION), tellOf(QUESTION)]
  const player = make(fakeMic(), { tell: (def) => ({ ...def, layers: def.layers.map((L) => (L.n === '무대 배경' ? { ...L, k: same ? 'place' : `place-${def.id}` } : L)) }) })
  player.show(ask, null, 0)
  const view = root.querySelector('.kid-view')
  player.show(tell, ask, 0)
  await vi.advanceTimersByTimeAsync(0)
  expect(root.querySelectorAll('.kid-view')).toHaveLength(1)
  expect(root.querySelector('.kid-view') === view).toBe(same)
  player.dispose()
})

test('구름이 걷히고 나올 장면의 그림을 못 받았으면 다시 받는다', async () => {
  const { images } = countImages()
  const player = make(fakeMic(), { images })
  const open = cloudOf(QUESTION, 'open')
  const cloud = cloudOf(QUESTION, 'cloud')
  for (const id of [cloud, open]) {
    const done = player.prepare(id)
    await vi.advanceTimersByTimeAsync(0)
    stage!.onReady!()
    await done
    player.show(id, null, 0)
    expect(images.retryFailed).toHaveBeenCalledTimes(id === open ? 1 : 0)
  }
  expect(images.retryFailed.mock.calls[0][0]).toContain(screens[open].layers.find((L) => L.n === '반짝이')!.k)
  player.dispose()
})

test('치우고 나면 무대에 걸어 둔 손길 듣기가 남지 않는다', () => {
  const host = root.parentElement!
  const ears: string[] = []
  const [on, off] = [host.addEventListener.bind(host), host.removeEventListener.bind(host)]
  host.addEventListener = (...a: Parameters<typeof on>) => { ears.push(a[0]); on(...a) }
  host.removeEventListener = (...a: Parameters<typeof off>) => { ears.splice(ears.indexOf(a[0]), 1); off(...a) }
  const player = make()
  player.show(HOME, null, 0)
  expect(ears).not.toEqual([])
  player.dispose()
  expect(ears).toEqual([])
})

test('홈에서 누른 물건은 홈에 알리고, 손을 떼는 것은 홈을 떠난 뒤에도 알린다', async () => {
  const home = { ids: [HOME], images: () => [], ready: () => true, prepare: prepareHome, release: releaseHome, inert: () => false, hold: vi.fn(), hover: vi.fn(), press: vi.fn(), mount: (view: View) => view.fill(screens[HOME]) }
  const player = make(fakeMic(), { home: home as unknown as HomeScreen })
  const hot = hotOn(HOME, '놀이 / ')
  player.show(HOME, null, 0)
  player.pressed(hot)
  expect(home.press.mock.calls).toEqual([[hot.n]])
  expect(home.hold).toHaveBeenLastCalledWith(hot.layer)
  player.show(HERO_PICK, HOME, 0)
  await vi.advanceTimersByTimeAsync(100)
  expect(home.hold).toHaveBeenLastCalledWith(null)
  player.pressed(hotOn(HERO_PICK, '뒤로'))
  expect(home.press).toHaveBeenCalledTimes(1)
  player.dispose()
})

test('마이크를 묻는 동안 뒤로 갔으면, 늦게 거절돼도 도화지로 끌려가지 않는다', async () => {
  let answer!: (v: 'refused') => void
  const app = playTalk({ open: () => new Promise((done) => { answer = done }), begin() {}, on: () => false, level: () => 0, close() {} })
  const q = '685:20009'
  app.guide.go(turnOf(q)); await vi.advanceTimersByTimeAsync(0); stage?.onEnd?.(); await vi.advanceTimersByTimeAsync(1000)
  await app.tap('큰 마이크')
  await app.tap('뒤로')
  expect(app.state().cur).toBe(q)
  answer('refused'); await vi.advanceTimersByTimeAsync(1000)
  expect([app.state().cur, noMic.mock.calls.length]).toEqual([q, 0])
  app.end()
})

test('구름을 준비하는 중에 나가기 확인을 열면, 그림이 늦게 와도 뒤의 무대를 바꾸지 않는다', async () => {
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)
  const player = make()
  const cloud = cloudOf(QUESTION, 'cloud')
  player.show(QUESTION, null, 0)
  void player.prepare(cloud)
  await vi.advanceTimersByTimeAsync(0)
  player.show(leaveAskOf(QUESTION), QUESTION, 0)
  const before = stage
  await arrive(waiting.flatMap(({ keys }) => keys))
  expect(stage).toBe(before)
  player.dispose()
})

test('무대로 넘어갈 때는 앞 화면이 서서히 걷히고, 그동안 누르기를 막는다', async () => {
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)
  const player = make()
  const play = cloudOf(QUESTION, 'play')
  player.show(DRAW.blank, null, 0)
  void player.prepare(play)
  await vi.advanceTimersByTimeAsync(0)
  await arrive(waiting.flatMap(({ keys }) => keys))
  stage!.onReady!()
  const before = root.querySelector('.kid-view')!
  const animate = vi.mocked(before.animate)
  animate.mockClear()
  expect(player.show(play, DRAW.blank, 300)).toBeGreaterThan(0)
  const mine = animate.mock.calls.filter((_, i) => animate.mock.contexts[i] === before)
  expect(mine.map(([frames]) => frames)).toEqual([[{ opacity: 1 }, { opacity: 0 }]])
  player.dispose()
})
