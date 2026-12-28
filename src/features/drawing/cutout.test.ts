import { expect, test } from 'vitest'
import { boundsOf, fillPaper, fitIn } from './cutout'

/** 글자로 그린 그림: # 은 진한 자국, · 은 눈에 안 보이는 자국 */
const pixels = (...rows: string[]) => new Uint8ClampedArray(rows.flatMap((row) => [...row].flatMap((c) => [10, 20, 30, c === '#' ? 255 : c === '·' ? 9 : 0])))
const alphas = (data: Uint8ClampedArray, W: number) => Array.from({ length: data.length / 4 / W }, (_, y) => Array.from({ length: W }, (_, x) => (data[(y * W + x) * 4 + 3] > 127 ? '#' : ' ')).join(''))

test('떨어진 조각까지 모두 들어가게 자르고, 보이지 않는 자국은 세지 않는다', () => {
  expect(boundsOf(pixels('·     ', ' #    ', '    # ', '     ·'), 6)).toEqual([1, 1, 4, 2])
  expect(boundsOf(pixels('  ', ' ·'), 2)).toBeNull()
})

test('선으로만 그린 그림은 속까지 종이로 채우고, 열린 곳과 떨어진 조각 사이는 비워 둔다', () => {
  const data = pixels('       ', ' ### # ', ' # #   ', ' ### ##', '     # ')
  fillPaper(data, 7)
  expect(alphas(data, 7)).toEqual(['       ', ' ### # ', ' ###   ', ' ### ##', '     # '])
  expect([...data.slice(0, 3)]).toEqual([255, 246, 226])
})

/** 도화지에서 w×h인 그림을 자리에 맞춘 크기와 바닥 */
const put = (w: number, h: number, flat = false) => {
  const [x, y, width, height] = fitIn({ image: { width: w * 2 + 20, height: h * 2 + 20 }, w, h, scale: 2, pad: 10 }, [340, 390, 300, 300], flat)
  const pad = (width / (w * 2 + 20)) * 10
  return { left: Math.round(x + pad), w: Math.round(width - pad * 2), h: Math.round(height - pad * 2), bottom: Math.round(y + height - pad) }
}

test('큰 그림은 자리에 꼭 맞고 발이 바닥에 닿는다. 점 하나는 1.5배까지만 커진다', () => {
  expect(put(300, 600)).toEqual({ left: 265, w: 150, h: 300, bottom: 540 })
  expect(put(900, 450)).toEqual({ left: 190, w: 300, h: 150, bottom: 540 })
  expect(put(20, 20)).toEqual({ left: 325, w: 30, h: 30, bottom: 540 })
  // 종이에 붙인 그림은 가운데에 온다
  expect(put(900, 450, true).bottom).toBe(465)
})
