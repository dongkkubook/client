import { existsSync } from 'node:fs'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { screenData } from '../../app/screenData'
import { View } from '../../screen-player/view'
import { heroAt, OPEN, zoomAt, type Spot } from './storyMath'
import { openStory, storyImages, STORY_STARTS } from './storyOpen'
import { VILLAGE, VILLAGE_MS } from './village'

const { screens } = screenData
const FROM: Record<string, string> = { '685:19973': '714:16246', '1054:17014': '726:15233', '1054:17600': '726:16086' }
const BUTTONS = ['홈', '진행 별', '멈춤', '음악', '안내 친구 내레이션']
const pic = (key: string) => Object.assign(document.createElement('img'), { alt: key })
const done = vi.fn()
let view: View
const open = (id: string, from?: string) => {
  view = new View(document.body, pic)
  return openStory(view, screens[id], from ? screens[from] : undefined, done)
}
const pictures = () => [...view.root.querySelectorAll('img')].map((i) => i.alt)

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['requestAnimationFrame', 'cancelAnimationFrame', 'performance'] })
  Element.prototype.animate = vi.fn(() => ({ finish() {}, cancel() {}, finished: Promise.resolve() })) as unknown as Element['animate']
  done.mockClear()
})
afterEach(() => {
  view?.destroy()
  Reflect.deleteProperty(Element.prototype, 'animate')
  vi.useRealTimers()
})

test.each(STORY_STARTS)('책이 다 열리면 책은 사라지고 마을과 주인공만 제자리에 남으며, 그때 버튼이 나타난다 (%s)', (id) => {
  open(id, FROM[id])
  const hero = view.items.find((o) => o.L.n.startsWith('주인공'))!
  vi.advanceTimersByTime(OPEN.wait + OPEN.end - 100)
  expect(done).not.toHaveBeenCalled()
  expect(pictures()).toContain('story-open')
  for (const name of BUTTONS) expect(view.named(name), name).toBeUndefined()

  vi.advanceTimersByTime(200)
  expect(done).toHaveBeenCalledOnce()
  expect(pictures().sort()).toEqual([...screens[id].layers.map((L) => L.k), ...VILLAGE.map((p) => p.key)].sort())
  for (const name of BUTTONS) expect(view.named(name)!.wait, name).toBeGreaterThan(0)
  // 같은 주인공이 이어지고, 옮기던 흔적이 남지 않는다
  expect(view.items).toContain(hero)
  expect([hero.g.style.transform, hero.g.style.left, hero.g.style.top]).toEqual(['', `${hero.L.x}px`, `${hero.L.y}px`])
})

test('주인공은 고르는 화면의 인형과 같은 자리에서 시작한다. 거북이는 언덕 위라 더 높다', () => {
  const feet = STORY_STARTS.map((id) => {
    open(id, FROM[id])
    const { style } = view.items.find((o) => o.L.n.startsWith('주인공'))!.g
    const [top, foot, moved] = [style.top, style.transformOrigin.split(' ')[1], style.transform.split(',')[1]].map(parseFloat)
    view.destroy()
    return Math.round(top + foot + moved)
  })
  expect(feet).toEqual([632, 632, 476])
})

test('움직이는 동안 화면을 누르면 빨리 끝나고, 도중에 떠나면 끝을 알리지 않는다', () => {
  const [id] = STORY_STARTS
  const hurry = open(id, FROM[id])!
  vi.advanceTimersByTime(600)
  hurry()
  vi.advanceTimersByTime(1100)
  expect(done).toHaveBeenCalledOnce()

  view.destroy()
  open(id, FROM[id])
  vi.advanceTimersByTime(600)
  view.destroy()
  vi.advanceTimersByTime(5000)
  expect(done).toHaveBeenCalledOnce()
})

test('주인공을 고르고 온 것이 아니면 책 없이 첫 장면을 바로 보여 준다', () => {
  expect(open(STORY_STARTS[0])).toBeNull()
  expect(pictures()).not.toContain('story-open')
  expect(view.named('홈')).toBeDefined()
  expect(pictures()).toEqual(expect.arrayContaining(VILLAGE.map((p) => p.key)))
})

test('주인공은 인형이 서 있던 자리에서 떠나 첫 장면의 제자리에 서고, 도중에 순간이동하지 않는다', () => {
  const [from, side, stage]: Spot[] = [{ x: 850, y: 630, s: 2 }, { x: 305, y: 668, s: 1.7 }, { x: 149, y: 591, s: 1 }]
  expect(heroAt(0, from, side, stage)).toEqual({ ...from, lift: 0, rot: 0, sx: 1, sy: 1 })
  let was = heroAt(0, from, side, stage)
  for (let t = 10; t <= OPEN.end; t += 10) {
    const p = heroAt(t, from, side, stage)
    expect(Math.hypot(p.x - was.x, p.y - p.lift - was.y + was.lift), String(t)).toBeLessThan(60)
    was = p
  }
  expect(was).toMatchObject(stage)
  expect([was.lift, was.rot, was.sx, was.sy].map((v) => Math.round(v * 1000) / 1000)).toEqual([0, 0, 1, 1])
})

test('책이 다 오면 무대는 제 크기이고, 마을은 그 뒤 주인공이 뛰기 전에 모두 서 있다', () => {
  expect(zoomAt(0)).toBeCloseTo(0.62)
  expect(zoomAt(OPEN.zoom[1])).toBe(1)
  expect(OPEN.village + VILLAGE_MS).toBeLessThanOrEqual(OPEN.hop[0])
})

test('첫 장면이 쓰는 그림 파일이 모두 있다', () => {
  for (const id of STORY_STARTS) for (const key of [...storyImages(id), ...screens[id].layers.map((L) => L.k)]) expect(existsSync(`public/assets/kid/layers/${key}.webp`), key).toBe(true)
})
