import { expect, test, vi } from 'vitest'
import { DRAW_IDS } from '../features/drawing/screens'
import { mergeFlow, mergeScreens } from './merge'
import type { FlowFile, Reaction, ScreensFile } from '../screen-player/types'
import { screenData } from '../app/screenData'

const on: Reaction[] = [{ t: { type: 'ON_CLICK' }, a: [{ toast: '알림' }] }]
const flow: FlowFile = { vars: {}, screens: { a: { hots: [{ id: '1', n: '버튼', on: [] }] } } }
const file: ScreensFile = { W: 1194, H: 834, screens: { a: { id: 'a', code: 'A', name: 'A', layers: [{ n: '표지판', id: '1', x: 1, y: 2, w: 3, h: 4 }] } } }

test('패치를 합쳐도 원본은 그대로이고, 가리키는 것이 없으면 알려 준다', () => {
  const warn = vi.fn()
  const merged = mergeFlow(flow, { start: 'a', replace: { a: { 1: on, 9: on } }, add: { a: [{ id: '2', n: '더한 곳', on }], z: [] } }, warn)
  expect(merged.start).toBe('a')
  expect(merged.screens.a.hots).toEqual([{ id: '1', n: '버튼', on }, { id: '2', n: '더한 곳', on }])
  expect(flow.screens.a.hots).toEqual([{ id: '1', n: '버튼', on: [] }])

  const screens = mergeScreens(file, { move: { a: { 표지판: { x: 9 }, 구름: { x: 1 } } } }, warn)
  expect(screens.screens.a.layers[0]).toMatchObject({ x: 9, y: 2 })
  expect(file.screens.a.layers[0].x).toBe(1)
  expect(warn).toHaveBeenCalledTimes(3)

  expect(mergeScreens(file, { hide: { a: ['표지판', '구름'] } }, warn).screens.a.layers).toEqual([])
  expect(file.screens.a.layers).toHaveLength(1)
  expect(warn).toHaveBeenCalledTimes(4)
})

test('실제 자료: 패치가 모두 제자리를 찾고, 표지판은 로딩과 시작 화면에서 같은 자리에 있다', async () => {
  const [{ default: screensFile }, { default: screensPatch }, { default: flowFile }, { default: flowPatch }] = await Promise.all([
    import('./screens.json'), import('./screens.patch.json'), import('./flow.json'), import('./flow.patch.json'),
  ])
  const warn = vi.fn()
  mergeScreens(screensFile as ScreensFile, screensPatch, warn)
  mergeFlow(flowFile as unknown as FlowFile, flowPatch as never, warn)
  expect(warn).not.toHaveBeenCalled()

  const signs = Object.values(screenData.screens).flatMap(({ layers }) => layers.filter((L) => L.n === '표지판').map(({ x, y }) => [x, y]))
  expect(signs).toEqual([[838, 564], [838, 564], [838, 564]])
})

test('주인공 고르기의 이젤은 옛날 동화에서만 잠겨 있고, 고르지 않은 인형과 크기가 비슷하고, 누르는 자리도 그림 안에 있다', () => {
  for (const [id, { layers }] of Object.entries(screenData.screens)) {
    const easel = layers.find((L) => L.n === '고르기 / 이젤')
    if (!easel || id.endsWith('-easel')) continue
    const { x, y, w, h } = easel
    expect({ k: easel.k, x, y, w, h }, id).toEqual({ k: id.startsWith('friend-') ? 'xeasel' : 'xeasel-locked', x: 223, y: 285, w: 328, h: 391 })
    const [bx, by, bw, bh] = screenData.flow.screens[id].hots.find((hot) => hot.id === easel.id)!.box!
    expect(bx >= x && by >= y && bx + bw <= x + w && by + bh <= y + h, id).toBe(true)
  }
})

test('음악은 그림도 누르는 자리도 그리기 말고는 어느 화면에서나 같은 곳에 있고, 홈의 부모 모드와 겹치지 않는다', () => {
  const middle = ([x, y, w, h]: number[]) => [x + w / 2, y + h / 2]
  const placed = Object.entries(screenData.screens).flatMap(([id, { layers }]) => {
    const layer = layers.find((L) => L.n === '음악')
    const hot = screenData.flow.screens[id]?.hots.find((h) => h.n === '음악')
    // 그리기에서는 그 자리에 "다 했어요!"가 있다
    return layer && hot && !DRAW_IDS.includes(id) ? [{ id, layer: middle([layer.x, layer.y, layer.w, layer.h]), hot: middle(hot.box!) }] : []
  })
  expect(placed.map(({ id }) => id)).toContain('685:17038')
  for (const { id, layer, hot } of placed) {
    expect(Math.hypot(hot[0] - 1098, hot[1] - 86), id).toBeLessThan(10)
    expect(Math.hypot(layer[0] - hot[0], layer[1] - hot[1]), id).toBeLessThan(10)
  }
  const lock = screenData.flow.screens['685:17038'].hots.find((h) => h.n === '부모 모드')!
  expect(lock.box).toEqual([910, 26, 120, 120])
  expect(screenData.screens['685:17038'].layers.find((L) => L.n === '부모 모드')!.b).toEqual(lock.box)
})

test('보호자 확인 자물쇠는 홈과 시작 화면이 같은 그림과 크기를 쓰고, 누르는 자리의 가운데에 놓인다', () => {
  for (const [id, middle] of [['685:17038', 970], ['685:17234', 1098]] as const) {
    const { k, x, y, w, h } = screenData.screens[id].layers.find((L) => L.n === '부모 모드')!
    expect({ k, y, w, h }, id).toEqual({ k: 'parent-lock', y: 26, w: 123, h: 126 })
    expect(Math.abs(x + w / 2 - middle), id).toBeLessThan(1)
    const [bx, , bw] = screenData.flow.screens[id].hots.find((hot) => hot.n === '부모 모드')!.box!
    expect(bx + bw / 2, id).toBe(middle)
  }
})

test('시작 화면의 "보호자 확인" 팻말은 자물쇠 아래에 사이를 두고 가운데를 맞춰 놓이고, 팻말까지 눌린다', () => {
  const label = screenData.screens['685:17234'].layers.find((L) => L.n === '이름표')!
  expect(label).toMatchObject({ k: 'parent-lock-label', txt: '보호자 확인' })
  expect(label.x + label.w / 2).toBe(1098)
  // 그림자를 뺀 자물쇠 판은 y 142에서 끝나고, 팻말은 그림의 2px 아래부터 45.5px 아래까지다
  expect(label.y + 2 - 142).toBe(2)
  const [, by, , bh] = screenData.flow.screens['685:17234'].hots.find((hot) => hot.n === '부모 모드')!.box!
  expect(by + bh).toBeGreaterThanOrEqual(label.y + 45.5)
})

test('보호자 확인 자물쇠는 로딩 중에는 없고, 로딩이 끝난 시작 화면부터 있다', () => {
  const locks = (id: string) => screenData.screens[id].layers.filter((L) => L.n === '부모 모드' || L.n === '이름표').map((L) => L.n)
  expect(locks('685:17003')).toEqual([])
  expect(locks('685:16968')).toEqual([])
  expect(locks('685:17234')).toEqual(['부모 모드', '이름표'])
})
