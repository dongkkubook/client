import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { kidData } from '../data'
import { HOME_FRIENDS } from '../data/friendPicks'
import { leaveAskOf } from '../data/leaveAsk'
import type { ImageCache } from './images'
import { createPlayer } from './player'
import { createGuide, initialGuideState } from '../flow/guide'
import { HOME, type HomeScreen } from './screens/home'
import { loadedScreen, loadingScreen, startScreen } from './screens/loading'
import { SHELF } from './screens/shelf'
import type { View } from './view'
import type { ShelfEntry } from '../data/books'
import type { ShelfBook } from '../../parent/BookShelf'

const { screens } = kidData
const keysOf = (id: string) => screens[id].layers.map((L) => L.k!)
let root: HTMLElement
/** 다 온 그림 */
let came: Set<string>
let waiting: { keys: string[]; done: () => void }[]
let homeReady: boolean
let music: boolean
const arrived = vi.fn()
const prepareHome = vi.fn(async () => { homeReady = true })

/** 그림이 왔다고 알리고, 밀린 일을 끝낸다 */
const arrive = async (keys: string[]) => {
  keys.forEach((key) => came.add(key))
  waiting = waiting.filter((w) => (w.keys.every((key) => came.has(key)) ? w.done() : true))
  await vi.advanceTimersByTimeAsync(0)
}
const make = (books: ShelfEntry[] = [], onReadBook = vi.fn<(book: ShelfBook) => void>()) => {
  const ready = (keys: string[]) => keys.every((key) => came.has(key))
  const images = {
    take: (key: string) => Object.assign(document.createElement('img'), { alt: key }),
    ready,
    ensure: (keys: string[]) => new Promise<void>((done) => { if (ready(keys)) done(); else waiting.push({ keys, done }) }),
    keep: vi.fn(), clear: vi.fn(),
  } as unknown as ImageCache
  const home = { ids: [HOME], images: () => [], ready: () => homeReady, prepare: prepareHome, hold: vi.fn(), hover: vi.fn(), mount: (view: View) => view.fill(screens[HOME]) } as unknown as HomeScreen
  return createPlayer(root, { screens, images, home, friend: () => HOME_FRIENDS[1], books, onReadBook, openBook: vi.fn(), music: () => music, resting: () => false, arrive: (id) => arrived(id) })
}
const shown = () => [...root.querySelectorAll('img')].map((i) => i.alt)

beforeEach(() => {
  vi.useFakeTimers()
  Element.prototype.animate = vi.fn(() => ({ finish() {}, cancel() {}, finished: Promise.resolve() })) as unknown as Element['animate']
  root = document.body.appendChild(document.createElement('div')).appendChild(document.createElement('div'))
  came = new Set()
  waiting = []
  homeReady = false
  music = true
  prepareHome.mockClear()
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
  let state = initialGuideState(kidData.flow)
  homeReady = true
  await arrive(Object.keys(screens).flatMap(keysOf))
  let loading = false
  let loadTime = 0
  const prepare = async () => { await new Promise((done) => setTimeout(done, loadTime)); loading = false }
  const host = { ...make(), ready: () => !loading, prepare, toast: vi.fn(), toggle: vi.fn(), open: vi.fn() }
  const guide = createGuide({ ...kidData, host, store: { get: () => state, set: (part) => { state = { ...state, ...part } } } })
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

test('책장에서 저장 책을 누르면 제목이 같은 책 중 선택한 ID의 객체가 reader 콜백에 전달된다', () => {
  const books: ShelfBook[] = [
    { id: 'saved-1', title: '같은 제목', date: '', cover: null, voiceId: null },
    { id: 'saved-2', title: '같은 제목', date: '', cover: null, voiceId: null },
  ]
  const onReadBook = vi.fn<(book: ShelfBook) => void>()
  const player = make(books, onReadBook)
  player.show(SHELF, null, 0)
  vi.advanceTimersByTime(100)
  root.querySelectorAll<HTMLButtonElement>('.kid-book')[1].click()
  expect(onReadBook).toHaveBeenCalledExactlyOnceWith(books[1])
  player.dispose()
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
