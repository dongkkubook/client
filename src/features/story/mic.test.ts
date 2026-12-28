import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { screenData } from '../../app/screenData'
import { MIC, talkingOf, turnOf } from './talk'
import { View } from '../../screen-player/view'
import { DOTS, makeMic } from './mic'
import { BAR_MIN, BARS } from './micBars'

const QUESTION = '685:20009'
const [turn, talking] = [turnOf, talkingOf].map((of) => screenData.screens[of(QUESTION)])
const pic = (key: string) => Object.assign(document.createElement('img'), { alt: key })
const all = (selector: string) => [...document.querySelectorAll<HTMLElement>(selector)]
let played: { el: Element; frames: Keyframe[]; o: KeyframeAnimationOptions }[]

beforeEach(() => {
  vi.useFakeTimers()
  played = []
  Element.prototype.animate = function (this: Element, frames: Keyframe[], o: KeyframeAnimationOptions) {
    played.push({ el: this, frames, o })
    return { cancel() {}, finish() {}, finished: Promise.resolve() }
  } as unknown as Element['animate']
  vi.stubGlobal('DOMMatrixReadOnly', class { m42: number; constructor(t: string) { this.m42 = Number(/translateY\((.+)px\)/.exec(t)?.[1] ?? 0) } })
})
afterEach(() => {
  document.body.replaceChildren()
  Reflect.deleteProperty(Element.prototype, 'animate')
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

const voice = { level: (t: number) => (t >= 0 ? 0.8 : 0) }
const open = (def: typeof turn) => {
  const view = new View(document.body, pic)
  view.fill(def)
  makeMic(view, voice)
  return view
}
/** 막대의 높이(골판지 두께 5 포함): 위 조각과 아래 조각이 밀린 만큼 */
const heights = () => all('.kid-mic-bar').map((bar) => [...bar.querySelectorAll<HTMLElement>('.kid-mic-half > div')].reduce((sum, el) => sum + Math.abs(parseFloat(/translateY\((.+)px\)/.exec(el.style.transform)![1])), 5))
const REST = BARS.map((bar) => bar.rest)

test('내 차례: 하얀 점이 안쪽에서 바깥쪽으로 차례로 튀고 고리가 숨 쉰다', () => {
  open(turn)
  const delays = all('.kid-mic-dot').map((el) => Number(played.find((p) => p.el === el)!.o.delay))
  expect(delays.map((delay) => (delay - Math.min(...delays)) / 150)).toEqual(DOTS.map((dot) => dot.far))
  expect(played.find((p) => p.el.classList.contains('kid-mic-ring'))!.o).toMatchObject({ iterations: Infinity, direction: 'alternate' })
  expect(all('.kid-mic-bar')).toHaveLength(0)
})

test('말하는 중으로 바뀌면 떠 있던 점이 그 자리에서 막대로 자라고, 0.2초 뒤부터 오르내린다', async () => {
  const view = open(turn)
  all('.kid-mic-dot')[1].style.transform = 'translateY(-12px)'
  view.morph(talking, 300)
  makeMic(view, voice)
  expect(all('.kid-mic-dot')).toHaveLength(0)
  expect(heights()).toEqual(BARS.map(() => BAR_MIN))
  const grown = all('.kid-mic-bar').map((el) => String(played.find((p) => p.el === el)!.frames[0].transform))
  expect(grown[1]).toMatch(/^translate\(-4.25px, -12px\) scale\(0.66/)
  // 마이크 바로 옆의 막대 둘은 점이 없던 자리라 작은 데서 커진다
  expect(grown.map((t) => t === 'scale(0)')).toEqual([false, false, false, true, true, false, false, false])
  // 원반은 새것이 바로 얹혀 있고, 앞의 모습은 사라진다
  await vi.advanceTimersByTimeAsync(0)
  expect(all('.kid-mic')).toHaveLength(1)
  expect(all('.kid-mic-disc')).toHaveLength(1)
  await vi.advanceTimersByTimeAsync(180)
  expect(heights()).toEqual(BARS.map(() => BAR_MIN))
  await vi.advanceTimersByTimeAsync(1200)
  expect(Math.max(...heights())).toBeGreaterThan(BAR_MIN + 10)
})

test('바로 연 말하는 중은 Figma 모습에서 시작하고, 화면을 떠나면 움직임이 멈춘다', () => {
  const view = open(talking)
  expect(heights()).toEqual(REST)
  vi.advanceTimersByTime(1000)
  expect(heights()).not.toEqual(REST)
  expect(vi.getTimerCount()).toBe(1)
  view.destroy()
  vi.advanceTimersByTime(20)
  expect(vi.getTimerCount()).toBe(0)
  expect(view.named(MIC)!.g.isConnected).toBe(false)
})
