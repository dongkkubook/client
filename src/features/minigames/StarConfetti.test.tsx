import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { StarConfetti, type StarConfettiProps } from './StarConfetti'

let root: Root
let host: HTMLDivElement
const render = (props: Partial<StarConfettiProps> = {}) => act(() => {
  root.render(<StarConfetti music onHome={vi.fn()} onToggleMusic={vi.fn()} {...props} />)
})
const buttons = () => [...host.querySelectorAll('.w14-target')]
const bursts = () => host.querySelectorAll('.w14-burst').length
const tick = (ms: number) => act(() => { vi.advanceTimersByTime(ms) })
function touch(node: Element, pointerId: number, type = 'pointerdown') {
  act(() => { node.dispatchEvent(new PointerEvent(type, { pointerId, bubbles: true, button: 0, pointerType: 'touch' })) })
}

beforeEach(() => {
  vi.useFakeTimers()
  vi.spyOn(Element.prototype, 'setPointerCapture').mockImplementation(() => {})
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
})
afterEach(() => {
  act(() => root.unmount())
  host.remove()
  vi.useRealTimers()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

test('두 손을 누른 채 세 번째 입력과 재등장 후 이동은 무시한다', () => {
  render()
  const targets = buttons()
  touch(targets[3], 1)
  touch(targets[5], 2)
  touch(targets[0], 3)
  expect(bursts()).toBe(2)
  expect(buttons()).toHaveLength(6)
  tick(499)
  expect(buttons()).toHaveLength(6)
  tick(1)
  expect(buttons()).toHaveLength(8)
  expect(buttons()[3].querySelector('img')?.src).toContain('paper-red')
  expect(buttons()[5].querySelector('img')?.src).toContain('star-gold')
  touch(targets[0], 1, 'pointerup')
  touch(targets[0], 3, 'pointermove')
  expect(bursts()).toBe(0)
  touch(buttons()[3], 4)
  expect(bursts()).toBe(1)
})

test('빈 곳·터진 자리·조각은 유효한 두 접촉을 막지 않는다', () => {
  render()
  const [star, paper, blue, next, last] = buttons()
  const slot = star.parentElement!
  const board = slot.parentElement!
  touch(board, 1)
  touch(star, 2)
  touch(slot, 3)
  touch(host.querySelector('.w14-fragment')!, 4)
  touch(paper, 5)
  expect(bursts()).toBe(2)
  expect(Element.prototype.setPointerCapture).toHaveBeenCalledTimes(2)
  touch(board, 2, 'lostpointercapture')
  touch(board, 5, 'pointercancel')
  touch(blue, 6)
  touch(next, 7)
  touch(last, 8)
  expect(bursts()).toBe(4)
  tick(500)
  for (const id of [1, 3, 4, 8]) touch(last, id, 'pointermove')
  expect(bursts()).toBe(0)
})

test('접촉 취소와 일시정지 후 각 칸의 남은 시간', () => {
  render()
  const [star, paper] = buttons()
  const board = star.parentElement!.parentElement!
  touch(star, 1)
  touch(board, 1, 'pointercancel')
  tick(100)
  touch(paper, 5)
  expect(bursts()).toBe(2)
  tick(150)
  render({ paused: true })
  tick(1000)
  touch(buttons()[0], 6)
  expect(buttons()).toHaveLength(6)
  render()
  tick(249)
  expect(buttons()).toHaveLength(6)
  tick(1)
  expect(buttons()).toHaveLength(7)
  tick(99)
  expect(buttons()).toHaveLength(7)
  tick(1)
  expect(buttons()).toHaveLength(8)
  touch(buttons()[0], 7)
  touch(buttons()[0], 8)
  expect(bursts()).toBe(2)
})

test('여덟 칸 재등장과 작업 교체·제거 시 예약 취소', () => {
  render()
  const board = buttons()[0].parentElement!.parentElement!
  for (const button of buttons()) {
    touch(button, 1)
    touch(board, 1, 'pointerup')
  }
  expect(buttons()).toHaveLength(0)
  tick(500)
  expect(buttons()).toHaveLength(8)
  touch(buttons()[0], 1)
  tick(250)
  render({ runId: 'next' })
  expect(buttons()).toHaveLength(8)
  touch(buttons()[0], 1)
  tick(250)
  expect(bursts()).toBe(1)
  act(() => root.render(null))
  expect(vi.getTimerCount()).toBe(0)
})

test('힌트와 게이지, 안내는 복귀·재등장·음소거 해제 후 반복하지 않는다', () => {
  const play = vi.fn(function (this: HTMLAudioElement) {
    this.dispatchEvent(new Event('playing'))
    return Promise.resolve()
  })
  const pause = vi.fn()
  vi.stubGlobal('Audio', class extends EventTarget {
    play = play
    pause = pause
    removeAttribute = vi.fn()
    load = vi.fn()
  })
  const props = { guideAudioUrl: '/guide', progress: 100 }
  render(props)
  tick(2000)
  expect(host.querySelector('button.w14-hint')).toBeTruthy()
  expect(host.querySelector('[role=progressbar]')?.getAttribute('aria-valuenow')).toBe('99')
  touch(buttons()[0], 1)
  touch(buttons()[0], 2)
  render({ ...props, music: false })
  expect(pause).toHaveBeenCalledOnce()
  render({ ...props, paused: true })
  render(props)
  tick(6000)
  expect(play).toHaveBeenCalledOnce()
  expect(host.querySelector('.w14-hint')).toBeNull()
})

test('백그라운드에서는 시간이 멈추고 복귀 후 새 접촉을 받는다', () => {
  render()
  touch(buttons()[0], 1)
  touch(buttons()[0], 2)
  tick(200)
  const hidden = vi.spyOn(document, 'hidden', 'get')
  function visibility(value: boolean) {
    hidden.mockReturnValue(value)
    act(() => { document.dispatchEvent(new Event('visibilitychange')) })
  }
  visibility(true)
  tick(1000)
  expect(buttons()).toHaveLength(6)
  visibility(false)
  touch(buttons()[0], 3)
  tick(299)
  expect(buttons()).toHaveLength(5)
  tick(1)
  expect(buttons()).toHaveLength(7)
})
