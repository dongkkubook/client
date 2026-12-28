import { afterEach, beforeEach, expect, test } from 'vitest'
import { kidData } from '../features/kid/data'
import type { Layer } from './types'
import { feelOf, kindOf, matchLayers } from './kind'
import { spotsOf } from './pick'
import { loadingScreen, playLoading } from '../features/kid/layers/screens/loading'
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

test('주인공을 고르면 무대와 이젤은 그대로 있고, 인형은 작은 자리에서 뛰어나오며, 조명 → 안내 띠 → 반짝이 → 가자! 차례로 나온다', () => {
  const [before, after] = ['714:15973', '714:16246'].map((id) => screens[id])
  const view = new View(document.body, pic)
  view.fill(before)
  const [stage, easel, doll] = ['누가 나올까 무대', '고르기 / 이젤', '고르기 / 빨간 모자'].map((n) => view.named(n)!)
  const small = doll.i
  played = []
  view.morph(after, 350)
  expect([stage, easel, doll].map((o) => view.items.includes(o))).toEqual([true, true, true])
  expect(played.some((p) => p.el === easel.g || p.el === easel.i)).toBe(false)
  // 새 그림이 나타날 때까지 앞 그림이 남아 있어 뒤가 비치지 않는다
  for (const o of [stage, doll]) expect(o.g.children).toHaveLength(2)
  // 발판을 딛고 뛰므로, 처음 자리의 발판 바닥은 작은 인형의 발판 바닥과 같다
  const hop = played.find((p) => p.el === doll.g)!.frames
  const [x, y, scale] = String(hop[0].transform).match(/-?[\d.]+/g)!.map(Number)
  expect(scale).toBeCloseTo(272 / 346)
  expect(674 + 346 / 2 + x).toBeCloseTo(711 + 272 / 2)
  expect(220 + 456 * 0.97 + y).toBeCloseTo(318 + 358 * 0.97)
  expect(hop.at(-1)!.transform).toBe('translate(0px, 0px) scale(1, 1)')
  const lightAt = played.find((p) => p.el === stage.i)!.delay!
  const titleAt = played.find((p) => p.el === view.named('안내 띠')!.i)!.delay!
  const waits = [lightAt, titleAt, ...[1, 2, 3, 4].map((n) => view.named(`반짝이 ${n}`)!.wait), view.named('가자!')!.wait]
  expect(waits).toEqual([...waits].sort((a, b) => a - b))
  expect(new Set(waits).size).toBe(waits.length)

  // 다 바뀌기 전에 뒤로를 눌러도 그림은 두 장까지만 겹친다
  view.morph(before, 350)
  expect(doll.g.children).toHaveLength(2)
  expect(doll.g.contains(small)).toBe(false)
})

test('인형을 고른 뒤 이젤을 고르면, 이젤이 뛰어나오고 인형은 제자리로 줄고 조명과 별이 이젤로 옮겨 간다', () => {
  const view = new View(document.body, pic)
  view.fill(screens['714:15973'])
  view.morph(screens['714:16246'], 350)
  const [easel, doll, stage, go] = ['고르기 / 이젤', '고르기 / 빨간 모자', '누가 나올까 무대', '가자!'].map((n) => view.named(n)!)
  const star = view.named('반짝이 1')
  played = []
  view.morph(screens['714:15973-easel'], 350)
  const hop = played.find((p) => p.el === easel.g)!.frames
  expect(hop.at(-1)!.transform).toBe('translate(0px, 0px) scale(1, 1)')
  expect(played.some((p) => p.el === doll.g)).toBe(false)
  expect(doll.L.w).toBe(272)
  expect('clipPath' in played.find((p) => p.el === stage.i)!.frames[0]).toBe(true)
  expect(view.items).toContain(go)
  expect(view.items).not.toContain(star)
  expect(view.items.filter((o) => kindOf(o.L) === 'twinkle')).toHaveLength(4)
})

test('별 네 개는 배치 네 개를 한꺼번에 바꾸고, 어느 배치도 인형 얼굴과 안내 띠, 가자!를 가리거나 서로 겹치지 않는다', () => {
  // 안내 띠 · 가자!와, 인형을 골랐을 때(얼굴 · 이젤) 또는 이젤을 골랐을 때(그림판 · 받침 · 크레용 · 인형)의 자리 [왼쪽, 위, 오른쪽, 아래]
  const always = [[433, 40, 770, 138], [826, 673, 1155, 798]]
  const doll = [...always, [720, 262, 975, 500], [223, 285, 551, 676]]
  const easel = [...always, [218, 236, 505, 522], [196, 522, 527, 676], [445, 390, 587, 572], [711, 318, 983, 676]]
  const picked = { '714:16246': doll, '726:15233': doll, '726:16086': doll, '714:15973-easel': easel, '726:14963-easel': easel, '726:15818-easel': easel }
  for (const [id, keep] of Object.entries(picked)) {
    const stars = screens[id].layers.filter((L) => kindOf(L) === 'twinkle')
    expect(stars.map((L) => spotsOf(L).length)).toEqual([4, 4, 4, 4])
    for (const set of [0, 1, 2, 3]) {
      const boxes = stars.map((L) => {
        const [x, y] = [L.x + spotsOf(L)[set][0], L.y + spotsOf(L)[set][1]]
        return [x, y, x + L.w, y + L.h]
      })
      boxes.forEach(([l, t, r, b], i) => {
        for (const [kl, kt, kr, kb] of [...keep, ...boxes.slice(i + 1)]) expect(l < kr && r > kl && t < kb && b > kt, `${id} 배치 ${set + 1} 별 ${i + 1}`).toBe(false)
      })
    }
  }

  const view = new View(document.body, pic)
  view.fill(screens['714:15973'])
  played = []
  view.morph(screens['714:16246'], 350)
  const moves = played.filter(({ frames }) => 'translate' in frames[0])
  expect(moves).toHaveLength(4)
  expect(new Set(moves.map(({ delay }) => delay)).size).toBe(1)
  // 보이는 채로 자리를 건너뛰지 않는다
  for (const { frames } of moves) {
    frames.slice(1).forEach((f, i) => { if (f.translate !== frames[i].translate) expect([frames[i].opacity, f.opacity]).toEqual([0, 0]) })
    expect(frames.at(-1)!.translate).toBe(frames[0].translate)
  }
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
