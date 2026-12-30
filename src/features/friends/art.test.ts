import { afterEach, expect, test, vi } from 'vitest'
import type { Command } from '../../drawing-engine'
import { FRIEND_ART } from './draw'
import { FACE } from './picks'
import * as cutout from '../drawing/cutout'
import { createFriendArt, mostOf } from './art'

// 화면에 적는 색 이름이 바뀌어도 고르는 종이는 그대로여야 한다
vi.mock('../drawing/screens', async (load) => {
  const real = await load<typeof import('../drawing/screens')>()
  return { ...real, PARTS: real.PARTS.map((one) => ({ ...one, n: '색 / 바꾼 이름' })), PEN_COLORS: real.PEN_COLORS.map(([hex, name]) => [hex, `${name}색`]) }
})
const ink = (...colors: string[]) => new Uint8ClampedArray(colors.flatMap((hex) => (hex ? [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16)).concat(255) : [0, 0, 0, 0])))
afterEach(() => { vi.restoreAllMocks() })

test('가장 많은 색과 구별되는 크레파스 종이를 고른다. 고르기 어려우면 노랑이다', () => {
  const [red, green, blue, yellow, black] = ['#E85A4F', '#4DA151', '#4A9FD8', '#F9CE56', '#3A3532']
  expect([ink(red, red, blue), ink(green), ink(blue), ink(yellow, yellow, red), ink(black), ink('', '')].map((one) => mostOf(one).light)).toEqual(['p65664150fc', 'friend-light-apricot', 'friend-light-yellow', 'friend-light-green', 'friend-light-yellow', 'friend-light-yellow'])
})

test('형광펜처럼 비치는 색도 센다', () => {
  const pale = ink('#E85A4F')
  pale[3] = 107
  expect(mostOf(pale)).toMatchObject({ color: '빨강색', light: 'p65664150fc' })
  const faint = ink('#E85A4F', '#E85A4F', '#4DA151')
  faint[3] = faint[7] = 100
  expect(mostOf(faint).color).toBe('초록색')
  expect(mostOf(ink('')).color).toBe('')
})

test('오려 낸 친구는 그림마다 번호가 다르고 그림을 적어 둔다. 빈 도화지면 비운다', async () => {
  const image = document.createElement('canvas')
  const drawImage = vi.fn()
  vi.spyOn(cutout, 'cutOut').mockReturnValue({ image, w: 100, h: 200, scale: 2, pad: 10 })
  vi.spyOn(cutout, 'sheet').mockReturnValue({ canvas: image, pen: { clearRect() {}, drawImage, getImageData: () => ({ data: ink('#4DA151') }) } as unknown as CanvasRenderingContext2D })
  vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation((done) => done(new Blob(['친구'])))
  const line: Command[] = [{ type: 'clear' }]
  const kept = new Map<string, Command[]>()
  let most = ''
  const make = () => createFriendArt({ drawings: () => kept, keep: (id, commands, _hero, color) => { kept.set(id, commands); most = color } })
  const made = make()
  made.take(line)
  made.take(line)
  expect(made.art()).toMatchObject({ n: 2, light: 'friend-light-apricot' })
  expect(most).toBe('초록색')
  const file = async () => new Blob(['파일'])
  expect(await Promise.all([2, 9].map(async (n) => (await made.dress(`${FRIEND_ART}~${n}`, file)).text()))).toEqual(['친구', '파일'])
  // 엔진을 새로 만들어도 적어 둔 그림으로 다시 만들고, 새 번호는 겹치지 않는다
  const again = make()
  drawImage.mockClear()
  expect(await (await again.dress(`${FACE}~1`, file)).text()).toBe('친구')
  expect(drawImage).toHaveBeenCalledOnce()
  expect(await (await again.dress(`${FACE}~9`, file)).text()).toBe('파일')
  again.take(line)
  expect([...kept.keys()]).toEqual(['mine~1', 'mine~2', 'mine~3'])
  made.take(null)
  expect(made.art()).toBeUndefined()
})

test('입체 홈의 바닥에 세울 조각은 바닥에 닿고, 옆면을 두르는 선이 시계 반대 방향으로 닫혀 있다', () => {
  const image = Object.assign(document.createElement('canvas'), { width: 120, height: 220 })
  const edge: [number, number][] = [[10, 10], [110, 10], [110, 210], [10, 210]]
  vi.spyOn(cutout, 'cutOut').mockReturnValue({ image, w: 100, h: 200, scale: 1, pad: 10, joined: { x: 0, y: 0, paper: image, edge } })
  const { piece } = createFriendArt({ drawings: () => new Map([['mine~5', []]]), keep: vi.fn() })
  const { x, y, w, h, c: [ring] } = piece('friend-mine~5')!
  expect(x + w / 2).toBeCloseTo(0)
  expect(ring).toHaveLength(121)
  expect(y - h).toBeLessThan(0)
  expect(Math.min(...ring.map(([, up]) => up))).toBeGreaterThan(-10)
  expect(ring[0]).toEqual(ring.at(-1))
  expect(ring.slice(1).reduce((sum, [px, py], i) => sum + ring[i][0] * py - px * ring[i][1], 0)).toBeGreaterThan(0)
  expect([piece('friend-whale'), piece('friend-mine~6'), piece('frame-mine~5')]).toEqual([undefined, undefined, undefined])
})
