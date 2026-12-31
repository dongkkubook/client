export const clamp01 = (v: number) => Math.max(0, Math.min(1, v))
/** t 가 a~b 사이에서 0 → 1 */
export const seg = (t: number, a: number, b: number) => clamp01((t - a) / (b - a))
/** 천천히 시작해 천천히 끝난다 */
export const io = (t: number) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2)
/** 용수철: 조금 넘어갔다가 돌아온다 */
export const spring = (t: number, d = 5, w = 9.6) => (t <= 0 ? 0 : t >= 1 ? 1 : 1 - Math.exp(-d * t) * (Math.cos(w * t) + (d / w) * Math.sin(w * t)) * (1 - t ** 4))
export const mix = (a: number, b: number, t: number) => (1 - t) * a + t * b
/** t 가 from부터 length 동안 0 → 1. from은 아직 오지 않은 때(Infinity)여도 된다 */
export const part = (t: number, from: number, length: number) => clamp01((t - from) / length)
/** 조금 지나쳤다가 돌아온다 */
export const settle = (k: number) => 1 + 2.7 * (k - 1) ** 3 + 1.7 * (k - 1) ** 2
/** 0 → 1 → 0 */
export const arc = (k: number) => Math.sin(k * Math.PI)
/** 누워 있던 종이가 일어서는 모습. 설 때 살짝 늘었다 줄어든다 */
export function fold(u: number, perspective = 1500) {
  if (u >= 1) return 'none'
  const e = spring(u)
  const over = u > 0.2 ? Math.max(-0.08, Math.min(0.18, e - 1)) : 0
  return `perspective(${perspective}px) rotateX(${((1 - e) * 86).toFixed(2)}deg) scale(${(1 - over * 0.3).toFixed(4)},${(1 + over * 0.55).toFixed(4)})`
}
