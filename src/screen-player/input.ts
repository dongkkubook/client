// 무대에서 일어나는 누르기와 손길을 엔진에 전한다. 누를 수 있는 곳은 data-hot에 순서, data-layer에 층 id가 적힌 버튼이다.
import type { Guide, Point } from './guide'
import { W } from './motion'

/** 누른 채 이만큼(px) 움직이면 놓은 것으로 본다. 갤럭시 탭에서 8mm쯤이다 */
const SLIP_DISTANCE = 40

/** 이보다 오래(ms) 댄 손가락은 누른 것으로 보지 않는다. 화면에 얹어 둔 손바닥을 떼어도 아무 일이 없다 */
const HOLD_MS = 700

/** 대신 눌러 준 뒤 이만큼(ms) 안에 브라우저가 보낸 click은 같은 누르기로 본다 */
const REPEAT_MS = 50

/** 앱이 바빠 이만큼(ms)까지 늦게 온 누르기는 손가락이 닿은 때를 믿는다. 더 늦으면 브라우저의 시계가 어긋난 것으로 본다 */
const LATE_MAX = 3000

/** 손가락이 실제로 닿은 때. 앱이 멈칫하면 누른 것이 한참 뒤에 온다 */
const touchedWhen = (e: Event) => {
  const now = performance.now()
  const late = now - e.timeStamp
  return late > 0 && late < LATE_MAX ? e.timeStamp : now
}

/** 화면에 닿은 손가락. shared는 닿아 있는 동안 다른 손가락도 닿았다는 뜻, spent는 밀려났거나 함께 누른 손가락을 이미 눌러 줘서 더는 눌러 주지 않는다는 뜻. as는 함께 누른 버튼에 져서, 대신 누른 것으로 볼 손가락 */
type Finger = { target: EventTarget | null; x: number; y: number; since: number; blocked: boolean; shared: boolean; spent: boolean; as?: Finger }
const slipped = (finger: { x: number; y: number }, e: MouseEvent) => Math.hypot(e.clientX - finger.x, e.clientY - finger.y) >= SLIP_DISTANCE

/** 창 좌표를 무대 좌표로. 무대는 창에 맞춰 커지고 작아진다 */
const onStage = (stage: HTMLElement, e: MouseEvent): Point => {
  const box = stage.getBoundingClientRect()
  const scale = box.width / W || 1
  return [(e.clientX - box.left) / scale, (e.clientY - box.top) / scale]
}
/** 손가락이나 마우스가 닿은 자리. 키보드로 누른 click은 자리가 없다 */
const pointOf = (stage: HTMLElement, e: MouseEvent) => (e.type === 'click' && !e.detail ? undefined : onStage(stage, e))

const hotOf = (target: EventTarget | null) => {
  const button = target instanceof Element ? target.closest<HTMLElement>('[data-hot]') : null
  return button ? Number(button.dataset.hot) : null
}

const layerOf = (target: EventTarget | null) => (target instanceof Element ? target.closest<HTMLElement>('[data-layer]')?.dataset.layer : undefined)

export type InputHost = {
  /** 누를 곳이 아닌 화면을 눌렀다 */
  clickStage(): void
  /** 무대 좌표로 본 가리키는 자리 */
  look(x: number, y: number): void
  /** 두 버튼을 함께 눌렀을 때 layer를 other보다 먼저 듣는지 */
  wins(layer?: string, other?: string): boolean
}

/** 화면을 넘길 때 이미 닿은 손길만 끝낸다. 새로 닿는 손가락은 바로 받는다. */
const CANCEL_CONTACTS = 'cancelcontacts'
export function cancelContacts(stage: HTMLElement) {
  stage.dispatchEvent(new Event(CANCEL_CONTACTS))
}

