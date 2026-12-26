// 그림을 화면에 붙인다: 캔버스 두 장(다 그은 선 / 지금 긋는 선)을 만들고, 손가락·마우스·펜을 받아 Drawing 에 전한다.
// 긋는 동안에는 Drawing 과 캔버스만 바뀐다 (React 상태나 스토어를 건드리지 않는다).
import { PAPER } from './brushes'
import type { Change, Drawing } from './drawing'
import { forgetGrain, isBare, paintLine, replay, type ImageSource } from './paint'
import type { Point } from './types'

export type SurfaceOptions = {
  /** 깔아 둔 그림(image 명령)의 그림 요소 */
  image?: ImageSource
  /** 캔버스 픽셀 배율의 상한. 기기 배율이 높아도 이보다 촘촘하게 그리지 않는다 */
  maxRatio?: number
  /**
   * 누르기를 받기 시작한 뒤 이만큼(ms)은 콕 찍은 것을 그림으로 치지 않는다 (기본 0). 앞 화면의 버튼을 두 번 누를 때 둘째 톡이 점이 되지 않게 한다.
   * 그동안에도 선은 그어진다: 누른 자리를 쥐고 있다가 손가락이 움직이면 그 자리부터 긋는다
   */
  tapRest?: number
}

export type Surface = {
  /** 다 그은 선을 모아 둔 캔버스 */
  base: HTMLCanvasElement
  /** 지금 긋는 선의 캔버스 */
  live: HTMLCanvasElement
  /** 누르기를 받을 요소를 정한다. null 이면 받지 않는다 (보여 주기만 한다) */
  bind(input: HTMLElement | null): void
  /** 놓인 자리의 크기가 바뀌었으면 캔버스를 맞추고 다시 그린다 */
  resize(): void
  /** 명령 목록을 처음부터 다시 그린다 */
  redraw(): void
  destroy(): void
}

const MAX_RATIO = 2
const RESIZE_WAIT = 120
/** tapRest 동안 이만큼(도화지 폭에 대한 비율, 폭 932 에서 12px) 움직이면 톡이 아니라 선이다 */
const TAP_SLIP = 12 / PAPER.w

