// 무대에서 일어나는 누르기와 손길을 엔진에 전한다. 누를 수 있는 곳은 data-hot에 순서, data-layer에 층 id가 적힌 버튼이다.
import type { Guide, Point } from '../flow/guide'
import { W } from './motion'

/** 누른 채 이만큼(px) 움직이면 놓은 것으로 본다 */
const SLIP_DISTANCE = 28

/** 손가락이나 마우스가 닿은 자리. 키보드로 누른 click은 자리가 없다 */
const pointOf = (e: MouseEvent): Point | undefined => (e.type === 'click' && !e.detail ? undefined : [e.clientX, e.clientY])

const hotOf = (target: EventTarget | null) => {
  const button = target instanceof Element ? target.closest<HTMLElement>('[data-hot]') : null
  return button ? Number(button.dataset.hot) : null
}

export type InputHost = {
  /** 누를 곳이 아닌 화면을 눌렀다 */
  clickStage(): void
  /** 무대 좌표로 본 가리키는 자리 */
  look(x: number, y: number): void
}

/** 누르기를 길잡이에 전한다 */
export function bindInput(stage: HTMLElement, guide: Pick<Guide, 'tap' | 'resting'>, host: InputHost) {
  /** 아직 눌리지 않는 버튼 위에서 누르기 시작했다. 떼는 사이에 눌리게 되어도 아무 일도 하지 않는다 */
  let blocked = false

  const onDown = (e: PointerEvent) => {
    const hot = hotOf(e.target)
    blocked = hot !== null && guide.resting(hot, pointOf(e))
  }
  const onUp = () => { setTimeout(() => { blocked = false }, 0) }
  // 브라우저는 손으로 누른 버튼에도 아무 키나 눌리면 초점 테두리를 켠다. Tab으로 다닐 때만 보이고, 다시 손으로 누르면 끈다
  const onKey = (e: KeyboardEvent) => { if (e.key === 'Tab') stage.dataset.keys = '' }
  const onTouch = () => { delete stage.dataset.keys }
  const onMove = (e: PointerEvent) => {
    const box = stage.getBoundingClientRect()
    const scale = box.width / W || 1
    host.look((e.clientX - box.left) / scale, (e.clientY - box.top) / scale)
  }
  const onClick = (e: MouseEvent) => {
    if (blocked) return
    const hot = hotOf(e.target)
    if (hot === null) host.clickStage()
    else guide.tap(hot, pointOf(e))
  }

  stage.addEventListener('pointerdown', onDown)
  stage.addEventListener('click', onClick)
  window.addEventListener('pointermove', onMove)
  window.addEventListener('pointerup', onUp)
  window.addEventListener('keydown', onKey)
  window.addEventListener('pointerdown', onTouch, true)
  return () => {
    onTouch()
    window.removeEventListener('keydown', onKey)
    window.removeEventListener('pointerdown', onTouch, true)
    stage.removeEventListener('pointerdown', onDown)
    stage.removeEventListener('click', onClick)
    window.removeEventListener('pointermove', onMove)
    window.removeEventListener('pointerup', onUp)
  }
}

/** 손길이 닿은 층 id를 받는 쪽. null은 아무 데도 닿지 않았다는 뜻 */
export type FeelHost = {
  hover(layer: string | null): void
  press(layer: string | null): void
  /** 아직 눌리지 않는 버튼은 눌린 모습도 보이지 않는다 */
  resting(index: number, at?: Point): boolean
}

/** 누르는 동안과 마우스를 올린 동안의 느낌만 전한다. 손가락에는 호버가 없다 */
export function bindFeel(stage: HTMLElement, host: FeelHost) {
  let mouse: { x: number; y: number } | null = null
  let down: { x: number; y: number; layer: string; pointer: number } | null = null
  let touchedAt = -Infinity

  const layerAt = (x: number, y: number, target?: EventTarget | null): string | null => {
    const top = document.elementFromPoint?.(x, y) ?? target
    return top instanceof Element && stage.contains(top) ? (top.closest<HTMLElement>('[data-layer]')?.dataset.layer ?? null) : null
  }
  const release = () => {
    if (!down) return
    down = null
    host.press(null)
  }
  const refresh = () => host.hover(mouse && !down ? layerAt(mouse.x, mouse.y) : null)

  const onDown = (e: PointerEvent) => {
    if (e.pointerType !== 'mouse') {
      mouse = null
      host.hover(null)
    }
    const hot = hotOf(e.target)
    if (e.button || hot === null || host.resting(hot, pointOf(e))) return
    const layer = layerAt(e.clientX, e.clientY, e.target)
    if (!layer) return
    down = { x: e.clientX, y: e.clientY, layer, pointer: e.pointerId }
    host.press(layer)
  }
  const onMove = (e: PointerEvent) => {
    if (e.pointerType === 'mouse') mouse = { x: e.clientX, y: e.clientY }
    if (!down) {
      if (mouse) refresh()
      return
    }
    if (e.pointerId !== down.pointer) return
    const slipped = Math.hypot(e.clientX - down.x, e.clientY - down.y) >= SLIP_DISTANCE
    if (slipped || layerAt(e.clientX, e.clientY, e.target) !== down.layer) release()
  }
  const onUp = (e: PointerEvent) => {
    if (down && e.pointerId !== down.pointer) return
    touchedAt = performance.now()
    release()
    refresh()
  }
  const onLeave = () => {
    mouse = null
    release()
    host.hover(null)
  }

  stage.addEventListener('pointerdown', onDown)
  window.addEventListener('pointermove', onMove)
  window.addEventListener('pointerup', onUp)
  window.addEventListener('pointercancel', onLeave)
  window.addEventListener('blur', onLeave)
  document.documentElement.addEventListener('pointerleave', onLeave)
  return {
    /** 화면이 바뀌면 마우스가 멈춰 있어도 가리키는 것이 달라진다 */
    refresh,
    /** 방금 손가락이나 마우스로 눌렀다 뗐는지 (아니면 키보드로 누른 것이다) */
    touched: () => performance.now() - touchedAt < 400,
    dispose() {
      stage.removeEventListener('pointerdown', onDown)
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
      window.removeEventListener('pointercancel', onLeave)
      window.removeEventListener('blur', onLeave)
      document.documentElement.removeEventListener('pointerleave', onLeave)
    },
  }
}

/** 누를 곳을 읽는 순서(위에서 아래, 같은 줄은 왼쪽에서 오른쪽)로 늘어놓는다. 키보드 Tab이 이 순서로 다닌다 */
export function readingOrder<T extends { box: number[] }>(spots: T[]): T[] {
  const middle = ({ box }: T) => box[1] + box[3] / 2
  const rows: { y: number; reach: number; spots: T[] }[] = []
  for (const spot of [...spots].sort((a, b) => middle(a) - middle(b))) {
    const row = rows.at(-1)
    const half = spot.box[3] / 2
    if (row && middle(spot) - row.y <= Math.min(row.reach, half)) row.spots.push(spot)
    else rows.push({ y: middle(spot), reach: half, spots: [spot] })
  }
  return rows.flatMap((row) => row.spots.sort((a, b) => a.box[0] - b.box[0]))
}