/** 누르기를 길잡이에 전한다 */
export function bindInput(stage: HTMLElement, guide: Pick<Guide, 'tap' | 'resting'>, host: InputHost) {
  /** 아직 눌리지 않는 버튼 위에서 누르기 시작했다. 떼는 사이에 눌리게 되어도 아무 일도 하지 않는다. 앱이 바쁘면 click이 한참 뒤에 오므로 그 click이나 다음 손가락이 올 때까지 남겨 둔다 */
  let blocked = false
  /** 손가락마다의 blocked. 앱이 바쁘면 여러 번 누른 것의 click이 다음 손가락들이 닿은 뒤에 한꺼번에 온다 */
  const verdicts = new Map<number, boolean>()
  /** 마우스나 펜으로 누른 자리. 손가락과 달리 브라우저는 끌었다 놓아도 click을 보낸다 */
  let pressedFrom: { id: number; x: number; y: number } | undefined
  /** 지금 화면에 닿아 있는 손가락들. 무대 밖에 닿은 것도 센다 */
  const fingers = new Map<number, Finger>()
  /** 대신 눌러 준 때와, 그 뒤로 새로 닿은 손가락이 없는지. 브라우저가 뒤늦게 click을 또 보내면 한 번만 받는다 */
  let filledAt = -Infinity
  let filled = false
  /** 대신 눌러 준 손가락. 앱이 바쁘면 다음 손가락이 닿은 뒤에야 그 손가락의 click이 온다 */
  const tapped = new Set<number>()

  const cancel = () => {
    // up에서 대신 누르지 않고, 뒤늦은 브라우저 click도 같은 손가락이면 무시한다.
    for (const id of verdicts.keys()) verdicts.set(id, true)
    blocked = verdicts.size > 0
    fingers.clear()
    pressedFrom = undefined
    filledAt = -Infinity
    filled = false
  }
  const onDown = (e: PointerEvent) => {
    const hot = hotOf(e.target)
    blocked = hot !== null && guide.resting(hot, pointOf(stage, e), touchedWhen(e))
    verdicts.set(e.pointerId, blocked)
    const finger = fingers.get(e.pointerId)
    if (finger) finger.blocked = blocked
  }
  const onFinger = (e: PointerEvent) => {
    filled = false
    if (e.pointerType !== 'touch') {
      pressedFrom = { id: e.pointerId, x: e.clientX, y: e.clientY }
      return
    }
    tapped.delete(e.pointerId)
    // 첫 손가락이 닿았다. 떼었다는 소식을 받지 못한 손가락이 남아 있으면 지운다
    if (e.isPrimary) fingers.clear()
    const finger: Finger = { target: e.target, x: e.clientX, y: e.clientY, since: performance.now(), blocked: false, shared: false, spent: false }
    // 이긴 손가락을 먼저 떼거나, 이긴 버튼이 아직 쉬고 있었어도 진 버튼은 눌리지 않게 닿을 때 정한다
    for (const other of fingers.values()) {
      if (other.spent || finger.since - other.since > HOLD_MS) continue
      if (host.wins(layerOf(other.target), layerOf(finger.target))) finger.as = other
      if (host.wins(layerOf(finger.target), layerOf(other.target))) other.as = finger
    }
    fingers.set(e.pointerId, finger)
    if (fingers.size > 1) for (const each of fingers.values()) each.shared = true
  }
  // 손가락이 둘 이상 닿아 있거나, 2mm쯤 밀렸거나, 선을 휙 그은 바로 뒤에는 브라우저가 click을 보내지 않는다. 짧게 누른 손가락은 여기서 대신 눌러 준다
  const fill = (e: PointerEvent) => {
    const finger = fingers.get(e.pointerId)
    fingers.delete(e.pointerId)
    const onButton = finger?.target instanceof Element && finger.target.closest('button')
    if (!finger || !(finger.shared || onButton) || finger.spent || slipped(finger, e) || performance.now() - finger.since > HOLD_MS) return
    const { target, x, y } = finger.as ?? finger
    if (!(target instanceof Element) || !stage.contains(target)) return
    blocked = finger.blocked
    // 두 손가락으로 한 버튼을 함께 눌러도 한 번만 누른 것으로 본다
    if (!blocked) for (const other of fingers.values()) if ((other.as ?? other).target === target) other.spent = true
    target.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, detail: 1, clientX: x, clientY: y }))
    filledAt = performance.now()
    filled = true
    tapped.add(e.pointerId)
  }
  const onCancel = (e: PointerEvent) => { fingers.delete(e.pointerId) }
  const onRepeat = (e: MouseEvent) => {
    if (!e.isTrusted || !e.detail) return
    const late = tapped.delete((e as PointerEvent).pointerId)
    if (late || filled || performance.now() - filledAt < REPEAT_MS) e.stopPropagation()
  }
  // 브라우저는 손으로 누른 버튼에도 아무 키나 눌리면 초점 테두리를 켠다. Tab으로 다닐 때만 보이고, 다시 손으로 누르면 끈다
  const onKey = (e: KeyboardEvent) => { if (e.key === 'Tab') stage.dataset.keys = '' }
  const onTouch = () => { delete stage.dataset.keys }
  const onMove = (e: PointerEvent) => {
    // 한 번이라도 밀려나면 시작한 자리로 돌아와도 누른 것이 아니다
    const finger = fingers.get(e.pointerId)
    if (finger && slipped(finger, e)) finger.spent = true
    // 위에 팝업이 떠 있으면(inert) 뒤의 홈이 손을 따라 돌아보지 않는다
    if (stage.closest('[inert]')) return
    host.look(...onStage(stage, e))
  }
  const onClick = (e: MouseEvent) => {
    // 키보드로 누른 click(detail 0)은 막아 둔 손가락과 상관없다
    if (e.detail) {
      const { pointerId } = e as PointerEvent
      if (pressedFrom && pressedFrom.id === pointerId && slipped(pressedFrom, e)) return
      const verdict = verdicts.get(pointerId)
      verdicts.delete(pointerId)
      // 어느 손가락의 click인지 알려 주지 않는 브라우저에서는 마지막에 닿은 손가락의 것으로 본다
      if (verdict ?? blocked) {
        if (verdict === undefined) blocked = false
        return
      }
    }
    const hot = hotOf(e.target)
    if (hot === null) host.clickStage()
    else guide.tap(hot, pointOf(stage, e))
  }

  stage.addEventListener(CANCEL_CONTACTS, cancel)
  stage.addEventListener('pointerdown', onDown)
  stage.addEventListener('click', onRepeat, true)
  stage.addEventListener('click', onClick)
  window.addEventListener('pointerdown', onFinger, true)
  window.addEventListener('pointercancel', onCancel)
  window.addEventListener('pointermove', onMove)
  window.addEventListener('pointerup', fill)
  window.addEventListener('keydown', onKey)
  window.addEventListener('pointerdown', onTouch, true)
  return () => {
    onTouch()
    window.removeEventListener('keydown', onKey)
    window.removeEventListener('pointerdown', onTouch, true)
    stage.removeEventListener(CANCEL_CONTACTS, cancel)
    stage.removeEventListener('pointerdown', onDown)
    stage.removeEventListener('click', onRepeat, true)
    stage.removeEventListener('click', onClick)
    window.removeEventListener('pointerdown', onFinger, true)
    window.removeEventListener('pointercancel', onCancel)
    window.removeEventListener('pointermove', onMove)
    window.removeEventListener('pointerup', fill)
  }
}

