// 아이 그림 오려 내기: 그리기 명령을 다시 그려 빈 곳을 잘라 내고, 크림색 종이 테두리와 그림자를 붙인다. 선과 색은 그대로 둔다.
// 이야기를 모른다. 아이가 그린 것을 화면에 세우는 곳이면 어디서나 쓴다.
import { PAPER, replay, type Command } from '../../../drawing-engine'
import { bridgesOf, edgesOf, type Spot } from './outline'

/** 오림 테두리의 색(#FFF6E2). 캐릭터의 테두리와 같다 */
const CREAM = [255, 246, 226]
const SHADOW = 'rgba(62, 44, 28, .32)'
/** 그림의 긴 쪽(px). 작은 그림은 도화지의 LIMIT배까지만 크게 다시 그린다 */
const LONG = 640
const LIMIT = 3
/** 테두리의 폭(px) */
const RIM = 13
/** 자국이 있는 곳을 찾을 때 도화지를 이만큼 줄여서 본다 */
const PEEK = 0.5
/** 눈에 보이는 가장 옅은 자국 (0~255) */
const SPECK = 24

/** w·h는 도화지(폭 932)에서 그림의 크기, scale은 image의 px ÷ 도화지의 px, pad는 그림 둘레에 테두리와 그림자가 들어간 여백(px) */
export type Cutout = { image: HTMLCanvasElement; w: number; h: number; scale: number; pad: number; joined?: Joined }
/** 한 장으로 이어 오렸을 때: 도화지에서 그림의 왼쪽 위 자리, 그림자와 그림이 없는 종이, 그 종이의 바깥 선(image의 px) */
export type Joined = { x: number; y: number; paper: HTMLCanvasElement; edge: Spot[] }
/** 그림을 놓을 자리: 가운데 x, 가운데 y, 너비, 높이 */
export type Box = [x: number, y: number, w: number, h: number]

/** 자국이 있는 곳: 왼쪽, 위, 너비, 높이(px). 빈 그림이면 null */
export function boundsOf(data: Uint8ClampedArray, W: number): Box | null {
  let [left, top, right, bottom] = [W, Infinity, -1, -1]
  for (let at = 3; at < data.length; at += 4) {
    if (data[at] < SPECK) continue
    const i = (at - 3) / 4
    const [x, y] = [i % W, Math.floor(i / W)]
    left = Math.min(left, x)
    right = Math.max(right, x)
    top = Math.min(top, y)
    bottom = y
  }
  return right < 0 ? null : [left, top, right - left + 1, bottom - top + 1]
}

/** 번진 모양을 크림색 종이로 바꾼다. 선으로만 그린 그림도 속이 비치지 않게, 바깥에서 닿을 수 없는 곳까지 채운다 */
export function fillPaper(data: Uint8ClampedArray, W: number) {
  const H = data.length / 4 / W
  const outside = new Uint8Array(W * H)
  const queue: number[] = []
  const visit = (x: number, y: number) => {
    const i = y * W + x
    if (x < 0 || y < 0 || x >= W || y >= H || outside[i] || data[i * 4 + 3] > 127) return
    outside[i] = 1
    queue.push(i)
  }
  for (let x = 0; x < W; x++) { visit(x, 0); visit(x, H - 1) }
  for (let y = 0; y < H; y++) { visit(0, y); visit(W - 1, y) }
  for (let i = queue.pop(); i !== undefined; i = queue.pop()) {
    const [x, y] = [i % W, Math.floor(i / W)]
    visit(x - 1, y)
    visit(x + 1, y)
    visit(x, y - 1)
    visit(x, y + 1)
  }
  outside.forEach((out, i) => {
    data.set(CREAM, i * 4)
    if (!out) data[i * 4 + 3] = 255
  })
}

export function sheet(w: number, h: number) {
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(w))
  canvas.height = Math.max(1, Math.round(h))
  const pen = canvas.getContext('2d')
  if (pen) pen.imageSmoothingQuality = 'high'
  return pen && { canvas, pen }
}

export const toBlob = (canvas: HTMLCanvasElement, type = 'image/webp') => new Promise<Blob>((done, fail) => canvas.toBlob((blob) => (blob ? done(blob) : fail(new Error('그림을 만들지 못함'))), type, 0.92))

