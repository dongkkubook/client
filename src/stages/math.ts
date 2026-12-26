export const clamp01 = (v: number) => Math.max(0, Math.min(1, v))
/** t 가 a~b 사이에서 0 → 1 */
export const seg = (t: number, a: number, b: number) => clamp01((t - a) / (b - a))
/** 천천히 시작해 천천히 끝난다 */
export const io = (t: number) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2)
/** 용수철: 조금 넘어갔다가 돌아온다 */
export const spring = (t: number, d = 5, w = 9.6) => (t <= 0 ? 0 : t >= 1 ? 1 : 1 - Math.exp(-d * t) * (Math.cos(w * t) + (d / w) * Math.sin(w * t)) * (1 - t ** 4))
export const mix = (a: number, b: number, t: number) => (1 - t) * a + t * b
