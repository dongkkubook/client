// 홈 물건의 손길 느낌: 마우스를 올리면 살짝 들리며 커지고, 누르는 동안 살짝 눌리고, 벗어나면 제자리로 돌아온다.
// 세기와 시간은 다른 버튼(app/play.css의 .kid-feel)과 같다. three.js를 모르는 순수한 셈이라 시험으로 지킨다.
import { clamp01, spring } from '../math'

export type TouchState = 'rest' | 'hover' | 'down'
/** 마우스를 올렸을 때와 눌렸을 때의 크기 (screen-player/kind.ts의 feelOf와 같은 모양) */
export type TouchFeel = { hover: number; press: number }
/** 그 순간의 모습: 커진 정도(0 = 제 크기)와 들린 높이(px, 아래로 눌리면 음수) */
export type TouchLook = { grow: number; lift: number }

const LIFT = 3
/** 움직임 줄이기에서는 들리지 않고 이만큼만 커지거나 작아진다 */
const CALM_GROW = 0.01
const easeOut = (t: number) => 1 - (1 - clamp01(t)) ** 3
const HOW: Record<TouchState, { ms: number; ease: (t: number) => number }> = {
  hover: { ms: 200, ease: easeOut },
  down: { ms: 90, ease: easeOut },
  // 제자리로는 한 번 튕기며 돌아온다
  rest: { ms: 420, ease: spring },
}

export function createTouch(calm = false) {
  let state: TouchState = 'rest'
  let from: TouchLook = { grow: 0, lift: 0 }
  let to = from
  let since = -Infinity

  const at = (now: number): TouchLook => {
    const { ms, ease } = calm ? { ms: 120, ease: easeOut } : HOW[state]
    const t = (now - since) / ms
    if (t >= 1) return to
    const k = ease(Math.max(0, t))
    return { grow: from.grow + (to.grow - from.grow) * k, lift: from.lift + (to.lift - from.lift) * k }
  }
  const lookOf = (next: TouchState, feel: TouchFeel): TouchLook => {
    if (next === 'rest') return { grow: 0, lift: 0 }
    const up = next === 'hover'
    if (calm) return { grow: up ? CALM_GROW : -CALM_GROW, lift: 0 }
    return up ? { grow: feel.hover - 1, lift: LIFT } : { grow: feel.press - 1, lift: -LIFT }
  }

  return {
    at,
    set(next: TouchState, feel: TouchFeel, now: number) {
      if (next === state) return
      from = at(now)
      to = lookOf(next, feel)
      since = now
      state = next
    },
    /** 아직 움직이는 중인지 (그림자를 다시 그려야 하는지) */
    moving: (now: number) => now - since <= (calm ? 120 : HOW[state].ms),
    /** 바로 제자리로 */
    reset() {
      state = 'rest'
      from = to = { grow: 0, lift: 0 }
      since = -Infinity
    },
  }
}
