import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { Drawing } from './drawing'
import { createSurface, type Surface } from './surface'

/** 캔버스에 무엇을 칠했는지 적어 두는 가짜 붓 (jsdom 에는 2D 캔버스가 없다) */
type FakePen = { strokes: string[]; paths: string[]; clears: number; images: number[][]; globalCompositeOperation: string; lineWidth: number }
const pens = new Map<HTMLCanvasElement, FakePen>()
/** 캔버스를 읽으면 나오는 색 값. 정하지 않으면 읽을 수 없는 캔버스다 */
let read: (w: number, h: number) => ArrayLike<number>
const fakePen = (): FakePen => {
  const pen = {
    strokes: [] as string[],
    /** 칠한 길마다 지나간 자리 (px). 곡선은 Q 로 적는다 */
    paths: [] as string[],
    clears: 0,
    images: [] as number[][],
    globalCompositeOperation: 'source-over',
    lineWidth: 1,
    save() {},
    restore() { pen.globalCompositeOperation = 'source-over' },
    beginPath() { pen.paths.push('') },
    moveTo(x: number, y: number) { pen.paths.push(`${pen.paths.pop() ?? ''}${Math.round(x)},${Math.round(y)}`) },
    lineTo(x: number, y: number) { pen.paths.push(`${pen.paths.pop() ?? ''} ${Math.round(x)},${Math.round(y)}`) },
    quadraticCurveTo() { pen.paths.push(`${pen.paths.pop() ?? ''} Q`) },
    fillRect() {},
    stroke() { pen.strokes.push(`${pen.globalCompositeOperation}:${Math.round(pen.lineWidth)}`) },
    clearRect() { pen.clears++ },
    drawImage(_image: unknown, ...box: number[]) { pen.images.push(box.map(Math.round)) },
    createImageData: (w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4) }),
    putImageData() {},
    getImageData: (_x: number, _y: number, w: number, h: number) => ({ data: read(w, h) }),
    createPattern: () => ({ setTransform() {} }),
  }
  return pen
}

const HOST = { left: 100, top: 50, width: 932, height: 684 }
let host: HTMLElement
let input: HTMLElement
let frames: FrameRequestCallback[]
let surface: Surface | null

/** 다음 화면 그리기 때를 지나게 한다 */
const paint = () => {
  const now = frames
  frames = []
  for (const f of now) f(0)
}
/** 도화지에 대한 비율로 손가락을 댄다 */
const pointer = (type: string, x: number, y: number, more: Record<string, unknown> = {}) => {
  const { button = 0, ...rest } = more
  const event = Object.assign(new MouseEvent(type, { bubbles: true, cancelable: true, clientX: HOST.left + x * HOST.width, clientY: HOST.top + y * HOST.height, button: button as number }), { pointerId: 1, isPrimary: true, ...rest })
  input.dispatchEvent(event)
  return event
}
/** 한 곳에서 눌러 다른 곳에서 뗀다 */
const swipe = (x0: number, y0: number, x1: number, y1: number, more?: Record<string, unknown>) => {
  pointer('pointerdown', x0, y0, more)
  pointer('pointerup', x1, y1, more)
}
const mount = (drawing = new Drawing(), options: Parameters<typeof createSurface>[2] = {}) => {
  surface = createSurface(host, drawing, options)
  surface.bind(input)
  const [base, live] = [pens.get(surface.base)!, pens.get(surface.live)!]
  return { drawing, surface, base, live }
}

beforeEach(() => {
  frames = []
  pens.clear()
  surface = null
  read = () => { throw new Error('읽을 수 없는 캔버스') }
  vi.stubGlobal('requestAnimationFrame', (f: FrameRequestCallback) => frames.push(f))
  vi.stubGlobal('cancelAnimationFrame', () => { frames = [] })
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(function (this: HTMLCanvasElement) {
    if (!pens.has(this)) pens.set(this, fakePen())
    return pens.get(this) as never
  })
  host = document.createElement('div')
  input = document.createElement('div')
  for (const el of [host, input]) el.getBoundingClientRect = () => ({ ...HOST, right: HOST.left + HOST.width, bottom: HOST.top + HOST.height, x: HOST.left, y: HOST.top, toJSON() {} })
  document.body.append(host, input)
})
afterEach(() => {
  surface?.destroy()
  vi.useRealTimers()
  Object.assign(HOST, { width: 932, height: 684 })
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  document.body.replaceChildren()
})

