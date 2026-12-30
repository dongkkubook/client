import { afterEach, expect, test, vi } from 'vitest'
import { screenData } from '../../app/screenData'
import { EASEL_PICKS, FRIEND_HERO } from '../../figma/ids'
import type { Command } from '../../drawing-engine'
import * as cutout from '../drawing/cutout'
import { createEaselArt } from './easelArt'

afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals() })

const { screens } = screenData
const line = (x: number): Command => ({ type: 'stroke', pen: 'crayon', color: '#E85A4F', width: 0.02, points: [x, 0.2] })
const keyOf = (def: { layers: { n: string; k?: string }[] }) => def.layers.find((L) => L.n === '고르기 / 이젤')!.k

test('그림이 달라졌을 때만 이젤의 그림을 새로 부르고, 빈 도화지면 그대로 둔다. 어느 누가 나올까요에서나 같은 그림이 걸린다', () => {
  const { hang } = createEaselArt()
  const [a, b] = [line(0.1), line(0.3)]
  // 첫 획을 긋는 동안
  expect(keyOf(hang(screens[FRIEND_HERO.before], []))).toBe('xeasel')
  const keys = [[a], [a], [a, b], [a]].map((commands) => keyOf(hang(screens[FRIEND_HERO.before], commands)))
  expect(keys).toEqual(['xeasel~1', 'xeasel~1', 'xeasel~2', 'xeasel~3'])
  expect(EASEL_PICKS.flat()).toHaveLength(12)
  for (const id of EASEL_PICKS.flat()) expect(keyOf(hang(screens[id], [a])), id).toBe('xeasel~3')
  expect(keyOf(hang(screens[FRIEND_HERO.before], null))).toBe('xeasel')
})

test('그린 것만 테두리 없이 종이 가운데에 얹는다. 지나간 번호면 빈 이젤이다', async () => {
  const drawImage = vi.fn()
  const image = Object.assign(document.createElement('canvas'), { width: 104, height: 204 })
  const cutOut = vi.spyOn(cutout, 'cutOut').mockReturnValue({ image, w: 100, h: 200, scale: 1, pad: 2 })
  const page = { width: 876, height: 1044, close: vi.fn() }
  vi.stubGlobal('createImageBitmap', async () => page)
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({ drawImage } as unknown as CanvasRenderingContext2D)
  vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation((done) => done(new Blob(['그림'])))
  const { hang, dress } = createEaselArt()
  hang(screens[FRIEND_HERO.before], [line(0.1)])
  const file = async () => new Blob(['파일'])
  expect(await (await dress('xeasel~1', file)).text()).toBe('그림')
  expect(cutOut.mock.calls[0][1]).toBe(0)
  const [, x, y, w, h] = drawImage.mock.calls[1]
  expect([x + w / 2, y + h / 2]).toEqual([expect.closeTo(367), expect.closeTo(405)])
  // 테이프(210px 위)와 노란 크레용(564px 오른쪽)에 닿지 않는다
  expect(x > 143 && x + w < 564 && y > 200 && y + h < 625).toBe(true)
  hang(screens[FRIEND_HERO.before], [line(0.1), line(0.3)])
  expect(await (await dress('xeasel~1', file)).text()).toBe('파일')
})
