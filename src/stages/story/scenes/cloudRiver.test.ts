import { beforeEach, expect, test } from 'vitest'
import { cloudRiver, ENOUGH, type CloudRiver, type RiverStep } from './cloudRiver'

const actor = { url: 'a', x: 550, y: 200, w: 280, h: 224, pixels: 1060, foot: 0.97 }
let river: CloudRiver
const at = (seconds: number) => river.scene.motion!.poseAt(seconds)
const open = (first: RiverStep) => cloudRiver({ rider: actor, friend: actor, first })
beforeEach(() => { river = open('cloud') })

test('한 번에 맨 위 구름 하나만 걷히고, 걷힌 구름은 비켜나며 사라진다', () => {
  at(1)
  // 구름 7(앞)과 구름 6(뒤)이 겹친 자리
  expect([river.sweep(800, 400), river.sweep(800, 400)]).toEqual([7, 6])
  expect(river.sweep(500, 440)).toBe(0)
  expect(river.cleared()).toBe(2 / ENOUGH)
  expect([at(1)['cloud-6'].opacity, at(3)['cloud-6'].opacity, at(3)['cloud-0'].opacity]).toEqual([1, 0, 1])
})

test('구름이 없는 자리에서도 바라면 가장 가까운 구름부터 하나씩 걷히고, 다 걷으면 0이다', () => {
  expect([river.sweep(500, 440), river.sweep(500, 440, true), river.sweep(500, 440, true)]).toEqual([0, 7, 10])
  const rest = Array.from({ length: 12 }, () => river.sweep(500, 440, true))
  expect([new Set(rest).size, rest.at(-1), river.cleared()]).toEqual([12, 0, 1])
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
  expect(at(4.14).rider.position[0]).toBeGreaterThan(at(6).rider.position[0] + 5)
})

test('새 친구가 움직이면 위에 앉은 주인공도 함께 움직인다', () => {
  river = open('play')
  const before = at(1)
  river.touch('friend')
  const after = at(1.35)
  for (const who of ['friend', 'rider']) expect(after[who].position[1]).toBeLessThan(before[who].position[1] - 15)
})

test('배를 타면 배와 주인공과 그림이 함께 흔들리고, 그림을 만지면 그림만 폴짝 뛴다. 고래일 때는 배가 없다', () => {
  expect(open('play').scene.layers.some(({ name }) => name === 'boat')).toBe(false)
  river = cloudRiver({ rider: actor, friend: actor, boat: { ...actor, x: 152, w: 640 }, shift: [-54, 122], first: 'play' })
  const y = (t: number) => ['boat', 'rider', 'friend'].map((who) => at(t)[who].position[1])
  const [low, high] = [y(0.92), y(2.77)]
  low.forEach((one, i) => expect(one - high[i]).toBeGreaterThan(5))
  at(3)
  const still = y(3.35)
  at(3)
  river.touch('friend')
  const hopping = y(3.35)
  expect(hopping.slice(0, 2)).toEqual(still.slice(0, 2))
  expect(hopping[2]).toBeLessThan(still[2] - 40)
  // 소리말과 반짝임도 옮겨 선 주인공을 따라간다
  const word = (one: CloudRiver) => one.scene.motion!.poseAt(1).word.position
  expect(word(river).map((v, i) => v - word(open('play'))[i])).toEqual([-54, 122])
})
