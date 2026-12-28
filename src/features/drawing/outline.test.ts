import { expect, test } from 'vitest'
import { headingOf } from '../kid/layers/screens/cutFriend'
import { bridgesOf, edgesOf, evenly, type Spot } from './outline'

const pixels = (...rows: string[]) => new Uint8ClampedArray(rows.flatMap((row) => [...row].flatMap((c) => [0, 0, 0, c === '#' ? 255 : 0])))
/** 시계 방향이면 양수인 넓이 */
const area = (edge: Spot[]) => edge.reduce((sum, [x, y], i) => sum + (x * edge[(i + 1) % edge.length][1] - edge[(i + 1) % edge.length][0] * y) / 2, 0)

test('조각마다 바깥 선을 맨 위에서 시계 방향으로 한 바퀴 뽑는다. 점 하나도, 종이 끝에 닿은 것도 된다', () => {
  const edges = edgesOf(pixels('##   ', '##  #', '  #  ', '#####'), 5)
  // 모서리만 닿은 칸은 한 조각이다
  expect(edges.map((edge) => [edge[0], area(edge)])).toEqual([[[0, 0], 10], [[4, 1], 1]])
  expect(edgesOf(pixels('   ', '   '), 3)).toEqual([])
  expect(edgesOf(pixels('###', '###'), 3)).toEqual([[[0, 0], [1, 0], [2, 0], [3, 0], [3, 1], [3, 2], [2, 2], [1, 2], [0, 2], [0, 1]]])
})

test('떨어진 조각은 가장 가까운 곳끼리 이어 한 장이 된다', () => {
  const edges = edgesOf(pixels('#   #    #'), 10)
  expect(bridgesOf(edges, 1).map(([a, b]) => [a[0], b[0]])).toEqual([[1, 4], [5, 9]])
  expect(bridgesOf(edges.slice(0, 1))).toEqual([])
})

test('길은 같은 간격으로 나뉘고, 가위는 한 바퀴 도는 동안 갑자기 돌지 않는다', () => {
  for (const [w, h] of [[80, 50], [6, 6], [120, 4]]) {
    const path = evenly(edgesOf(pixels(...Array.from({ length: h }, () => '#'.repeat(w))), w)[0], 240)
    const steps = path.map(([x, y], i) => Math.hypot(path[(i + 1) % 240][0] - x, path[(i + 1) % 240][1] - y))
    expect(Math.max(...steps) / (steps.reduce((a, b) => a + b) / 240)).toBeLessThan(1.1)
    const heading = headingOf(path)
    expect(heading[240] - heading[0]).toBeCloseTo(Math.PI * 2)
    expect(Math.max(...heading.slice(1).map((v, i) => Math.abs(v - heading[i])))).toBeLessThan(0.4)
  }
})
