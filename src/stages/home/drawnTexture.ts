import { NoColorSpace, Texture } from 'three'

/** 캔버스에 그린 그림의 점을 읽어 둔다. 그래픽 장치가 꺼지면 캔버스의 내용은 지워지지만 이것은 남는다 */
export const readDrawing = (g: CanvasRenderingContext2D) => g.getImageData(0, 0, g.canvas.width, g.canvas.height)

/** 캔버스에 그린 그림으로 재질을 만든다. 그래픽 연결이 돌아오면 three.js가 읽어 둔 점을 다시 올린다 */
export function drawnTexture(g: CanvasRenderingContext2D) {
  const t = new Texture(readDrawing(g))
  t.colorSpace = NoColorSpace
  t.needsUpdate = true
  return t
}
