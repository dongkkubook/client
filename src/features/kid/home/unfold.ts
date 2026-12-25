// 입체 홈이 펼쳐지는 순서와 시간. three.js를 모르는 순수한 셈이라 시험으로 지킨다.
// 순서와 시간은 디자인에서 확정한 값이다. 바꾸면 unfold.test.ts가 알려 준다.

/** 펼치기 시작해서 다 펼쳐질 때까지(초) */
export const END = 5

export const clamp01 = (v: number) => Math.max(0, Math.min(1, v))
/** t 가 a~b 사이에서 0 → 1 */
export const seg = (t: number, a: number, b: number) => clamp01((t - a) / (b - a))
/** 천천히 시작해 천천히 끝난다 */
export const io = (t: number) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2)
/** 용수철: 조금 넘어갔다가 돌아온다 */
export const spring = (t: number, d = 5, w = 9.6) => (t <= 0 ? 0 : t >= 1 ? 1 : 1 - Math.exp(-d * t) * (Math.cos(w * t) + (d / w) * Math.sin(w * t)) * (1 - t ** 4))
export const mix = (a: number, b: number, t: number) => (1 - t) * a + t * b

/** 카메라 자리: 내려다보는 각도, 거리, 보는 곳(ty, tz), 화면에서 그곳이 놓이는 높이 */
export type Shot = { pitch: number; dist: number; ty: number; tz: number; cy: number }
/** 덮인 책을 위에서 본다 → 펼쳐지는 책을 비스듬히 본다 → 정면 */
export const COVER: Shot = { pitch: 58, dist: 3500, ty: 0, tz: -120, cy: 417 }
export const OPEN: Shot = { pitch: 24, dist: 3420, ty: 150, tz: -100, cy: 470 }
export const FRONT: Shot = { pitch: 0, dist: 3180, ty: 520, tz: 0, cy: 180 }

/** 왼쪽 책장이 넘어온다 */
export const BOOK: [number, number] = [0.15, 1.35]
/** 집이 일어선다 */
export const HOUSE: [number, number] = [1.05, 2.15]
/** 누웠다가 용수철처럼 일어서는 조각: 이름 → [시작, 끝](초) */
export const FOLDS: Record<string, [number, number]> = {
  easel: [1.75, 2.75],
  sofa: [1.93, 2.93],
  shelf: [2.11, 3.11],
  friend: [2.35, 3.35],
  tree: [2.8, 3.7],
  house: [2.93, 3.83],
  pig: [3.06, 3.96],
  l_table: [3.15, 4.05],
  l_easel: [3.27, 4.17],
  l_sofa: [3.39, 4.29],
  l_shelf: [3.51, 4.41],
}
/** 벽에서 커지며 나타나는 조각: 이름 → [시작, 끝](초) */
export const GROWS: Record<string, [number, number]> = {
  window: [2, 2.85],
  frame: [2.2, 3.05],
  l_frame: [3.05, 3.9],
}
/** 탁자가 솟는다 */
export const TABLE: [number, number] = [2.35, 3.3]
/** 탁자 위 별이 막대를 타고 올라온다 */
export const STAR: [number, number] = [3.15, 4.1]
/** 카메라: 덮인 책 → 펼쳐지는 책, 그다음 → 정면 */
export const CAMERA_OPEN: [number, number] = [0.15, 1.9]
export const CAMERA_FRONT: [number, number] = [3.6, END]
/** 위쪽 줄(안내 띠·음악·부모 모드)이 내려오는 때 */
export const HUD_AT = END - 0.25

/** 용수철처럼 일어선다: 조금 넘어갔다가 돌아오고, 넘어간 만큼 키가 늘었다 줄어든다. t 는 0~1 */
export function foldAt(t: number) {
  const e = spring(t)
  return {
    visible: t > 0,
    /** 눕힌 각도(도). 0 이면 다 일어선 것 */
    tilt: -(1 - e) * 86,
    /** 키가 늘어난 정도 */
    stretch: t > 0.2 ? Math.max(-0.08, Math.min(0.18, e - 1)) : 0,
    /** 바닥 그림자 크기 */
    shadow: Math.max(0.01, Math.min(1, t * 2)),
  }
}

/** 커지며 나타난다. t 는 0~1 */
export function growAt(t: number) {
  return { visible: t > 0, scale: Math.max(0.001, spring(t)) }
}

/** 펼치기 시작한 뒤 t 초가 지났을 때의 모습 */
export function unfoldAt(t: number) {
  const c1 = io(seg(t, ...CAMERA_OPEN))
  const c2 = io(seg(t, ...CAMERA_FRONT))
  const shot = {} as Shot
  for (const key of Object.keys(FRONT) as (keyof Shot)[]) shot[key] = mix(mix(COVER[key], OPEN[key], c1), FRONT[key], c2)
  const house = seg(t, ...HOUSE)
  return {
    /** 왼쪽 책장이 넘어온 정도 (0 = 덮임, 1 = 다 펼침) */
    book: io(seg(t, ...BOOK)),
    /** 집이 일어서기 시작했는지와 일어선 각도(라디안, 90도면 다 선 것) */
    house: { visible: house > 0, angle: (spring(house, 5.6, 8) * Math.PI) / 2 },
    folds: Object.fromEntries(Object.entries(FOLDS).map(([name, [a, b]]) => [name, foldAt(seg(t, a, b))])),
    grows: Object.fromEntries(Object.entries(GROWS).map(([name, [a, b]]) => [name, growAt(seg(t, a, b))])),
    table: growAt(seg(t, ...TABLE)),
    star: growAt(seg(t, ...STAR)),
    shot,
    hud: t >= HUD_AT,
  }
}
