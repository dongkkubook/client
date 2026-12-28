import { afterEach, expect, test, vi } from 'vitest'
import type { Command } from '../../../drawing-engine'
import { FRIEND_ART } from '../data/drawFriend'
import * as cutout from './cutout'
import { createFriendArt, lightOf } from './friendArt'

// 화면에 적는 색 이름이 바뀌어도 고르는 종이는 그대로여야 한다
vi.mock('../data/drawScreens', async (load) => {
  const real = await load<typeof import('../data/drawScreens')>()
  return { ...real, PARTS: real.PARTS.map((one) => ({ ...one, n: '색 / 바꾼 이름' })), PEN_COLORS: real.PEN_COLORS.map(([hex]) => [hex, '바꾼 이름']) }
})
const ink = (...colors: string[]) => new Uint8ClampedArray(colors.flatMap((hex) => (hex ? [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16)).concat(255) : [0, 0, 0, 0])))
afterEach(() => { vi.restoreAllMocks() })

test('가장 많은 색과 구별되는 크레파스 종이를 고른다. 고르기 어려우면 노랑이다', () => {
  const [red, green, blue, yellow, black] = ['#E85A4F', '#4DA151', '#4A9FD8', '#F9CE56', '#3A3532']
  expect([ink(red, red, blue), ink(green), ink(blue), ink(yellow, yellow, red), ink(black), ink('', '')].map(lightOf)).toEqual(['p65664150fc', 'friend-light-apricot', 'friend-light-yellow', 'friend-light-green', 'friend-light-yellow', 'friend-light-yellow'])
})

test('오려 낸 친구는 그림마다 번호가 다르고, 빈 도화지면 비운다', async () => {
  const image = document.createElement('canvas')
  vi.spyOn(cutout, 'cutOut').mockReturnValue({ image, w: 100, h: 200, scale: 2, pad: 10 })
  vi.spyOn(cutout, 'sheet').mockReturnValue({ canvas: image, pen: { clearRect() {}, getImageData: () => ({ data: ink('#4DA151') }) } as unknown as CanvasRenderingContext2D })
  vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation((done) => done(new Blob(['친구'])))
  const line: Command[] = [{ type: 'clear' }]
  const made = createFriendArt()
  made.take(line)
  made.take(line)
  expect(made.art()).toMatchObject({ n: 2, light: 'friend-light-apricot' })
  const file = async () => new Blob(['파일'])
  expect(await Promise.all([2, 1].map(async (n) => (await made.dress(`${FRIEND_ART}~${n}`, file)).text()))).toEqual(['친구', '파일'])
  made.take(null)
  expect(made.art()).toBeUndefined()
})