test('캔버스 두 장을 놓인 자리 크기로 붙인다. 기기 배율은 상한까지만 쓴다', () => {
  const { surface } = mount()
  expect([...host.children]).toEqual([surface.base, surface.live])
  expect([surface.base.width, surface.base.height, surface.live.width, surface.live.height]).toEqual([932, 684, 932, 684])
  surface.destroy()

  vi.stubGlobal('devicePixelRatio', 3)
  const sharp = mount().surface
  expect([sharp.base.width, sharp.base.height]).toEqual([1864, 1368])
  sharp.destroy()
  const capped = mount(undefined, { maxRatio: 1.5 }).surface
  expect([capped.base.width, capped.base.height]).toEqual([1398, 1026])
})

test('누르고 움직이고 떼면 선 하나가 된다. 긋는 동안은 위 캔버스에, 떼면 아래 캔버스에 칠한다', () => {
  const { drawing, base, live } = mount()
  const down = pointer('pointerdown', 0.1, 0.2)
  expect(down.defaultPrevented).toBe(true)
  pointer('pointermove', 0.3, 0.4)
  pointer('pointermove', 0.5, 0.4)
  // 점이 여럿 와도 한 프레임에 한 번만 그린다
  expect(frames).toHaveLength(1)
  paint()
  expect(live.strokes.length).toBeGreaterThan(0)
  expect(base.strokes).toEqual([])
  expect(drawing.commands).toEqual([])

  pointer('pointerup', 0.6, 0.5)
  expect(drawing.live).toBeNull()
  expect(drawing.commands).toHaveLength(1)
  const [line] = drawing.commands as { points: number[] }[]
  expect(line.points.map((v) => +v.toFixed(3))).toEqual([0.1, 0.2, 0.3, 0.4, 0.5, 0.4, 0.6, 0.5])
  expect(base.strokes.length).toBeGreaterThan(0)
  expect(frames).toEqual([])
})

test('한 프레임에 묶여 온 점을 모두 쓴다', () => {
  const { drawing } = mount()
  pointer('pointerdown', 0.1, 0.1)
  const at = (x: number, y: number) => ({ clientX: HOST.left + x * HOST.width, clientY: HOST.top + y * HOST.height })
  pointer('pointermove', 0.4, 0.1, { getCoalescedEvents: () => [at(0.2, 0.1), at(0.3, 0.1), at(0.4, 0.1)] })
  expect(drawing.live!.points.map((v) => +v.toFixed(3))).toEqual([0.1, 0.1, 0.2, 0.1, 0.3, 0.1, 0.4, 0.1])
})

test('긋는 손가락만 따른다. 오른쪽 단추와, 긋는 동안 닿은 둘째 손가락은 선을 시작하지 않는다', () => {
  const { drawing } = mount()
  pointer('pointerdown', 0.1, 0.1, { button: 2 })
  expect(drawing.live).toBeNull()
  pointer('pointerdown', 0.2, 0.2)
  pointer('pointerdown', 0.1, 0.1, { isPrimary: false, pointerId: 7 })
  pointer('pointermove', 0.9, 0.9, { pointerId: 7 })
  pointer('pointerup', 0.9, 0.9, { pointerId: 7 })
  expect(drawing.live!.points).toHaveLength(2)
  pointer('pointerup', 0.3, 0.2)
  expect(drawing.commands).toHaveLength(1)
})

test('다른 손가락이 도화지 밖에 먼저 닿아 있어도 그려진다', () => {
  const { drawing } = mount()
  const finger = { isPrimary: false, pointerId: 7 }
  pointer('pointerdown', 0.1, 0.1, finger)
  pointer('pointermove', 0.4, 0.1, finger)
  pointer('pointerup', 0.6, 0.1, finger)
  expect(drawing.commands).toHaveLength(1)
})

test('손을 뗀 것을 듣지 못해도 다음에 누르면 앞 선을 끝내고 새 선을 긋는다', () => {
  const { drawing } = mount()
  pointer('pointerdown', 0.1, 0.1)
  pointer('pointermove', 0.2, 0.1)
  pointer('pointerdown', 0.5, 0.5)
  expect(drawing.commands).toHaveLength(1)
  expect(drawing.live!.points).toEqual([expect.closeTo(0.5), expect.closeTo(0.5)])
})

