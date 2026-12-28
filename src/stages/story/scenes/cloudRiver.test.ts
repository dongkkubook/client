import { existsSync } from 'node:fs'
import { beforeEach, expect, test, vi } from 'vitest'
import { cloudRiver, ENOUGH, FAR, type CloudRiver, type RiverStep } from './cloudRiver'

const actor = { url: 'a', x: 550, y: 200, w: 280, h: 224, pixels: 1060, foot: 0.97 }
let river: CloudRiver
const at = (seconds: number) => river.scene.motion!.poseAt(seconds)
const open = (first: RiverStep) => cloudRiver({ rider: actor, friend: actor, first })
beforeEach(() => { river = open('cloud') })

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
    for (const layer of river.scene.layers) layer.onBitmap?.({ width: 7, height: 7 } as ImageBitmap)
  } finally {
    canvas.mockRestore()
  }
  at(1)
  // 구름 7(앞)과 구름 6(뒤)이 겹친 자리
  expect(river.sweep(880, 360)).toBe(7)
  expect(river.cleared()).toBe(1 / ENOUGH)
  expect(river.sweep(880, 360)).toBe(6)
  expect(river.sweep(500, 440)).toBe(0)
  expect(river.cleared()).toBe(2 / ENOUGH)
  expect([at(1)['cloud-6'].opacity, at(3)['cloud-6'].opacity, at(3)['cloud-0'].opacity]).toEqual([1, 0, 1])
})

test('빈 곳은 그대로 두고 보이는 구름을 한 장씩 걷으면 더 걷을 수 없다', () => {
  const canvas = cloudPixels()
  try {
    for (const layer of river.scene.layers) layer.onBitmap?.({ width: 7, height: 7 } as ImageBitmap)
  } finally {
    canvas.mockRestore()
  }
  at(1)
  expect(river.sweep(597, 417)).toBe(0)
  expect(river.cleared()).toBe(0)
  const points = [[990, 700], [195, 718], [528, 593], [1050, 600], [198, 588], [899, 484], [840, 258], [1002, 348], [204, 360], [990, 180], [672, 180], [246, 180]]
  expect(points.map(([x, y]) => river.sweep(x, y))).toEqual([13, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1])
  expect(river.cleared()).toBe(1)
  expect(river.sweep(246, 180)).toBe(0)
})

test('마지막 구름은 화면 밖에 있다가 내려오고, 남은 구름은 스스로 비켜난다', () => {
  const y = (t: number) => at(t).last.position[1]
  expect(y(5)).toBeLessThan(-700)
  river.enter('last')
  expect(y(7)).toBeCloseTo(0)
  expect(at(7)['cloud-0'].opacity).toBe(0)
  river.enter('open')
  // 이미 들어온 단계를 다시 알려도(나가기 확인에서 돌아옴) 처음부터 되풀이하지 않는다
  at(8)
  river.enter('open')
  expect([at(8).last.opacity, at(8).puff.opacity]).toEqual([0, 1])
  river.enter('play')
  expect([at(9).puff.opacity, at(9)['cloud-5'].opacity]).toEqual([0, 0])
})

test('주인공을 만지면 폴짝 뛰고 다음에는 춤춘다. 움직이는 동안 만진 것은 세지 않는다', () => {
  river = open('play')
  const still = at(1).rider.position[1]
  river.touch('rider')
  expect(at(1.35).rider.position[1]).toBeLessThan(still - 40)
  expect(at(1.35).word.opacity).toBe(1)
  river.touch('rider')
  at(4)
  river.touch('rider')
  expect(at(4.2).word.opacity).toBe(0)
  expect(at(4.14).rider.rotation).toBeGreaterThan(at(6).rider.rotation + 3)
})

test('새 친구가 움직이면 위에 앉은 주인공도 함께 움직인다', () => {
  river = open('play')
  const before = at(1)
  river.touch('friend')
  const after = at(1.35)
  for (const who of ['friend', 'rider']) expect(after[who].position[1]).toBeLessThan(before[who].position[1] - 15)
})

