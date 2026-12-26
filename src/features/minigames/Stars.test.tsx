import { act, StrictMode } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { Stars } from './Stars'

let host: HTMLDivElement
let root: Root
const play = vi.fn(async () => {})
const pause = vi.fn()
const load = vi.fn()
const defaults = { turnKey: 'first', paused: false, muted: false, progress: null, popSoundSrc: '/test-pop' }
const render = (props: Partial<React.ComponentProps<typeof Stars>> = {}) =>
  act(() => root.render(<StrictMode><Stars {...defaults} {...props} /></StrictMode>))
const remove = () => act(() => root.render(null))
const area = () => host.querySelector<HTMLDivElement>('.waiting-play-stars')!
const pieces = () => [...host.querySelectorAll<HTMLButtonElement>('.waiting-play-piece')]
const popped = () => pieces().filter((piece) => piece.dataset.popped === 'true')
const send = (target: Element, type: string, pointerId = 1, isPrimary = true) =>
  act(() => { target.dispatchEvent(new PointerEvent(type, { bubbles: true, pointerId, isPrimary })) })
const tap = (target: Element) => {
  send(target, 'pointerdown')
  send(area(), 'pointerup')
}
const advance = (ms: number) => act(() => vi.advanceTimersByTime(ms))

beforeEach(() => {
  vi.useFakeTimers()
  vi.clearAllMocks()
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.stubGlobal('Audio', class {
    play = play
    pause = pause
    load = load
    removeAttribute = vi.fn()
  })
  host = document.body.appendChild(document.createElement('div'))
  root = createRoot(host)
})

afterEach(() => {
  act(() => root.unmount())
  host.remove()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

test('T03/T14 · 무입력 대기와 최대 진행을 표시하고 상위 제거에 즉시 비운다', () => {
  render({ popSoundSrc: undefined })
  expect(host.querySelector('.waiting-play-paper')).not.toBeNull()
  render({ progress: 1 })
  expect(host.querySelector<HTMLElement>('.waiting-play-fill')?.style.width).toBe('95%')
  expect(pieces()).toHaveLength(6)
  expect(host.textContent).not.toMatch(/\d|%/)
  remove()
  expect(host.childElementCount).toBe(0)
  expect(vi.getTimerCount()).toBe(0)
  expect(play).not.toHaveBeenCalled()
})

test('T04 · 빈 곳, 연타, 추가 손가락, 이동은 반응하지 않고 사라진 대상은 다시 나온다', () => {
  render()
  const [star, paper] = pieces()
  tap(area())
  send(star, 'pointerdown')
  send(paper, 'pointerdown', 2, false)
  send(paper, 'pointermove')
  send(area(), 'pointerup', 2, false)
  expect(popped()).toEqual([star])
  send(area(), 'pointercancel')
  tap(star)
  send(paper, 'pointerdown')
  send(area(), 'lostpointercapture')
  expect(popped()).toEqual([star, paper])
  expect(play).toHaveBeenCalledTimes(2)
  advance(500)
  expect(popped()).toHaveLength(0)
  expect(star.dataset.color).toBe('1')
  tap(star)
  expect(popped()).toEqual([star])
})

test('T13 · 일시 정지와 제거는 손을 뗄 때까지 기다리지 않고 소리·캡처·예약을 정리한다', () => {
  for (let i = 0; i < 10; i++) {
    render()
    const surface = area()
    const release = vi.fn()
    surface.setPointerCapture = vi.fn()
    surface.hasPointerCapture = () => true
    surface.releasePointerCapture = release
    send(pieces()[0], 'pointerdown')
    expect(vi.getTimerCount()).toBe(1)
    if (i === 0) {
      render({ paused: true })
      send(pieces()[1], 'pointerdown', 2)
      advance(1000)
      expect(popped()).toHaveLength(1)
      expect(vi.getTimerCount()).toBe(0)
      render({ muted: true })
      advance(500)
      tap(pieces()[1])
      expect(popped()).toEqual([pieces()[1]])
    }
    remove()
    expect(release).toHaveBeenCalledExactlyOnceWith(1)
    expect(vi.getTimerCount()).toBe(0)
  }
  advance(5000)
  expect(play).toHaveBeenCalledTimes(10)
  expect(pause).toHaveBeenCalledTimes(10)
  expect(load).toHaveBeenCalledTimes(10)
})