/**
 * 손가락을 댄 자리와 문지른 자리를 무대 좌표로 알린다. 위쪽 버튼에서 시작한 손길은 뺀다.
 * rub은 다음에 알릴 때까지 손가락이 움직일 길이(px)를 돌려준다. 0이면 그 손길은 더 듣지 않는다. rubs는 지금 문지르는 화면인지
 */
export function bindRub(stage: HTMLElement, rub: (x: number, y: number, start: boolean) => number, skips: (layer?: string) => boolean, rubs: () => boolean) {
  const strokes = new Map<number, { at: Point; step: number }>()
  const onDown = (e: PointerEvent) => {
    if (e.button || skips(layerOf(e.target))) return
    const point = onStage(stage, e)
    strokes.set(e.pointerId, { at: point, step: rub(...point, true) })
  }
  const onMove = (e: PointerEvent) => {
    const stroke = strokes.get(e.pointerId)
    const [x, y] = onStage(stage, e)
    // 휙 문지르면 소식이 듬성듬성 온다. 지나간 자리를 빠뜨리지 않는다
    while (stroke?.step) {
      const [dx, dy] = [x - stroke.at[0], y - stroke.at[1]]
      const far = Math.hypot(dx, dy)
      if (far < stroke.step) {
        // 좁은 곳을 왔다 갔다 해도 움직인 만큼 쌓인다
        stroke.step -= far
        stroke.at = [x, y]
        return
      }
      const part = stroke.step / far
      stroke.at = [stroke.at[0] + dx * part, stroke.at[1] + dy * part]
      stroke.step = rub(...stroke.at, false)
    }
  }
  const onEnd = (e: PointerEvent) => { strokes.delete(e.pointerId) }
  // 막지 않으면 휙 문지른 직후 1초쯤은 콕 눌러도 크롬이 click을 보내지 않는다. 버튼 위에서 시작한 손길도 같다
  const onSwipe = (e: TouchEvent) => { if (e.cancelable && rubs()) e.preventDefault() }
  stage.addEventListener('touchmove', onSwipe, { passive: false })
  const cancel = () => strokes.clear()
  stage.addEventListener(CANCEL_CONTACTS, cancel)
  stage.addEventListener('pointerdown', onDown)
  window.addEventListener('pointermove', onMove)
  window.addEventListener('pointerup', onEnd)
  window.addEventListener('pointercancel', onEnd)
  return () => {
    stage.removeEventListener('touchmove', onSwipe)
    stage.removeEventListener(CANCEL_CONTACTS, cancel)
    stage.removeEventListener('pointerdown', onDown)
    window.removeEventListener('pointermove', onMove)
    window.removeEventListener('pointerup', onEnd)
    window.removeEventListener('pointercancel', onEnd)
  }
}