test('긋는 중에 앱이 가려지면(다른 탭, 다른 앱) 그은 데까지 남기고 끝낸다. 손을 뗀 것을 듣지 못해도 잠기지 않는다', () => {
  const { drawing } = mount()
  input.hasPointerCapture = () => true
  const hidden = vi.spyOn(document, 'hidden', 'get').mockReturnValue(true)
  pointer('pointerdown', 0.1, 0.1)
  pointer('pointermove', 0.3, 0.1)
  document.dispatchEvent(new Event('visibilitychange'))
  hidden.mockReturnValue(false)
  expect([drawing.live, drawing.commands.length]).toEqual([null, 1])
  swipe(0.5, 0.5, 0.7, 0.5, { pointerId: 2, isPrimary: false })
  expect([drawing.commands.length, drawing.undo()]).toEqual([2, true])
})

test('pointercancel 이면 긋던 선을 없던 일로 하고 아래 캔버스를 다시 그린다', () => {
  const { drawing, base } = mount()
  pointer('pointerdown', 0.1, 0.1)
  pointer('pointermove', 0.2, 0.3)
  const clears = base.clears
  pointer('pointercancel', 0.2, 0.3)
  expect(drawing.live).toBeNull()
  expect(drawing.commands).toEqual([])
  expect(base.clears).toBe(clears + 1)
})

test('지우개는 긋는 동안 아래 캔버스를 바로 지우고, 지난번에 지운 데부터 이어 지운다', () => {
  const { drawing, base, live } = mount()
  swipe(0.1, 0.1, 0.8, 0.8)
  drawing.pickTool('eraser')
  const before = base.strokes.length
  pointer('pointerdown', 0.2, 0.2)
  pointer('pointermove', 0.4, 0.4)
  paint()
  expect(base.strokes.slice(before)).toEqual(['destination-out:30'])
  expect(live.strokes.every((s) => s.startsWith('source-over'))).toBe(true)
  pointer('pointermove', 0.6, 0.6)
  paint()
  pointer('pointerup', 0.7, 0.7)
  expect(base.strokes.slice(before).every((s) => s === 'destination-out:30')).toBe(true)
  expect(drawing.commands.map((c) => c.type)).toEqual(['stroke', 'erase'])
})

test('지우개가 지나간 꺾인 끝은 목록을 다시 그려도 지워진 채다 (점을 곧게 잇는다)', () => {
  const { drawing, surface, base } = mount()
  swipe(0.1, 0.5, 0.9, 0.5)
  drawing.pickTool('eraser')
  // 오른쪽 끝(0.8)에서 되돌아온다. 프레임마다 나눠 지운다
  base.paths.length = 0
  pointer('pointerdown', 0.2, 0.5)
  for (const x of [0.5, 0.8, 0.5]) {
    pointer('pointermove', x, 0.5)
    paint()
  }
  pointer('pointerup', 0.2, 0.5)
  const spots = (paths: string[]) => [...new Set(paths.flatMap((p) => p.split(' ')))].sort()
  const rubbed = spots(base.paths)
  expect(rubbed).toContain('746,342')
  expect(rubbed).not.toContain('Q')
  base.paths.length = 0
  surface.redraw()
  // 맨 끝의 길이 지우개질이다
  expect(spots([base.paths.at(-1)!])).toEqual(rubbed)
})

test('긋는 중에 그림이 깔려도 긋던 선이 이어지고, 떼면 끝나서 다음 선을 그을 수 있다', () => {
  const drawing = new Drawing()
  mount(drawing, { image: () => null })
  pointer('pointerdown', 0.1, 0.1)
  drawing.lay({ key: '용', x: 0, y: 0, w: 1, h: 1 })
  pointer('pointermove', 0.4, 0.1)
  pointer('pointerup', 0.6, 0.1)
  expect(drawing.live).toBeNull()
  expect(drawing.commands.map((c) => c.type)).toEqual(['image', 'stroke'])
  swipe(0.1, 0.5, 0.6, 0.5)
  expect(drawing.commands).toHaveLength(3)
})

