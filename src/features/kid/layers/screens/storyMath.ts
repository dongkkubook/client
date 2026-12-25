// 책이 열리는 장면의 시간표와, 시각마다 책·무대·주인공이 있을 자리를 셈한다. DOM을 모른다.
import { mix, seg } from '../../home/unfold'

/** 시간표(ms) */
export const OPEN = {
  /** 앞 화면에 겹쳐 나타나는 동안 기다린다 */
  wait: 200,
  /** 주인공이 옆으로 폴짝 비켜선다 */
  aside: [100, 620],
  /** 덮인 책이 바닥에서 일어난다 */
  up: [240, 1040],
  /** 표지가 넘어간다 */
  flip: [980, 1680],
  /** 주인공이 움츠렸다가 책 속으로 뛰어든다 */
  crouch: 1190,
  dive: [1290, 1760],
  /** 마을의 소품이 일어나기 시작한다 */
  village: 1710,
  /** 책이 앞으로 와 화면을 채운다 */
  zoom: [1830, 2610],
  /** 다 온 뒤 주인공이 한 번 폴짝 뛴다 */
  hop: [2860, 3240],
  end: 3400,
} as const

/** 책상 위에 놓인 책의 크기와, 커질 때 가만히 있는 점 */
const SMALL = 0.62
export const CENTER = { x: 597, y: 400 }

/** 크기처럼 곱으로 바뀌는 값 */
const scaleMix = (a: number, b: number, t: number) => a * (b / a) ** t
export const ease = (t: number) => (t < 0.5 ? 4 * t ** 3 : 1 - (2 - 2 * t) ** 3 / 2)
const smooth = (t: number) => t * t * (3 - 2 * t)
/** 0 → 1 → 0 */
const bump = (t: number, from: number, to: number) => Math.sin(seg(t, from, to) * Math.PI)
/** 끝에서 한 번 넘어갔다 돌아오는 용수철 */
const spring = (t: number) => 1 - Math.exp(-5 * t) * (Math.cos(9.6 * t) + (5 / 9.6) * Math.sin(9.6 * t)) * (1 - t ** 4)

/** 누워 있던 종이가 일어서는 모습. 설 때 살짝 늘었다 줄어든다 */
export function fold(u: number, perspective = 1500) {
  if (u >= 1) return 'none'
  const e = spring(u)
  const over = u > 0.2 ? Math.max(-0.08, Math.min(0.18, e - 1)) : 0
  return `perspective(${perspective}px) rotateX(${((1 - e) * 86).toFixed(2)}deg) scale(${(1 - over * 0.3).toFixed(4)},${(1 + over * 0.55).toFixed(4)})`
}

/** 책이 앞으로 온 정도(0~1): 빨리 떠나서 천천히 닿는다. CSS cubic-bezier(.5,0,.35,1)와 같다 */
export function near(t: number) {
  const x = seg(t, ...OPEN.zoom)
  let [a, b] = [0, 1]
  for (let i = 0; i < 20; i++) {
    const m = (a + b) / 2
    if (1.5 * m * (1 - m) ** 2 + 1.05 * m * m * (1 - m) + m ** 3 < x) a = m
    else b = m
  }
  return a * a * (3 - 2 * a)
}

/** 무대가 보이는 크기: 책상 위에서는 0.62, 다 오면 1. 오기 직전에 살짝 물러난다 */
export function zoomAt(t: number) {
  const [from, to] = OPEN.zoom
  if (t >= to) return 1
  return t < from ? SMALL * (1 - 0.022 * ease(seg(t, from - 110, from))) : scaleMix(SMALL * 0.978, 1, near(t))
}

/** 표지가 넘어간 각도(0 덮임, 180 펼침): 천천히 들리고 끝에서 탁 */
export function coverAt(t: number) {
  const u = seg(t, ...OPEN.flip)
  const v = seg(u, 0, 0.84)
  return 180 * (u < 0.84 ? 0.45 * smooth(v) + 0.55 * v ** 2.2 : 1 - 0.02 * Math.sin(seg(u, 0.84, 1) * Math.PI))
}

/** 발끝 자리와 크기 */
export type Spot = { x: number; y: number; s: number }
/** lift는 뜬 높이, sx·sy는 눌리고 늘어난 정도 */
export type Pose = Spot & { lift: number; rot: number; sx: number; sy: number }

/** t일 때 주인공의 모습. from은 앞 화면에서 서 있던 자리, side는 비켜선 자리, stage는 첫 장면에서 설 자리 */
export function heroAt(t: number, from: Spot, side: Spot, stage: Spot): Pose {
  const { aside, crouch, dive, hop } = OPEN
  const squash = (at: Spot, k: number): Pose => ({ ...at, lift: 0, rot: 0, sx: 1 + k, sy: 1 - k })
  const jump = (a: Spot, b: Spot, e: number, h: number, height: number, rot: number): Pose => ({
    x: mix(a.x, b.x, e), y: mix(a.y, b.y, e), s: scaleMix(a.s, b.s, e), lift: h * height, rot: h * rot, sx: 1 - h * 0.04, sy: 1 + h * 0.06,
  })
  if (t < aside[0]) return squash(from, Math.sin(seg(t, 0, aside[0]) * (Math.PI / 2)) * 0.08)
  if (t < aside[1]) return jump(from, side, ease(seg(t, ...aside)), bump(t, ...aside), 120, -7)
  if (t < crouch) return squash(side, bump(t, aside[1], aside[1] + 170) * 0.09)
  if (t < dive[0]) return squash(side, Math.sin(seg(t, crouch, dive[0]) * (Math.PI / 2)) * 0.11)
  // 책 속의 무대와 함께 커진다
  const q = zoomAt(t)
  const inside = { x: mix(CENTER.x, stage.x, q), y: mix(CENTER.y, stage.y, q), s: q }
  if (t < dive[1]) {
    const e = smooth(seg(t, ...dive))
    return jump(side, inside, e, bump(t, ...dive), 96 * scaleMix(side.s, inside.s, e), 9)
  }
  if (t < hop[0]) return squash(inside, bump(t, dive[1], dive[1] + 190) * 0.13)
  if (t < hop[1]) return jump(inside, inside, 1, bump(t, ...hop), 46, -3)
  return squash(inside, bump(t, hop[1], OPEN.end) * 0.06)
}
