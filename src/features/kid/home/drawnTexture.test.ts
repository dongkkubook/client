import { expect, test, vi } from 'vitest'
import { drawnTexture } from './drawnTexture'

test('그린 그림의 재질은 지워질 수 있는 캔버스 대신 읽어 둔 점을 들고 있다', () => {
  const drawing = { width: 64, height: 32, data: new Uint8ClampedArray(64 * 32 * 4).fill(200) }
  const getImageData = vi.fn(() => drawing)
  const canvas = { width: 64, height: 32 }

  const texture = drawnTexture({ canvas, getImageData } as unknown as CanvasRenderingContext2D)

  expect(getImageData).toHaveBeenCalledWith(0, 0, 64, 32)
  expect(texture.image).toBe(drawing)
  // 처음 한 번은 올리도록 알려야 한다
  expect(texture.version).toBe(1)
})