/** 옆으로 밀면 손을 뗄 때 알린다. 왼쪽으로 밀면 다음(1), 오른쪽으로 밀면 앞(-1)이다. 누르기로 들리는 짧은 손길과 위아래로 민 손길은 뺀다 */
export function bindSwipe(stage: HTMLElement, swipe: (way: 1 | -1) => void) {
  const starts = new Map<number, Point>()
  const onDown = (e: PointerEvent) => { if (!e.button) starts.set(e.pointerId, [e.clientX, e.clientY]) }
  const onUp = (e: PointerEvent) => {
    const from = starts.get(e.pointerId)
    starts.delete(e.pointerId)
    if (!from) return
    const [dx, dy] = [e.clientX - from[0], e.clientY - from[1]]
    if (Math.abs(dx) >= SLIP_DISTANCE && Math.abs(dx) > Math.abs(dy) * 1.5) swipe(dx < 0 ? 1 : -1)
  }
  const onCancel = (e: PointerEvent) => { starts.delete(e.pointerId) }
  const cancel = () => starts.clear()
  stage.addEventListener(CANCEL_CONTACTS, cancel)
  stage.addEventListener('pointerdown', onDown)
  window.addEventListener('pointerup', onUp)
  window.addEventListener('pointercancel', onCancel)
  return () => {
    stage.removeEventListener(CANCEL_CONTACTS, cancel)
    stage.removeEventListener('pointerdown', onDown)
    window.removeEventListener('pointerup', onUp)
    window.removeEventListener('pointercancel', onCancel)
  }
}

/** 손길이 닿은 층 id를 받는 쪽. null은 아무 데도 닿지 않았다는 뜻 */
export type FeelHost = {
  hover(layer: string | null): void
  press(layer: string | null): void
  /** 아직 눌리지 않는 버튼은 눌린 모습도 보이지 않는다 */
  resting(index: number, at?: Point, when?: number): boolean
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
    if (e.button || hot === null || host.resting(hot, pointOf(stage, e), touchedWhen(e))) return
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

  stage.addEventListener(CANCEL_CONTACTS, onLeave)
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
      stage.removeEventListener(CANCEL_CONTACTS, onLeave)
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