test('배를 타면 배와 주인공과 그림이 함께 흔들리고, 그림을 만지면 배보다 그림이 높이 뛴다. 고래일 때는 배가 없다', () => {
  expect(open('play').scene.layers.some(({ name }) => name === 'boat')).toBe(false)
  const aboard = () => cloudRiver({ rider: actor, friend: actor, boat: { ...actor, x: 152, w: 640 }, shift: [-54, 122], first: 'play' })
  river = aboard()
  const y = (t: number) => ['boat', 'rider', 'friend'].map((who) => at(t)[who].position[1])
  const [low, high] = [y(0.92), y(2.77)]
  low.forEach((one, i) => expect(one - high[i]).toBeGreaterThan(5))
  at(3)
  const still = y(3.35)
  at(3)
  river.touch('friend')
  const hopping = y(3.35)
  const rise = hopping.map((one, i) => still[i] - one)
  expect(rise[2]).toBeGreaterThan(rise[0] + 30)
  expect(Math.abs(rise[0])).toBeLessThan(10)
  // 소리말과 반짝임도 옮겨 선 주인공을 따라간다
  const word = (one: CloudRiver) => one.scene.motion!.poseAt(1).word.position
  expect(word(aboard()).map((v, i) => v - word(open('play'))[i])).toEqual([-54, 122])
})

const crossing = (touches: number[] = [], who: 'rider' | 'friend' = 'friend') => {
  const onLand = vi.fn()
  river = cloudRiver({ rider: actor, friend: actor, first: 'play', onLand })
  let took = 0
  for (let i = 0; i <= 25 * 30 && !took; i++) {
    if (touches.includes(i / 30)) river.touch(who)
    at(i / 30)
    if (onLand.mock.calls.length) took = i / 30
  }
  return { took, onLand }
}

test('만지지 않아도 물살을 따라 건너고, 만지면 더 빨리 건넌다', () => {
  const slow = crossing().took
  const fast = crossing([1, 2, 3, 4]).took
  expect(slow).toBeGreaterThan(10)
  expect(slow).toBeLessThan(18)
  expect(fast).toBeGreaterThan(5)
  expect(fast).toBeLessThan(slow - 2)
  expect(crossing([1, 2, 3, 4], 'rider').took).toBeLessThan(slow - 1)
})

test('구름이 걷히기 전에는 떠나지 않고, 나아간 만큼 배경과 물결이 함께 흐른다', () => {
  river = open('open')
  const back = (t: number) => at(t).back.position[0]
  const start = back(0)
  for (let t = 0; t < 5; t += 0.1) at(t)
  expect(back(5)).toBe(start)
  river.enter('play')
  river.touch('friend')
  const wave = at(5)['wave-3'].position[0]
  for (let t = 5; t < 7; t += 0.1) at(t)
  expect(back(7)).toBeLessThan(start - 100)
  expect(at(7)['wave-3'].position[0] - wave).toBeCloseTo(back(7) - start)
})

test('다 건너면 주인공이 건너편에 내리고 한 번만 알린다. 홈에 다녀오면 다시 알린다', () => {
  const { took, onLand } = crossing([1, 2, 3])
  const landed = at(took)
  expect(landed.back.position[0]).toBeCloseTo((1194 + FAR) / 2 - FAR, 0)
  expect(landed.rider.position[0]).toBeCloseTo(975)
  for (let t = took; t < took + 3; t += 0.1) at(t)
  expect(onLand).toHaveBeenCalledTimes(1)
  river.enter('play')
  for (let t = took + 3; t < took + 5; t += 0.1) at(t)
  expect(onLand).toHaveBeenCalledTimes(2)
})

test('강을 건너는 데 쓰는 그림 파일이 모두 있다', () => {
  for (const { url } of open('cloud').scene.layers) if (url !== actor.url) expect(existsSync(`public${url}`), url).toBe(true)
})