export function createSurface(host: HTMLElement, drawing: Drawing, options: SurfaceOptions = {}): Surface {
  const make = () => {
    const canvas = document.createElement('canvas')
    canvas.style.cssText = 'position:absolute;left:0;top:0;width:100%;height:100%;pointer-events:none'
    host.append(canvas)
    return canvas
  }
  const base = make()
  const live = make()
  const basePen = base.getContext('2d')
  const livePen = live.getContext('2d')
  let W = 0
  let H = 0
  let input: HTMLElement | null = null
  /** 긋고 있는 손가락 */
  let active: number | null = null
  /** 이때까지는 톡을 그림으로 치지 않는다 (tapRest) */
  let restUntil = 0
  /** 그동안 누른 손가락과 누른 자리. 움직이면 여기부터 긋는다 */
  let held: { id: number; p: Point } | null = null
  let frame = 0
  /** 지우개가 여기(점 번호)까지 지웠다 */
  let erased = 0
  /** 아직 불러지지 않아 못 칠한 그림이 있다 */
  let waiting = false
  let dead = false

  /** 놓인 자리에 맞는 캔버스 크기. 무대가 줄어 있으면(CSS transform) 그만큼 적게, 기기 배율은 상한까지만 */
  const measure = () => {
    const rect = host.getBoundingClientRect()
    const w = host.offsetWidth || rect.width
    const h = host.offsetHeight || rect.height
    if (!w || !h) return null
    const ratio = Math.min(options.maxRatio ?? MAX_RATIO, ((rect.width || w) / w) * (window.devicePixelRatio || 1))
    return { w: Math.max(1, Math.round(w * ratio)), h: Math.max(1, Math.round(h * ratio)) }
  }

  const redraw = () => {
    if (dead) return
    if (basePen) waiting = !replay(basePen, drawing.commands, W, H, options.image)
    // 지우던 중이면 이번에 지운 것도 처음부터 다시 지운다
    erased = 0
    paintLive()
  }

  const resize = () => {
    const size = measure()
    if (dead || !size || (size.w === W && size.h === H)) return
    W = base.width = live.width = size.w
    H = base.height = live.height = size.h
    redraw()
  }

  /** 지금 긋는 선을 그린다. 지우개는 다 그은 선의 캔버스를 바로 지운다 */
  const paintLive = () => {
    frame = 0
    const line = drawing.live
    livePen?.clearRect(0, 0, W, H)
    if (!line) return
    if (line.type === 'erase') {
      if (basePen) paintLine(basePen, line, W, H, erased)
      // 다음에는 마지막 점부터 이어 지운다
      erased = line.points.length / 2 - 1
    } else if (livePen) paintLine(livePen, line, W, H)
  }
  const schedule = () => {
    if (!frame) frame = requestAnimationFrame(paintLive)
  }
  const flush = () => {
    if (frame) cancelAnimationFrame(frame)
    paintLive()
  }

  /** 긋던 선을 끝낸다. 지우개면 남은 길을 마저 지우고, 빈 종이로 보이는지 함께 알린다 */
  const finish = () => {
    active = null
    const line = drawing.live
    const erasing = line?.type === 'erase'
    if (erasing) flush()
    drawing.commit(erasing && !!basePen && !waiting && isBare(base, [...drawing.commands, line]))
  }

  /** 긋던 손가락을 놓는다: 그은 데까지 남기고 끝낸다 */
  const settle = () => {
    held = null
    if (active !== null) finish()
  }

  const pointOf = (e: { clientX: number; clientY: number }): Point => {
    const rect = (input ?? host).getBoundingClientRect()
    return { x: (e.clientX - rect.left) / (rect.width || 1), y: (e.clientY - rect.top) / (rect.height || 1) }
  }

  const begin = (p: Point, id: number) => {
    erased = 0
    if (!drawing.begin(p)) return false
    active = id
    schedule()
    return true
  }
  const onDown = (e: PointerEvent) => {
    // 이 누르기는 그리기다: 무대가 "빈 곳을 눌렀다"고 듣지 않게 한다
    e.stopPropagation()
    /** 긋고 있거나, 긋기를 기다리며(tapRest) 누르고 있는 손가락 */
    const holding = active ?? held?.id
    // 긋는 손가락이 있으면 둘째 손가락은 그리지 않는다. isPrimary 는 화면 전체에서 처음 닿은 손가락이라는 뜻이라,
    // 태블릿을 쥔 손가락이 도화지 밖에 닿아 있을 때는 false 여도 그려야 한다
    if (e.button > 0 || (holding !== undefined && e.isPrimary === false)) return
    // 펜과 손가락은 따로 세어서, 펜으로 긋는 중에 닿은 손바닥도 isPrimary 다. 긋던 것이 아직 닿아 있으면(붙잡고 있으면) 받지 않는다.
    // 거꾸로 손바닥이 먼저 닿아 있을 때 온 펜은 받는다
    if (holding !== undefined && e.pointerType !== 'pen' && input?.hasPointerCapture?.(holding)) return
    // 손을 뗀 것을 듣지 못한 채 남은 선이 있으면 여기서 끝낸다 (그러지 않으면 다음 선을 그을 수 없다)
    settle()
    if (!W) resize()
    if (Date.now() < restUntil) held = { id: e.pointerId, p: pointOf(e) }
    else if (!begin(pointOf(e), e.pointerId)) return
    try {
      ;(e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId)
    } catch {
      // 이미 떼어진 손가락이면 잡지 못한다. 그래도 창에서 움직임을 듣는다
    }
    e.preventDefault()
  }
  const onMove = (e: PointerEvent) => {
    if (held?.id === e.pointerId) {
      const { p } = held
      const now = pointOf(e)
      if (Math.hypot(now.x - p.x, (now.y - p.y) / drawing.aspect) < TAP_SLIP) return
      held = null
      begin(p, e.pointerId)
    }
    if (e.pointerId !== active) return
    // 빠르게 그으면 한 프레임에 여러 점이 온다. 모두 받아야 선이 각지지 않는다
    const events = e.getCoalescedEvents?.() ?? []
    let grew = false
    for (const one of events.length ? events : [e]) grew = drawing.extend(pointOf(one)) || grew
    if (grew) schedule()
  }
  const letGo = (e: PointerEvent) => { if (held?.id === e.pointerId) held = null }
  const onUp = (e: PointerEvent) => {
    letGo(e)
    if (e.pointerId !== active) return
    drawing.extend(pointOf(e))
    finish()
  }
  const onCancel = (e: PointerEvent) => {
    letGo(e)
    if (e.pointerId !== active) return
    active = null
    drawing.cancel()
  }
  const quiet = (e: Event) => e.stopPropagation()

  const onChange = (change: Change) => {
    if (change === 'begin' || change === 'tools') return
    if (change === 'commit') {
      // 긋던 선을 다 그은 선의 캔버스로 옮긴다. 지우개는 이미 그 캔버스를 지웠다
      const line = drawing.commands.at(-1)
      flush()
      if (line?.type === 'stroke' && basePen) paintLine(basePen, line, W, H)
      // 빈 종이로 봤으면 남은 부스러기도 지운다: 목록을 다시 그릴 때(되돌리기, 창 크기) 갑자기 사라지지 않게
      if (line?.type === 'erase' && line.bare) basePen?.clearRect(0, 0, W, H)
      return
    }
    // 되돌리기·새 종이·깔기·처음으로·취소: 목록을 다시 그린다. 그림을 깔 때는 긋던 선이 그대로라 긋는 손가락도 잊지 않는다
    if (change !== 'lay') active = null
    redraw()
  }
  const stop = drawing.subscribe(onChange)

  let timer: ReturnType<typeof setTimeout> | undefined
  const onResize = () => {
    clearTimeout(timer)
    timer = setTimeout(resize, RESIZE_WAIT)
  }
  window.addEventListener('resize', onResize)

  /** 기기의 그래픽이 꺼졌다 켜지면 캔버스가 비어서 돌아온다. 결을 새로 만들고 목록을 다시 그린다 */
  const onRestored = () => {
    forgetGrain()
    redraw()
  }
  for (const canvas of [base, live]) canvas.addEventListener('contextrestored', onRestored)

  /** 앱이 가려지면(다른 탭, 다른 앱) 손을 뗀 것을 듣지 못할 수 있다. 그대로 두면 새 종이도 새 선도 막힌다 */
  const onHide = () => { if (document.hidden) settle() }
  document.addEventListener('visibilitychange', onHide)

  const unbind = () => {
    if (!input) return
    input.removeEventListener('pointerdown', onDown)
    input.removeEventListener('pointermove', onMove)
    input.removeEventListener('pointerup', onUp)
    input.removeEventListener('pointercancel', onCancel)
    input.removeEventListener('click', quiet)
    input = null
  }

  resize()

  return {
    base,
    live,
    bind(next) {
      if (next === input) return
      // 긋던 선이 있으면 그 요소와 함께 끝낸다
      settle()
      if (!input) restUntil = Date.now() + (options.tapRest ?? 0)
      unbind()
      if (!next) return
      input = next
      next.style.touchAction = 'none'
      next.addEventListener('pointerdown', onDown)
      next.addEventListener('pointermove', onMove)
      next.addEventListener('pointerup', onUp)
      next.addEventListener('pointercancel', onCancel)
      next.addEventListener('click', quiet)
    },
    resize() {
      resize()
      // 깔아 둔 그림이 그사이 불러졌으면 이제 칠한다
      if (waiting) redraw()
    },
    redraw,
    destroy() {
      if (dead) return
      settle()
      dead = true
      unbind()
      stop()
      clearTimeout(timer)
      if (frame) cancelAnimationFrame(frame)
      window.removeEventListener('resize', onResize)
      document.removeEventListener('visibilitychange', onHide)
      base.remove()
      live.remove()
    },
  }
}