test('펜으로 긋는 중에 닿은 손바닥은 받지 않고, 손바닥이 먼저 닿아 있을 때 온 펜은 받는다', () => {
  const { drawing } = mount()
  const caught = new Set<number>()
  input.setPointerCapture = (id) => { caught.add(id) }
  input.hasPointerCapture = (id) => caught.has(id)
  const pen = { pointerId: 1, pointerType: 'pen' }
  const palm = { pointerId: 2, pointerType: 'touch' }
  pointer('pointerdown', 0.1, 0.1, pen)
  pointer('pointerdown', 0.7, 0.8, palm)
  pointer('pointermove', 0.5, 0.1, pen)
  pointer('pointerup', 0.7, 0.8, palm)
  pointer('pointerup', 0.6, 0.1, pen)
  expect(drawing.commands).toHaveLength(1)
  caught.clear()
  pointer('pointerdown', 0.7, 0.8, palm)
  pointer('pointerdown', 0.1, 0.5, pen)
  pointer('pointermove', 0.5, 0.5, pen)
  expect(drawing.live!.points.slice(-2)).toEqual([expect.closeTo(0.5), expect.closeTo(0.5)])
})

test('되돌리기와 새 종이는 명령 목록을 처음부터 다시 그린다', () => {
  const { drawing, base } = mount()
  for (const y of [0.2, 0.4, 0.6]) swipe(0.1, y, 0.9, y)
  const one = base.strokes.length / 3
  base.strokes.length = 0
  const clears = base.clears
  drawing.undo()
  expect(base.clears).toBe(clears + 1)
  expect(base.strokes).toHaveLength(one * 2)
  base.strokes.length = 0
  drawing.clear()
  expect(base.strokes).toEqual([])
  drawing.undo()
  expect(base.strokes).toHaveLength(one * 2)
})

test('깔아 둔 그림은 도화지에 대한 비율대로 칠하고, 늦게 불러지면 다시 그릴 때 칠한다', () => {
  const drawing = new Drawing()
  drawing.lay({ key: 'dragon', x: 0.25, y: 0.5, w: 0.5, h: 0.25 })
  let ready: object | null = null
  const { surface, base } = mount(drawing, { image: (key) => (key === 'dragon' ? (ready as CanvasImageSource | null) : null) })
  expect(base.images).toEqual([])
  ready = {}
  surface.resize()
  expect(base.images).toEqual([[233, 342, 466, 171]])
})

test('창 크기가 바뀌면 캔버스를 맞추고 같은 그림을 다시 그린다', () => {
  vi.useFakeTimers()
  const { surface, base } = mount()
  swipe(0.1, 0.1, 0.9, 0.9)
  const strokes = base.strokes.length
  Object.assign(HOST, { width: 466, height: 342 })
  window.dispatchEvent(new Event('resize'))
  vi.advanceTimersByTime(200)
  expect([surface.base.width, surface.base.height]).toEqual([466, 342])
  expect(base.strokes).toHaveLength(strokes * 2)
  // 굵기도 도화지 폭에 대한 비율이라 함께 준다
  expect(base.strokes.at(-1)).toBe('source-over:8')
})

test('그래픽이 꺼졌다 켜져 캔버스가 비면, 크레파스 결을 새로 만들어 목록을 다시 그린다', () => {
  const { surface, base } = mount()
  swipe(0.1, 0.1, 0.6, 0.1)
  // 크레파스 결은 도화지에 붙지 않은 작은 캔버스다. 그것도 함께 비었으니 다시 쓰면 안 된다
  const grains = () => [...pens.keys()].filter((c) => c !== surface.base && c !== surface.live).length
  for (const canvas of [surface.base, surface.live]) {
    const before = grains()
    base.strokes.length = 0
    canvas.dispatchEvent(new Event('contextrestored'))
    expect(base.strokes).toHaveLength(2)
    expect(grains()).toBe(before + 2)
  }
})

test('도화지를 누른 것은 바깥(무대)이 듣지 못한다', () => {
  mount()
  const heard = vi.fn()
  document.body.addEventListener('pointerdown', heard)
  document.body.addEventListener('click', heard)
  swipe(0.1, 0.1, 0.1, 0.1)
  pointer('click', 0.1, 0.1)
  expect(heard).not.toHaveBeenCalled()
  document.body.removeEventListener('pointerdown', heard)
  document.body.removeEventListener('click', heard)
})

