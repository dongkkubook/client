import { expect, test, vi } from 'vitest'
import { mergeFlow, mergeScreens } from './merge'
import type { FlowFile, Reaction, ScreensFile } from './types'
import { kidData } from './index'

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

  const signs = Object.values(kidData.screens).flatMap(({ layers }) => layers.filter((L) => L.n === '표지판').map(({ x, y }) => [x, y]))
  expect(signs).toEqual([[838, 564], [838, 564], [838, 564]])
})

test('보호자 확인 자물쇠는 로딩 중에는 없고, 로딩이 끝난 시작 화면부터 있다', () => {
  const locks = (id: string) => kidData.screens[id].layers.filter((L) => L.n === '부모 모드' || L.n === '이름표').map((L) => L.n)
  expect(locks('685:17003')).toEqual([])
  expect(locks('685:16968')).toEqual([])
  expect(locks('685:17234')).toEqual(['부모 모드', '이름표'])
})
