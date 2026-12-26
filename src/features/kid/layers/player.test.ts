import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { kidData } from '../data'
import { leaveAskOf } from '../data/leaveAsk'
import type { ImageCache } from './images'
import { createPlayer } from './player'
import { HOME, type HomeScreen } from './screens/home'
import { loadedScreen, loadingScreen, startScreen } from './screens/loading'
import type { View } from './view'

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
const make = () => {
  const ready = (keys: string[]) => keys.every((key) => came.has(key))
  const images = {
    take: (key: string) => Object.assign(document.createElement('img'), { alt: key }),
    ready,
    ensure: (keys: string[]) => new Promise<void>((done) => { if (ready(keys)) done(); else waiting.push({ keys, done }) }),
    keep: vi.fn(), clear: vi.fn(),
  } as unknown as ImageCache
  const home = { ids: [HOME], images: () => [], ready: () => homeReady, prepare: prepareHome, hold: vi.fn(), hover: vi.fn(), mount: (view: View) => view.fill(screens[HOME]) } as unknown as HomeScreen
  return createPlayer(root, { screens, images, home, music: () => music, resting: () => false, arrive: (id) => arrived(id) })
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
