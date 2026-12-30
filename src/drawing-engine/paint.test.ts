import { afterEach, expect, test, vi } from 'vitest'
import { isBare } from './paint'
import type { Command, EraseCommand } from './types'

/** 줄여서 읽으면(233x171) 점이 dots 개 남은 도화지. alpha 는 짙기, shade 는 밝기 */
const paper = (dots: number, alpha = 255, shade = 0) => {
  const getImageData = (_x: number, _y: number, w: number, h: number) => ({ data: Uint8ClampedArray.from({ length: w * h * 4 }, (_, at) => (at >= dots * 4 ? 0 : at % 4 === 3 ? alpha : shade)) })
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({ drawImage() {}, getImageData } as never)
  return Object.assign(document.createElement('canvas'), { width: 932, height: 684 })
}
const W = 932
const dot = (x: number, y: number): Command => ({ type: 'stroke', pen: 'crayon', color: '#E85A4F', width: 8 / W, points: [x, y] })
const rub = (...points: number[]): EraseCommand => ({ type: 'erase', width: 30 / W, points })

afterEach(() => vi.restoreAllMocks())

// 가는 점 하나는 0.007% 라 자국의 양만으로는 부스러기(0.02% 아래)와 가릴 수 없다
test.each<[string, Command[], boolean]>([
  ['지우개가 닿지 않은 가는 점은 그림이다', [dot(0.2, 0.2), rub(0.85, 0.85)], false],
  ['점을 둘러싸고 지나가도 닿지 않았으면 그림이다', [dot(0.5, 0.5), rub(0.4, 0.4, 0.6, 0.4, 0.6, 0.6, 0.4, 0.6)], false],
  ['큰 선을 다 지워도 닿지 않은 점은 그림이다', [dot(0.2, 0.2), { ...dot(0.5, 0.5), points: [0.4, 0.5, 0.6, 0.5] } as Command, rub(0.4, 0.5, 0.6, 0.5)], false],
  ['점을 지우기 전에 지나간 지우개는 치지 않는다', [rub(0.2, 0.2), dot(0.2, 0.2), rub(0.85, 0.85)], false],
  ['지우개가 지나간 점은 부스러기다', [dot(0.2, 0.2), rub(0.1, 0.2, 0.3, 0.2)], true],
  ['여러 번에 나누어 지웠어도 부스러기다', [dot(0.2, 0.2), dot(0.7, 0.7), rub(0.2, 0.2), rub(0.7, 0.71)], true],
  ['새 종이로 치운 선은 지우개가 닿지 않았어도 치지 않는다', [dot(0.8, 0.8), { type: 'clear' }, dot(0.2, 0.2), rub(0.2, 0.2)], true],
  // 15px 까지 지운다. 세로 0.02 는 13.7px, 0.024 는 16.4px 이다
  ['세로도 도화지 비율대로 잰다 (닿음)', [dot(0.2, 0.2), rub(0.2, 0.22)], true],
  ['세로도 도화지 비율대로 잰다 (안 닿음)', [dot(0.2, 0.2), rub(0.2, 0.224)], false],
])('조금만 남았을 때: %s', (_name, commands, bare) => {
  expect(isBare(paper(4), commands)).toBe(bare)
})

// 폭 932 도화지를 줄여 읽으면 233x171 이고, 그 0.02% 는 점 7.97개다
test.each([
  ['작은 부스러기만 남았으면 빈 종이', 7, 255, true],
  ['보통 굵기 점 하나(0.027%)가 남았으면 그림', 11, 255, false],
  ['옅게 남은 자국은 짙기만큼만 친다', 25, 80, true],
  ['옅어도 넓게 남았으면 그림', 26, 80, false],
  ['예시 그림의 바탕(종이색)만 남았으면 빈 종이', 20000, 255, true, 241],
  ['가장 밝은 크레파스(살구) 자국은 그림', 11, 255, false, 160],
])('지우개가 모두 지나갔을 때: %s', (_name, dots, alpha, bare, shade = 0) => {
  expect(isBare(paper(dots, alpha, shade), [dot(0.2, 0.2), rub(0.2, 0.2)])).toBe(bare)
})