test('누르기를 받는 곳을 떼거나 판을 치우면 긋던 선을 끝내고 더는 받지 않는다', () => {
  const { drawing, surface } = mount()
  pointer('pointerdown', 0.1, 0.1)
  pointer('pointermove', 0.3, 0.3)
  surface.bind(null)
  expect(drawing.commands).toHaveLength(1)
  pointer('pointerdown', 0.5, 0.5)
  expect(drawing.live).toBeNull()

  surface.bind(input)
  pointer('pointerdown', 0.5, 0.5)
  surface.destroy()
  expect(drawing.commands).toHaveLength(2)
  expect(host.children).toHaveLength(0)
  pointer('pointerdown', 0.6, 0.6)
  expect(drawing.live).toBeNull()
  // 치운 뒤에는 그림이 바뀌어도 따라 그리지 않는다
  drawing.undo()
  expect(frames).toEqual([])
})

test('지우는 도중에 크기가 바뀌면 이번에 지운 길도 처음부터 다시 지운다', () => {
  const { drawing, surface, base } = mount()
  swipe(0.1, 0.1, 0.8, 0.8)
  drawing.pickTool('eraser')
  pointer('pointerdown', 0.2, 0.2)
  for (const at of [0.3, 0.4, 0.5, 0.6]) {
    pointer('pointermove', at, at)
    paint()
  }
  const moves = vi.spyOn(base as unknown as { moveTo(x: number, y: number): void }, 'moveTo')
  Object.assign(HOST, { width: 466, height: 342 })
  surface.resize()
  // 그은 선 하나와 지우던 길 하나. 지우던 길은 누른 자리(0.2)부터다
  expect(moves).toHaveBeenLastCalledWith(expect.closeTo(0.2 * 466), expect.closeTo(0.2 * 342))
})

test('손을 뗐을 때 아무것도 남지 않았으면 다 지운 것으로, 남아 있으면 지운 자국으로만 적는다', () => {
  const { drawing } = mount()
  /** 줄여서 읽은 캔버스의 한 점의 진하기 */
  let left = 255
  read = vi.fn(() => [0, 0, 0, left])
  swipe(0.1, 0.1, 0.8, 0.8)
  // 선을 그을 때는 읽지 않는다 (느려지지 않게)
  expect(read).not.toHaveBeenCalled()
  drawing.pickTool('eraser')
  swipe(0.2, 0.2, 0.4, 0.4)
  expect(drawing.inked).toBe(true)
  left = 0
  swipe(0.2, 0.2, 0.8, 0.8)
  expect([drawing.inked, drawing.wiped]).toEqual([false, true])
})

/** 줄여서 읽은 캔버스에 짙은 점이 dots() 개 남은 것처럼 읽히게 한다 */
const leave = (dots: () => number) => {
  read = (w, h) => Uint8ClampedArray.from({ length: w * h * 4 }, (_, at) => (at < dots() * 4 && at % 4 === 3 ? 255 : 0))
}
/** 선 하나를 긋고 지우개로 문지른다 */
const drawAndErase = (drawing: Drawing) => {
  swipe(0.1, 0.1, 0.8, 0.8)
  drawing.pickTool('eraser')
  swipe(0.1, 0.1, 0.7, 0.7)
}

test('빈 종이로 보면 남은 부스러기도 캔버스에서 지우고, 되돌리면 그림이 돌아온다', () => {
  let dots = 11
  leave(() => dots)
  const { drawing, base } = mount()
  const stroke = () => base.strokes.filter((s) => s.startsWith('source-over')).length
  const clears = base.clears
  drawAndErase(drawing)
  // 그림이 남았으면 캔버스를 비우지 않는다
  expect(base.clears).toBe(clears)
  const one = stroke()

  dots = 7
  swipe(0.7, 0.7, 0.78, 0.78)
  expect(base.clears).toBe(clears + 1)
  expect(drawing.visible()).toEqual([])

  drawing.undo()
  expect(drawing.commands.map((c) => c.type)).toEqual(['stroke', 'erase'])
  expect([drawing.inked, drawing.wiped]).toEqual([true, false])
  expect(stroke()).toBe(one * 2)
})

