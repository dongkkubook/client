import { expect, test } from 'vitest'
import { io, seg, spring } from '../math'
import { COVER, END, FOLDS, FRONT, GROWS, HUD_AT, foldAt, growAt, unfoldAt } from './unfold'

test('펼치기 전에는 책이 덮여 있고 집과 가구가 보이지 않는다', () => {
  const u = unfoldAt(0)
  expect(u.book).toBe(0)
  expect(u.house.visible).toBe(false)
  expect(Object.values(u.folds).some((fold) => fold.visible)).toBe(false)
  expect(Object.values(u.grows).some((grow) => grow.visible)).toBe(false)
  expect(u.table.visible).toBe(false)
  expect(u.star.visible).toBe(false)
  expect(u.shot).toEqual(COVER)
  expect(u.hud).toBe(false)
})

test('5초에 다 펼쳐져 정면에서 보고, 모든 조각이 제 크기로 서 있다', () => {
  expect(END).toBe(5)
  const u = unfoldAt(END)
  expect(u.book).toBe(1)
  expect(u.house.angle).toBeCloseTo(Math.PI / 2)
  for (const fold of Object.values(u.folds)) expect(fold).toEqual({ visible: true, tilt: -0, stretch: 0, shadow: 1 })
  for (const grow of Object.values(u.grows)) expect(grow).toEqual({ visible: true, scale: 1 })
  expect(u.table.scale).toBe(1)
  expect(u.star.scale).toBe(1)
  expect(u.shot).toEqual(FRONT)
  expect(u.hud).toBe(true)
})

test('책 → 집 → 큰 가구 → 탁자 위 물건 → 이름표 순서로 일어선다', () => {
  // 확정된 순서와 시간. 바꾸면 이 시험이 알려 준다
  expect(Object.entries(FOLDS).map(([name, [start]]) => [name, start])).toEqual([
    ['easel', 1.75], ['sofa', 1.93], ['shelf', 2.11], ['friend', 2.35],
    ['tree', 2.8], ['house', 2.93], ['pig', 3.06],
    ['l_table', 3.15], ['l_easel', 3.27], ['l_sofa', 3.39], ['l_shelf', 3.51],
  ])
  expect(GROWS).toEqual({ window: [2, 2.85], frame: [2.2, 3.05], l_frame: [3.05, 3.9] })
  for (const [start, end] of Object.values(FOLDS)) expect(end - start).toBeCloseTo(start < 2.5 ? 1 : 0.9)

  const at = (t: number) => unfoldAt(t)
  expect(at(1).book).toBeGreaterThan(0.5)
  expect(at(1).house.visible).toBe(false)
  expect(at(1.5).house.visible).toBe(true)
  expect(at(1.5).folds.easel.visible).toBe(false)
  expect(at(2).folds.easel.visible).toBe(true)
  expect(at(2).folds.tree.visible).toBe(false)
  expect(at(3.1).folds.pig.visible).toBe(true)
  expect(at(3.1).folds.l_table.visible).toBe(false)
  expect(at(3.6).folds.l_shelf.visible).toBe(true)
})

test('위쪽 줄은 다 펼쳐지기 0.25초 전에 내려온다', () => {
  expect(HUD_AT).toBe(4.75)
  expect(unfoldAt(4.74).hud).toBe(false)
  expect(unfoldAt(4.75).hud).toBe(true)
})

test('카메라는 책이 펼쳐지는 동안 내려오고, 3.6초부터 정면으로 돈다', () => {
  expect(unfoldAt(1.9).shot.pitch).toBeCloseTo(24)
  expect(unfoldAt(3.6).shot.pitch).toBeCloseTo(24)
  expect(unfoldAt(4.3).shot.pitch).toBeCloseTo(12)
  expect(unfoldAt(4.3).shot.dist).toBeCloseTo(3300)
})

test('조각은 용수철처럼 조금 넘어갔다가 돌아오며 일어선다', () => {
  expect(foldAt(0)).toMatchObject({ visible: false })
  expect(foldAt(0.01).tilt).toBeLessThan(-80)
  // 넘어간 동안에는 눕힌 각도가 반대쪽이 되고 키가 늘어난다
  const over = foldAt(0.4)
  expect(over.tilt).toBeGreaterThan(0)
  expect(over.stretch).toBeGreaterThan(0)
  expect(foldAt(0.1).stretch).toBe(0)
  expect(foldAt(0.3).shadow).toBeCloseTo(0.6)
  expect(growAt(0)).toEqual({ visible: false, scale: 0.001 })
  expect(growAt(0.4).scale).toBeGreaterThan(1)
})

test('셈 도구: 구간, 느리게 시작해 느리게 끝남, 용수철', () => {
  expect(seg(1, 2, 4)).toBe(0)
  expect(seg(3, 2, 4)).toBe(0.5)
  expect(seg(9, 2, 4)).toBe(1)
  expect(io(0)).toBe(0)
  expect(io(0.5)).toBe(0.5)
  expect(io(1)).toBe(1)
  expect(spring(0)).toBe(0)
  expect(spring(1)).toBe(1)
  expect(Math.max(...Array.from({ length: 50 }, (_, i) => spring(i / 50)))).toBeGreaterThan(1.05)
})
