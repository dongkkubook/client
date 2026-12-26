import { expect, test } from 'vitest'
import { brokenBridge } from './brokenBridge'

const scene = brokenBridge('pa1c577b76a')
const { duration, poseAt, cameraAt } = scene.motion!

/** 이름이 name인 그림이 t초에 화면에서 놓이는 자리. art는 그림 안에서 볼 자리(px) */
const onScreen = (name: string, t: number, textureHeight: number, [ax, ay]: [number, number]) => {
  const layer = scene.layers.find((one) => one.name === name)!
  const { position: [x, y], scale = 1 } = poseAt(t)[name]
  const { center: [cx, cy], zoom } = cameraAt!(t)
  const px = (layer.height / textureHeight) * scale
  return [(x + (ax - layer.pivotPx[0]) * px - cx) * zoom + 597, (y + (ay - layer.pivotPx[1]) * px - cy) * zoom + 417]
}
const near = (actual: number[], expected: number[]) => actual.forEach((v, i) => expect(Math.abs(v - expected[i]), `${actual} ≠ ${expected}`).toBeLessThan(1.5))

test('주인공과 그림자는 첫 장면(SCR-45)의 자리에서 시작해 사건 화면(SCR-47)의 자리에서 멈춘다', () => {
  // 그림의 왼쪽 위 여백 [16, 8]을 뺀 몸의 왼쪽 위
  near(onScreen('hero', 0, 498, [16, 8]), [25.07, 396])
  near(onScreen('hero', duration, 498, [16, 8]), [12.11, 290.2])
  near(onScreen('shadow', 0, 168, [0, 0]), [88, 539])
  near(onScreen('shadow', duration, 168, [0, 0]), [86, 458])
  expect(poseAt(duration).hero.rotation).toBeCloseTo(0)
})

test('다리는 처음에 멀쩡하고, 끝에는 조각이 사라지고 무너진 강만 남는다', () => {
  const pieces = (t: number) => [1, 2, 3, 4].map((i) => poseAt(t)[`bridge-${i}`])
  const start = scene.layers.filter(({ name }) => name?.startsWith('bridge'))
  pieces(0).forEach(({ position, rotation, opacity }, i) => {
    near(position, start[i].position)
    expect(rotation).toBeCloseTo(0)
    expect(opacity).toBe(1)
  })
  expect([poseAt(0).river.opacity, poseAt(duration).river.opacity]).toEqual([0, 1])
  pieces(duration).forEach(({ opacity }) => expect(opacity).toBe(0))
  // 강이 다 나타나기 전에 조각이 먼저 사라지지 않는다
  for (let t = 0; t < duration; t += 0.05) if (poseAt(t).river.opacity! < 1) pieces(t).forEach(({ opacity }) => expect(opacity).toBe(1))
})

test('이미 무너진 장면은 움직임 없이 끝 모습 그대로다', () => {
  const over = brokenBridge('pa1c577b76a', true)
  expect(over.motion!.duration).toBe(0)
  expect(over.motion!.poseAt(0)).toEqual(poseAt(duration))
  expect(over.motion!.cameraAt!(0)).toEqual(cameraAt!(duration))
})
