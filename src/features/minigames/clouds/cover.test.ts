import { existsSync } from 'node:fs'
import { beforeEach, expect, test, vi } from 'vitest'
import { createClouds, ENOUGH, type Clouds } from './cover'

let clouds: Clouds
const at = (seconds: number) => clouds.poseAt(seconds)
beforeEach(() => { clouds = createClouds({ first: 'cloud' }) })

// 7×7 종이에서 가장자리 한 칸은 투명하고 가운데 5×5만 불투명하다.
function cloudPixels() {
  const data = new Uint8ClampedArray(7 * 7 * 4)
  for (let y = 1; y <= 5; y++) for (let x = 1; x <= 5; x++) data[(7 * y + x) * 4 + 3] = 255
  return vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
    drawImage() {}, getImageData: () => ({ data }),
  } as unknown as CanvasRenderingContext2D)
}

test('한 번에 맨 위 구름 하나만 걷히고, 걷힌 구름은 비켜나며 사라진다', () => {
  const canvas = cloudPixels()
  try {
    for (const layer of clouds.layers) layer.onBitmap?.({ width: 7, height: 7 } as ImageBitmap)
  } finally {
    canvas.mockRestore()
  }
  at(1)
  // 구름 7(앞)과 구름 6(뒤)이 겹친 자리
  expect(clouds.sweep(880, 360)).toBe(7)
  expect(clouds.cleared()).toBe(1 / ENOUGH)
  expect(clouds.sweep(880, 360)).toBe(6)
  expect(clouds.sweep(500, 440)).toBe(0)
  expect(clouds.cleared()).toBe(2 / ENOUGH)
  expect([at(1)['cloud-6'].opacity, at(3)['cloud-6'].opacity, at(3)['cloud-0'].opacity]).toEqual([1, 0, 1])
})

test('빈 곳은 그대로 두고 보이는 구름을 한 장씩 걷으면 더 걷을 수 없다', () => {
  const canvas = cloudPixels()
  try {
    for (const layer of clouds.layers) layer.onBitmap?.({ width: 7, height: 7 } as ImageBitmap)
  } finally {
    canvas.mockRestore()
  }
  at(1)
  expect(clouds.sweep(597, 417)).toBe(0)
  expect(clouds.cleared()).toBe(0)
  const points = [[990, 700], [195, 718], [528, 593], [1050, 600], [198, 588], [899, 484], [840, 258], [1002, 348], [204, 360], [990, 180], [672, 180], [246, 180]]
  expect(points.map(([x, y]) => clouds.sweep(x, y))).toEqual([13, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1])
  expect(clouds.cleared()).toBe(1)
  expect(clouds.sweep(246, 180)).toBe(0)
})

test('마지막 구름은 화면 밖에 있다가 내려오고, 남은 구름은 스스로 비켜난다', () => {
  const y = (t: number) => at(t).last.position[1]
  expect(y(5)).toBeLessThan(-700)
  clouds.enter('last')
  expect(y(7)).toBeCloseTo(0)
  expect(at(7)['cloud-0'].opacity).toBe(0)
  clouds.enter('open')
  // 이미 들어온 단계를 다시 알려도(나가기 확인에서 돌아옴) 처음부터 되풀이하지 않는다
  at(8)
  clouds.enter('open')
  expect([at(8).last.opacity, at(8).puff.opacity]).toEqual([0, 1])
  clouds.enter('play')
  expect([at(9).puff.opacity, at(9)['cloud-5'].opacity]).toEqual([0, 0])
})

test('구름 그림 파일이 모두 있다', () => {
  for (const { url } of clouds.layers) expect(existsSync(`public${url}`), url).toBe(true)
})

test('강으로 바로 넘어가면 첫 프레임부터 구름과 덮개와 잔상이 없다', () => {
  at(1)
  clouds.enter('last')
  clouds.enter('play')
  const frame = at(1)
  for (const name of ['cover', 'last', 'puff', 'cloud-0', 'cloud-7']) expect(frame[name].opacity).toBe(0)
})
