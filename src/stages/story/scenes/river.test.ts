import { existsSync } from 'node:fs'
import { expect, test, vi } from 'vitest'
import { createRiver, FAR, type River, type RiverStep } from './river'

const actor = { url: 'a', x: 550, y: 200, w: 280, h: 224, pixels: 1060, foot: 0.97 }
let river: River
const at = (seconds: number) => river.scene.motion!.poseAt(seconds)
const open = (first: RiverStep) => createRiver({ rider: actor, friend: actor, first })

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
  const aboard = () => createRiver({ rider: actor, friend: actor, boat: { ...actor, x: 152, w: 640 }, shift: [-54, 122], first: 'play' })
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
  const word = (one: River) => one.scene.motion!.poseAt(1).word.position
  expect(word(aboard()).map((v, i) => v - word(open('play'))[i])).toEqual([-54, 122])
})

const crossing = (touches: number[] = [], who: 'rider' | 'friend' = 'friend') => {
  const onLand = vi.fn()
  river = createRiver({ rider: actor, friend: actor, first: 'play', onLand })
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

test('드러나기 전에는 떠나지 않고, 나아간 만큼 배경과 물결이 함께 흐른다', () => {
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
  for (const { url } of open('covered').scene.layers) if (url !== actor.url) expect(existsSync(`public${url}`), url).toBe(true)
})