test('조금만 남았어도 지우개가 닿지 않은 점은 지우지 않는다', () => {
  leave(() => 4)
  const { drawing } = mount()
  swipe(0.9, 0.1, 0.9, 0.1)
  drawAndErase(drawing)
  expect(drawing.visible()).toHaveLength(3)
})

test('형광펜으로 콕 찍을 때 손이 조금 떨려도 점으로 찍고, 길게 그으면 선으로 긋는다', () => {
  const drawing = new Drawing({ tools: { tool: 'marker', pen: 'marker' } })
  const { base } = mount(drawing)
  const dots = vi.fn()
  Object.assign(base, { fillRect: dots })
  pointer('pointerdown', 0.5, 0.5)
  pointer('pointermove', 0.503, 0.5)
  pointer('pointerup', 0.503, 0.503)
  expect(dots).toHaveBeenCalledOnce()
  expect(base.strokes).toHaveLength(0)
  swipe(0.5, 0.5, 0.7, 0.5)
  expect(dots).toHaveBeenCalledOnce()
  expect(base.strokes).toHaveLength(1)
})

test('tapRest 동안의 톡은 그림이 되지 않지만, 손가락이 움직이면 누른 자리부터 선이 그어진다', () => {
  vi.useFakeTimers()
  const drawing = new Drawing()
  surface = createSurface(host, drawing, { tapRest: 1000 })
  surface.bind(input)
  const told = vi.fn()
  drawing.subscribe(told)
  pointer('pointerdown', 0.5, 0.5)
  pointer('pointermove', 0.505, 0.5)
  pointer('pointerup', 0.505, 0.5)
  // 화면이 "그린 뒤"로 바뀌었다 돌아오지 않게, 긋기 시작했다고도 알리지 않는다
  expect(told).not.toHaveBeenCalled()

  pointer('pointerdown', 0.2, 0.2)
  pointer('pointermove', 0.3, 0.2)
  pointer('pointerup', 0.4, 0.2)
  expect(drawing.commands).toHaveLength(1)
  expect((drawing.commands[0] as { points: number[] }).points.map((v) => +v.toFixed(3))).toEqual([0.2, 0.2, 0.3, 0.2, 0.4, 0.2])

  vi.advanceTimersByTime(1000)
  swipe(0.5, 0.5, 0.5, 0.5)
  expect(drawing.commands).toHaveLength(2)

  // 받는 곳이 바뀌어도 이어서 그리는 중이면 다시 쉬지 않고, 그만 받다가 다시 받으면 쉰다
  const other = document.createElement('div')
  surface.bind(other)
  surface.bind(input)
  swipe(0.6, 0.6, 0.6, 0.6)
  expect(drawing.commands).toHaveLength(3)
  surface.bind(null)
  surface.bind(input)
  swipe(0.7, 0.7, 0.7, 0.7)
  expect(drawing.commands).toHaveLength(3)
})

test('tapRest 동안 펜을 대고 있을 때 닿은 손바닥은 펜의 자리를 빼앗지 않는다', () => {
  vi.useFakeTimers()
  const { drawing } = mount(new Drawing(), { tapRest: 1000 })
  const caught = new Set<number>()
  Object.assign(input, { setPointerCapture: (id: number) => caught.add(id), hasPointerCapture: (id: number) => caught.has(id) })
  const pen = { pointerId: 1, pointerType: 'pen' }
  const palm = { pointerId: 2, pointerType: 'touch' }
  pointer('pointerdown', 0.2, 0.5, pen)
  // 쉬는 동안에 닿아도, 쉬는 때가 지나고 닿아도 마찬가지다
  pointer('pointerdown', 0.6, 0.8, palm)
  vi.advanceTimersByTime(1000)
  pointer('pointerdown', 0.7, 0.8, { ...palm, pointerId: 3 })
  pointer('pointermove', 0.4, 0.5, pen)
  pointer('pointerup', 0.4, 0.5, pen)
  pointer('pointerup', 0.6, 0.8, palm)
  expect(drawing.commands.map((line) => (line as { points: number[] }).points.map((v) => +v.toFixed(3)))).toEqual([[0.2, 0.5, 0.4, 0.5]])
})
