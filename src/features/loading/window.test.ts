// @vitest-environment jsdom
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { createLoading, LATE_MS, type LoadingKind } from './window'

const stage = document.body.appendChild(document.createElement('div'))
const views = stage.appendChild(document.createElement('div'))
const toast = stage.appendChild(document.createElement('div'))
toast.setAttribute('role', 'status')
const quit = vi.fn()
let music = true
const make = () => createLoading({
  stage, views, friend: () => ({ name: '퐁이', src: '/pong.webp', ratio: 0.5 }),
  ask: async () => ['dim', 'stay', 'leave', 'say'].map(() => document.createElement('div')),
  music: () => music, toggleMusic: () => { music = !music },
})
let loading = make()
const wait = (ms: number) => vi.advanceTimersByTimeAsync(ms)
const root = () => stage.querySelector('.kl-root')
const text = () => stage.querySelector('.kl-text')?.textContent
const button = (name: string) => stage.querySelector<HTMLButtonElement>(`button[aria-label="${name}"]`)!

beforeEach(() => {
  vi.useFakeTimers()
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)
  Element.prototype.animate = vi.fn(() => ({ cancel() {} })) as unknown as Element['animate']
  loading = make()
})
afterEach(() => {
  loading.dispose()
  quit.mockClear()
  vi.useRealTimers()
  vi.restoreAllMocks()
})

test('0.8초 안에 준비되면 창을 띄우지 않는다. 그동안에도 뒤의 화면은 눌리지 않는다', async () => {
  loading.begin('first', quit)
  await wait(LATE_MS - 10)
  expect([!!root(), text(), views.hasAttribute('inert'), toast.hasAttribute('inert'), loading.waiting()]).toEqual([true, undefined, true, false, true])
  expect(await loading.finish()).toBe(true)
  expect([loading.lead(), loading.waiting()]).toEqual([0, false])
  void loading.leave()
  await wait(0)
  expect([root(), views.hasAttribute('inert'), loading.active()]).toEqual([null, false, false])
})

test('음악 버튼을 누르면 켜지고 꺼지며, 그림도 바뀐다', async () => {
  loading.begin('first', quit, { now: true })
  const now = () => [music, button('음악').getAttribute('aria-pressed'), button('음악').querySelector('img')!.src.includes('music-off')]
  expect(now()).toEqual([true, 'true', false])
  button('음악').click()
  expect(now()).toEqual([false, 'false', true])
  button('음악').click()
  expect(now()).toEqual([true, 'true', false])
})

test.each<[LoadingKind, string, string]>([
  ['first', '.kl-spread', '이야기를 만들고 있어요!'],
  ['answer', '.kl-sheet', '이야기를 만들고 있어요!'],
  ['between', '.kl-spread', '이야기를 만들고 있어요!'],
  ['fetch', '.kl-cart', '책을 가져오고 있어요!'],
])('%s: 오래 걸리면 고른 친구와 함께 창이 뜨고, 홈을 누르면 먼저 묻는다. "그만 볼래!"일 때만 알린다', async (kind, scene, words) => {
  const cover = document.createElement('div')
  loading.begin(kind, quit, { cover })
  await wait(LATE_MS + 400)
  expect([!!stage.querySelector(scene), text(), !!button('퐁이')]).toEqual([true, words, true])
  button('홈').click()
  await wait(0)
  expect([quit.mock.calls.length, stage.querySelector('.kl-window')!.hasAttribute('inert')]).toEqual([0, true])
  // 묻는 동안 다 됐으면, 더 보기로 한 다음에 넘어간다
  let done: boolean | undefined
  const ready = loading.finish().then((ok) => { done = ok })
  await wait(3000)
  expect(done).toBeUndefined()
  button('더 볼래!').click()
  await wait(1500)
  await ready
  expect([done, quit.mock.calls.length, stage.querySelector('.kl-ask')]).toEqual([true, 0, null])
  loading.close()
  await wait(300)
  expect([root(), views.hasAttribute('inert')]).toEqual([null, false])
})

test('"그만 볼래!"를 누르면 한 번만 알리고, 그 뒤에 다 되어도 화면을 바꾸지 않는다', async () => {
  loading.begin('fetch', quit, { now: true })
  button('홈').click()
  await wait(0)
  const leave = button('그만 볼래!')
  leave.click()
  expect([quit.mock.calls.length, loading.waiting()]).toEqual([1, true])
  const ready = loading.finish()
  loading.close()
  expect(await ready).toBe(false)
  await wait(300)
  expect(root()).toBeNull()
})

test('다 됐다고 말한 뒤에 화면을 바꾸게 하고, 책장처럼 넘어간 다음 걷힌다', async () => {
  views.append(document.createElement('p'))
  loading.begin('answer', quit, { now: true })
  await wait(500)
  const ready = loading.finish()
  expect(text()).toBe('이야기가 다 됐어요!')
  button('홈').click()
  expect([stage.querySelector('.kl-window')!.hasAttribute('inert'), loading.waiting()]).toEqual([false, true])
  await wait(1000)
  expect([await ready, loading.waiting(), loading.lead() > 1000]).toEqual([true, false, true])
  void loading.leave()
  await wait(400)
  // 넘어가는 종이의 뒷면은 다음 장면이다
  expect(stage.querySelector('.kl-under .kl-next p')).not.toBeNull()
  await wait(1200)
  expect(root()).toBeNull()
  views.replaceChildren()
})

test('묻지 않는 장면 사이에서는 말도 넘기기도 없이, 1초는 보여 주고 걷는다', async () => {
  loading.begin('between', quit, { now: true })
  await wait(100)
  let done = false
  void loading.finish().then(() => { done = true })
  await wait(800)
  expect([done, text()]).toEqual([false, '이야기를 만들고 있어요!'])
  await wait(200)
  expect(done).toBe(true)
  void loading.leave()
  await wait(400)
  expect(stage.querySelector('.kl-flip')).toBeNull()
  await wait(300)
  expect(root()).toBeNull()
})

test('다 됐다고 말하는 사이에 닫으면 화면을 바꾸지 않는다', async () => {
  loading.begin('first', quit, { now: true })
  const ready = loading.finish()
  loading.close()
  await wait(1000)
  expect(await ready).toBe(false)
  expect(loading.active()).toBe(false)
})