/** 떨어진 조각을 종이 띠로 이어 한 장으로 만들고, 바깥 선을 돌려준다 */
function join(pen: CanvasRenderingContext2D, rim: number): Spot[] {
  const { width, height } = pen.canvas
  const all = edgesOf(pen.getImageData(0, 0, width, height).data, width)
  // 테두리만큼도 번지지 못한 것은 크레파스 가루라 잇지 않는다
  const edges = all.filter((edge) => edge.length > rim * 4)
  if (edges.length < 2) return edges[0] ?? all[0] ?? [[width / 2, height / 2]]
  pen.beginPath()
  for (const [a, b] of bridgesOf(edges)) {
    pen.moveTo(...a)
    pen.lineTo(...b)
  }
  Object.assign(pen, { lineWidth: rim * 2.5, lineCap: 'round', strokeStyle: '#000' })
  pen.stroke()
  // 띠에 둘러싸인 곳도 종이로 채운다
  const spread = pen.getImageData(0, 0, width, height)
  fillPaper(spread.data, width)
  pen.putImageData(spread, 0, 0)
  return edgesOf(spread.data, width).reduce((a, b) => (b.length > a.length ? b : a))
}

/** 그린 것을 오려 낸다. rim이 0이면 테두리와 그림자 없이 그린 그대로다. single이면 떨어진 조각을 이어 한 장으로 오린다. 빈 도화지이거나 캔버스를 못 쓰면 null */
export function cutOut(commands: Command[], rim = RIM, single = false): Cutout | null {
  const [W, H] = [PAPER.w, PAPER.h]
  const peek = sheet(W * PEEK, H * PEEK)
  if (!peek) return null
  replay(peek.pen, commands, W * PEEK, H * PEEK)
  const found = boundsOf(peek.pen.getImageData(0, 0, peek.canvas.width, peek.canvas.height).data, peek.canvas.width)
  if (!found) return null
  const [x, y, w, h] = found.map((v) => v / PEEK)
  const scale = Math.min(LONG / Math.max(w, h), LIMIT)
  const pad = Math.ceil(rim * 2) + 2
  const [art, paper, whole] = [0, 1, 2].map(() => sheet(w * scale + pad * 2, h * scale + pad * 2))
  if (!art || !paper || !whole) return null
  const { width, height } = art.canvas
  art.pen.translate(pad - x * scale, pad - y * scale)
  // 도화지 밖까지 그은 선은 도화지 끝에서 자른다. 그래야 그쪽에도 테두리가 둘린다
  art.pen.beginPath()
  art.pen.rect(0, 0, W * scale, H * scale)
  art.pen.clip()
  replay(art.pen, commands, W * scale, H * scale)
  if (!rim) return { image: art.canvas, w, h, scale, pad }

  // 그림을 둥글게 돌려 찍어 테두리만큼 번지게 한다
  for (const [far, times] of [[0, 1], [rim / 2, 12], [rim, 40]]) {
    for (let i = 0; i < times; i++) paper.pen.drawImage(art.canvas, far * Math.cos((i / times) * Math.PI * 2), far * Math.sin((i / times) * Math.PI * 2))
  }
  const spread = paper.pen.getImageData(0, 0, width, height)
  fillPaper(spread.data, width)
  paper.pen.putImageData(spread, 0, 0)
  const joined = single ? { x, y, paper: paper.canvas, edge: join(paper.pen, rim) } : undefined

  whole.pen.shadowColor = SHADOW
  whole.pen.shadowBlur = rim
  whole.pen.shadowOffsetX = rim * 0.15
  whole.pen.shadowOffsetY = rim * 0.35
  whole.pen.drawImage(paper.canvas, 0, 0)
  whole.pen.shadowColor = 'transparent'
  whole.pen.drawImage(art.canvas, 0, 0)
  return { image: whole.canvas, w, h, scale, pad, joined }
}

/**
 * 오린 그림을 자리에 맞춘 image의 자리(왼쪽, 위, 너비, 높이). 발은 자리의 바닥에 닿고, flat이면 종이에 붙인 그림처럼 가운데에 온다.
 * 점 하나만 그렸어도 너무 커지지 않게, 자리의 높이가 200일 때 도화지에 그린 크기를 넘지 않는다
 */
export function fitIn({ image, w, h, scale, pad }: Omit<Cutout, 'image'> & { image: { width: number; height: number } }, [x, y, boxW, boxH]: Box, flat = false): Box {
  const k = Math.min(boxW / w, boxH / h, boxH / 200)
  const px = k / scale
  const top = flat ? y - (h * k) / 2 : y + boxH / 2 - h * k
  return [x - (w * k) / 2 - pad * px, top - pad * px, image.width * px, image.height * px]
}
