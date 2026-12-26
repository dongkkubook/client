// 명령을 2D 캔버스에 칠한다. 같은 명령은 언제 칠해도 같은 그림이 된다 (긋는 중, 손을 뗐을 때, 되돌린 뒤 다시 그릴 때).
// 지우개만 조금 다르다: 긋는 동안 나누어 지워서, 이은 자리의 반투명한 테두리(1px 안쪽)가 한 번에 다시 그릴 때보다 옅다. 눈에는 띄지 않는다.
// 선 하나는 길(path) 하나로 한 번에 칠한다. 그래야 선 안에서 겹친 곳이 진해지지 않고, 길어져도 가볍다.
import { LOOK, PAPER } from './brushes'
import { visibleOf } from './drawing'
import type { Command, ImageCommand, Line } from './types'

type Pen2D = CanvasRenderingContext2D
/** 깔아 둔 그림의 그림 요소를 내주는 곳. 아직 없으면 null */
export type ImageSource = (key: string) => CanvasImageSource | null | undefined

/** 크레파스 결을 만든 기준 폭(px). 캔버스가 이보다 작거나 크면 결도 함께 줄고 는다 */
const GRAIN_REF = 1864
const TILE = 128

/** 씨앗이 같으면 늘 같은 수가 나오는 난수 */
function random(seed: number) {
  let s = seed >>> 0
  return () => {
    s = (s + 0x6d2b79f5) >>> 0
    let t = s
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** 이어 붙여도 티가 나지 않는 얼룩 (0~1). cell 은 얼룩 하나의 크기(px) */
function blotches(cell: number, seed: number) {
  const n = Math.round(TILE / cell)
  const rand = random(seed)
  const grid = Array.from({ length: n * n }, rand)
  const at = (x: number, y: number) => grid[(((y % n) + n) % n) * n + (((x % n) + n) % n)]
  const smooth = (t: number) => t * t * (3 - 2 * t)
  return (px: number, py: number) => {
    const x = (px / TILE) * n
    const y = (py / TILE) * n
    const x0 = Math.floor(x)
    const y0 = Math.floor(y)
    const u = smooth(x - x0)
    const v = smooth(y - y0)
    return (at(x0, y0) * (1 - u) + at(x0 + 1, y0) * u) * (1 - v) + (at(x0, y0 + 1) * (1 - u) + at(x0 + 1, y0 + 1) * u) * v
  }
}

const rgb = (hex: string) => [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16))
const step = (lo: number, hi: number, v: number) => Math.min(1, Math.max(0, (v - lo) / (hi - lo)))

/**
 * 크레파스 결: 그 색으로 칠한 작은 조각. 종이의 오돌토돌한 곳에만 묻어서 군데군데 종이가 비친다.
 * dense 는 선의 안쪽(거의 다 묻는다), 아니면 가장자리(성기게 묻는다)
 */
function grain(color: string, dense: boolean): HTMLCanvasElement | null {
  const tile = document.createElement('canvas')
  tile.width = tile.height = TILE
  const pen = tile.getContext('2d')
  if (!pen) return null
  const [r, g, b] = rgb(color)
  const fine = blotches(2.3, dense ? 11 : 23)
  const coarse = blotches(9, dense ? 5 : 17)
  const speck = random(dense ? 3 : 7)
  const data = pen.createImageData(TILE, TILE)
  for (let y = 0; y < TILE; y++) {
    for (let x = 0; x < TILE; x++) {
      // 잔 얼룩에 큰 얼룩을 조금 섞고, 점마다 조금씩 흔든다
      const v = fine(x, y) * 0.7 + coarse(x, y) * 0.3 + (speck() - 0.5) * 0.16
      const a = dense ? step(0.24, 0.42, v) * (0.82 + 0.18 * coarse(y, x)) : step(0.5, 0.66, v) * 0.9
      const at = (y * TILE + x) * 4
      data.data[at] = r
      data.data[at + 1] = g
      data.data[at + 2] = b
      data.data[at + 3] = Math.round(a * 255)
    }
  }
  pen.putImageData(data, 0, 0)
  return tile
}

const tiles = new Map<string, HTMLCanvasElement | null>()
/** 만들어 둔 결을 버린다. 기기의 그래픽이 꺼졌다 켜지면 결도 비어서, 그대로 쓰면 크레파스가 칠해지지 않는다 */
export const forgetGrain = () => tiles.clear()
/** 그 색의 결로 칠하는 붓질. 캔버스를 못 쓰는 곳에서는 그냥 색으로 칠한다 */
function grainStyle(pen: Pen2D, color: string, dense: boolean, width: number): CanvasPattern | string {
  const key = `${color}${dense ? '+' : '-'}`
  if (!tiles.has(key)) tiles.set(key, grain(color, dense))
  const tile = tiles.get(key)
  const pattern = tile ? pen.createPattern(tile, 'repeat') : null
  if (!pattern) return color
  const k = width / GRAIN_REF
  if (typeof DOMMatrix === 'function') pattern.setTransform?.(new DOMMatrix([k, 0, 0, k, 0, 0]))
  return pattern
}

/** 점들을 부드럽게 잇는 길. 점 사이의 가운데를 지나는 곡선이라 손이 떨려도 모나지 않다 */
function trace(pen: Pen2D, points: number[], W: number, H: number) {
  const n = points.length / 2
  const x = (i: number) => points[i * 2] * W
  const y = (i: number) => points[i * 2 + 1] * H
  pen.beginPath()
  if (n === 1) {
    // 콕 찍은 점: 아주 짧은 선으로 그려서 둥근 끝이 점이 되게 한다
    pen.moveTo(x(0), y(0))
    pen.lineTo(x(0) + 0.01, y(0))
    return
  }
  pen.moveTo(x(0), y(0))
  for (let i = 1; i < n - 1; i++) pen.quadraticCurveTo(x(i), y(i), (x(i) + x(i + 1)) / 2, (y(i) + y(i + 1)) / 2)
  pen.lineTo(x(n - 1), y(n - 1))
}

/**
 * 지우개의 길: from 번째 점부터 점들을 곧게 잇는다. trace 처럼 곡선으로 이으면 꺾인 곳을 줄여 지나가서,
 * 손가락이 닿아 지워진 끝이 목록을 다시 그릴 때(되돌리기, 창 크기) 되살아난다
 */
function rub(pen: Pen2D, points: number[], W: number, H: number, from: number) {
  const at = from * 2
  pen.beginPath()
  pen.moveTo(points[at] * W, points[at + 1] * H)
  // 점이 하나여도 둥근 끝이 찍히게 아주 짧은 선부터 긋는다
  pen.lineTo(points[at] * W + 0.01, points[at + 1] * H)
  for (let i = at + 2; i < points.length; i += 2) pen.lineTo(points[i] * W, points[i + 1] * H)
}

/** 형광펜으로 콕 찍은 점의 폭 (굵기에 대한 비율) */
const DOT = 0.6
/**
 * 형광펜으로 콕 찍은 것이면 그 가운데(px), 선이면 null. 끝이 납작한 형광펜은 짧게 그으면 머리카락처럼 가늘어져서 점으로 따로 찍는다.
 * 찍는 동안 손이 조금 떨려도(점의 폭보다 적게 움직여도) 점으로 본다
 */
function dotOf(points: number[], W: number, H: number, width: number): [x: number, y: number] | null {
  const xs = points.filter((_, i) => i % 2 === 0)
  const ys = points.filter((_, i) => i % 2 === 1)
  const [x0, x1, y0, y1] = [Math.min(...xs) * W, Math.max(...xs) * W, Math.min(...ys) * H, Math.max(...ys) * H]
  return Math.max(x1 - x0, y1 - y0) < width * DOT ? [(x0 + x1) / 2, (y0 + y1) / 2] : null
}

/**
 * 선 하나를 칠한다. W·H 는 캔버스 크기(px). from 은 지우개가 지난번에 지운 데(점 번호)부터 이어 지울 때 쓴다.
 * 지우개는 그 자리를 투명하게 만든다 (destination-out)
 */
export function paintLine(pen: Pen2D, line: Line, W: number, H: number, from = 0) {
  const width = Math.max(1, line.width * W)
  pen.save()
  pen.lineJoin = 'round'
  pen.lineCap = 'round'
  if (line.type === 'erase') {
    pen.globalCompositeOperation = 'destination-out'
    pen.strokeStyle = '#000'
    pen.lineWidth = width
    rub(pen, line.points, W, H, from)
    pen.stroke()
  } else if (line.pen === 'crayon') {
    const { alpha, edge, edgeAlpha } = LOOK.crayon
    trace(pen, line.points, W, H)
    // 바깥 띠: 결이 성기게 묻어 가장자리가 거칠다
    pen.globalAlpha = edgeAlpha
    pen.strokeStyle = grainStyle(pen, line.color, false, W)
    pen.lineWidth = width * edge + W / PAPER.w
    pen.stroke()
    // 안쪽: 거의 다 묻지만 종이 결이 비친다
    pen.globalAlpha = alpha
    pen.strokeStyle = grainStyle(pen, line.color, true, W)
    pen.lineWidth = width
    pen.stroke()
  } else if (line.pen === 'brush') {
    const { alpha, bleed } = LOOK.brush
    // 물감이 가장자리로 살짝 번진다 (같은 색의 부드러운 그늘)
    pen.globalAlpha = alpha
    pen.shadowColor = line.color
    pen.shadowBlur = Math.max(1, width * bleed)
    pen.strokeStyle = line.color
    pen.lineWidth = width
    trace(pen, line.points, W, H)
    pen.stroke()
  } else {
    // 형광펜: 끝이 납작하고 비쳐 보인다
    pen.globalAlpha = LOOK.marker.alpha
    pen.strokeStyle = line.color
    pen.lineWidth = width
    const dot = dotOf(line.points, W, H, width)
    if (dot) {
      pen.fillStyle = line.color
      pen.fillRect(dot[0] - (width * DOT) / 2, dot[1] - width / 2, width * DOT, width)
    } else {
      pen.lineCap = 'butt'
      trace(pen, line.points, W, H)
      pen.stroke()
    }
  }
  pen.restore()
}

/** 그림이 다 불러졌는지 */
const loaded = (image: CanvasImageSource) => !(image instanceof HTMLImageElement) || (image.complete && image.naturalWidth > 0)

function paintImage(pen: Pen2D, command: ImageCommand, W: number, H: number, source?: ImageSource): boolean {
  const image = source?.(command.key)
  if (!image || !loaded(image)) return false
  pen.drawImage(image, command.x * W, command.y * H, command.w * W, command.h * H)
  return true
}

/** 남은 것이 있는지 볼 때 이만큼 줄여서 본다 (다 읽으면 느리다). SPECK 은 눈에 보이는 가장 옅은 자국 (0~255) */
const SHRINK = 4
const SPECK = 16
/**
 * 남은 자국(짙기를 곱한 넓이)이 도화지의 이만큼보다 적으면 빈 종이로 본다. 폭 932 도화지에서 11x11px 부스러기 하나쯤이다.
 * 보통 굵기로 콕 찍은 점 하나(크레파스·붓 0.026~0.029%, 형광펜 0.035%)는 그림으로 남아야 해서 그보다 작게 잡았다
 */
const CRUMBS = 0.0002
/**
 * R·G·B 가 모두 이보다 밝은 자국은 종이로 본다 (0~255). 깔아 둔 예시 그림은 바탕(240쯤)까지 한 장이라, 용만 지우면 눈에는 빈 종이다.
 * 크레파스 색은 가장 밝은 살구도 가장 어두운 값이 160 이라 걸리지 않는다
 */
const PALE = 232
/** 캔버스에 남은 자국의 양: 짙기를 곱한 넓이를 도화지 넓이로 나눈 값(0~1). 종이처럼 하얀 자국은 세지 않는다. 읽을 수 없으면 null */
export function inkOf(canvas: HTMLCanvasElement): number | null {
  // 읽을 때마다 새 캔버스를 쓴다. 그리는 캔버스를 직접 읽으면 브라우저가 그 캔버스를 느린 방식으로 바꾼다
  const small = document.createElement('canvas')
  small.width = Math.max(1, Math.round(canvas.width / SHRINK))
  small.height = Math.max(1, Math.round(canvas.height / SHRINK))
  const pen = small.getContext('2d')
  if (!pen) return null
  pen.imageSmoothingQuality = 'high'
  pen.drawImage(canvas, 0, 0, small.width, small.height)
  try {
    const { data } = pen.getImageData(0, 0, small.width, small.height)
    let left = 0
    for (let at = 0; at < data.length; at += 4) {
      const alpha = data[at + 3]
      if (alpha > SPECK && Math.min(data[at], data[at + 1], data[at + 2]) <= PALE) left += alpha
    }
    return left / 255 / (data.length / 4)
  } catch {
    // 다른 곳에서 온 그림이 깔려 있으면 읽지 못한다
    return null
  }
}

/** 지우개의 한가운데가 지나간 길에서 점 (x, y) 까지가 지우개 폭의 반 안인지. 폭에 대한 비율로 재고, 세로는 ratio(높이/폭)를 곱해 맞춘다 */
function rubbed({ points, width }: Line, x: number, y: number, ratio: number): boolean {
  for (let at = 0; at < points.length; at += 2) {
    const from = Math.max(0, at - 2)
    const [ax, ay] = [points[from], points[from + 1] * ratio]
    const [dx, dy] = [points[at] - ax, points[at + 1] * ratio - ay]
    const along = Math.min(1, Math.max(0, ((x - ax) * dx + (y * ratio - ay) * dy) / (dx * dx + dy * dy || 1)))
    if (Math.hypot(ax + dx * along - x, ay + dy * along - y * ratio) <= width / 2) return true
  }
  return false
}

/** 그은 뒤에 지우개가 한 번도 지나가지 않은 선이 있는지. 가는 점 하나는 부스러기보다 작아서 자국의 양으로는 가릴 수 없다 */
const untouched = (commands: Command[], ratio: number): boolean =>
  commands.some((line, at) => {
    if (line.type !== 'stroke') return false
    const rubs = commands.slice(at + 1).filter((c) => c.type === 'erase')
    return !line.points.some((x, i) => i % 2 === 0 && rubs.some((rub) => rubbed(rub, x, line.points[i + 1], ratio)))
  })

/**
 * 캔버스가 눈에 빈 종이로 보이는지: 지우개로 다 지웠는지 볼 때 쓴다. 읽을 수 없으면 비지 않은 것으로 본다.
 * commands 는 명령 목록(지금 긋는 지우개까지)이고, 새 종이로 치운 선은 세지 않는다. 조금만 남았어도 지우개가 닿지 않은 선이 있으면 빈 종이가 아니다
 */
export const isBare = (canvas: HTMLCanvasElement, commands: Command[]): boolean =>
  (inkOf(canvas) ?? 1) < CRUMBS && !untouched(visibleOf(commands), canvas.height / canvas.width)

/**
 * 명령 목록을 처음부터 다시 그린다 (되돌리기, 새 종이, 화면 크기가 바뀌었을 때).
 * 아직 불러지지 않아 칠하지 못한 그림이 있으면 false 를 돌려준다 (불러진 뒤에 다시 그리면 된다)
 */
export function replay(pen: Pen2D, commands: Command[], W: number, H: number, source?: ImageSource): boolean {
  pen.clearRect(0, 0, W, H)
  let whole = true
  for (const command of visibleOf(commands)) {
    if (command.type === 'image') whole = paintImage(pen, command, W, H, source) && whole
    else if (command.type !== 'clear') paintLine(pen, command, W, H)
  }
  return whole
}
