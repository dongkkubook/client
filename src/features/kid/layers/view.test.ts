import { afterEach, beforeEach, expect, test } from 'vitest'
import { kidData } from '../data'
import type { Layer } from '../data/types'
import { feelOf, kindOf, matchLayers } from './kind'
import { loadingScreen, playLoading } from './screens/loading'
import { View } from './view'

// jsdom에는 움직임이 없다. 무엇에 어떤 움직임이 걸렸는지만 적어 둔다
let played: { el: Element; frames: Keyframe[]; delay?: number }[] = []
const pic = (key: string) => Object.assign(document.createElement('img'), { alt: key })
const screens = kidData.screens
const LOADED = '685:16968'
const START = kidData.flow.screens[LOADED].hots.flatMap((hot) => hot.on.flatMap(({ a }) => a.flatMap((x) => ('go' in x ? [x.go] : []))))[0]
const layer = (n: string, o: Partial<Layer> = {}): Layer => ({ n, id: n, x: 100, y: 100, w: 200, h: 100, k: n, ...o })

beforeEach(() => {
  played = []
  Element.prototype.animate = function (this: Element, frames: Keyframe[], { delay }: KeyframeAnimationOptions) {
    played.push({ el: this, frames, delay })
    return { cancel() {}, finish() {}, finished: new Promise(() => {}) }
  } as unknown as Element['animate']
})
afterEach(() => {
  document.body.replaceChildren()
  Reflect.deleteProperty(Element.prototype, 'animate')
})

test('층 이름과 경로로 기본 움직임을 정한다', () => {
  const kinds = Object.fromEntries(screens[START].layers.map((L) => [L.n, kindOf(L)]))
  expect(kinds).toMatchObject({ '마을 배경': 'still', '앞 풀밭': 'still', '포장 종이': 'still', '부모 모드': 'top', 시작: 'button', '안내 친구': 'char', 표지판: 'fade' })
})

test('작은 버튼은 비율로 더, 큰 것은 덜 눌린다', () => {
  expect(feelOf(layer('홈', { w: 120, h: 120 }))).toEqual({ press: 0.9, hover: 1.06, lift: 3, sink: 3 })
  expect(feelOf(layer('탁자', { w: 650, h: 386 }))).toEqual({ press: 0.97, hover: expect.closeTo(1.015, 3), lift: 3, sink: 3 })
})

test('책은 눌러도 들어가지 않고 책장에서 꺼내듯 들린다', () => {
  expect(feelOf(layer('책 / 빨간 모자', { w: 341, h: 336 }))).toEqual({ press: 1.045, hover: 1.045, lift: 9, sink: -9 })
})

test('이름이 같은 층을 앞에서부터 하나씩 잇는다', () => {
  const now = ['배경', '구름', '구름', '버튼'].map((n) => layer(n))
  const next = ['배경', '구름', '말풍선', '구름', '구름'].map((n) => layer(n))
  expect(matchLayers(now, next)).toEqual([0, 1, -1, 2, -1])
})

test('로딩에서 시작 화면까지 배경·표지판·안내 친구는 그대로 있고, 막대가 시작 버튼으로 바뀌며 자물쇠가 나타난다', () => {
  const view = new View(document.body, pic)
  view.fill(screens[loadingScreen])
  const fillBar = playLoading(view, pic)
  const bar = view.named('로딩 막대')!
  const kept = ['마을 배경', '표지판', '안내 친구'].map((n) => view.named(n)!)
  const pictures = () => [...bar.g.children].map((i) => (i as HTMLImageElement).alt)
  expect(pictures()).toEqual(['xbar0', 'xbar100n', 'xstar'])
  // 별이 막대 머리를 타고 간다: 막대가 드러난 끝과 별 가운데가 같이 움직이고, 준비될 때까지는 끝에 닿지 않는다
  const [fill, star] = [...bar.g.children].slice(1).map((el) => played.find((p) => p.el === el)!.frames.at(-1)!)
  const reached = 816 - parseFloat(String(fill.clipPath).split(' ')[1])
  expect(reached).toBeCloseTo(456 + parseFloat(String(star.translate)))
  expect(reached).toBeLessThan(784)

  // 다 준비되면 같은 막대가 끝까지 찬다
  view.morph(screens[LOADED], 0)
  fillBar()
  expect(pictures()).toEqual(['xbar0', 'xbar100n', 'xstar'])
  expect((bar.g.children[1] as HTMLElement).style.clipPath).toContain('32px')

  played = []
  view.morph(screens[START], 300)
  expect(kept.map((o) => view.items.includes(o))).toEqual([true, true, true])
  expect(view.items.includes(bar)).toBe(false)
  const start = view.named('시작')!
  expect(start.wait).toBe(170)
  // 새로 움직이는 것은 사라지는 막대와 나타나는 시작 버튼·보호자 확인(자물쇠와 이름표)뿐이다
  const gate = ['부모 모드', '이름표'].map((n) => view.named(n)!.g)
  expect(new Set(played.map((p) => p.el))).toEqual(new Set([bar.g, start.g, start.i, ...gate]))
})

test('자물쇠와 이름표는 한 덩어리로 함께 내려온다', () => {
  const view = new View(document.body, pic)
  view.fill(screens[START])
  expect(view.named('부모 모드')!.wait).toBe(60)
  expect(view.named('이름표')!.wait).toBe(60)
})
