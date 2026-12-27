// 빈 책장에서 첫 책을 누르고 홈에 왔을 때의 안내: 이야기를 고르는 탁자가 두 번 흔들린다. 이젤은 잠가 두어 흔들지 않는다.
// three.js를 모르는 순수한 셈이라 시험으로 지킨다. 시간은 모두 ms.
import { mix, seg } from '../math'

/** 아무것도 누르지 않으면 이때 저절로 밝아진다 */
export const INVITE_MS = 4200
/** 밝아지는 시간 */
export const INVITE_FADE = 420

const WOBBLE_MS = 950
const TABLE_AT = [700, 2550]

/** [시점, 기운 각도(도, 왼쪽이 +), 들린 높이(px)] */
const WOBBLE = [[0, 0, 0], [0.2, 2.6, 7], [0.45, -2.2, 0], [0.68, 1.3, 0], [0.86, -0.6, 0], [1, 0, 0]]

/** 시작하고 t가 지났을 때 탁자의 모습. until에 끝났으면 하던 흔들림만 마저 한다 */
export const inviteAt = (t: number, until = Infinity) => {
  const from = TABLE_AT.find((s) => s <= until && t >= s && t < s + WOBBLE_MS)
  if (from === undefined) return { tilt: 0, lift: 0 }
  const k = (t - from) / WOBBLE_MS
  const e = k * k * (3 - 2 * k)
  const i = Math.max(1, WOBBLE.findIndex(([when]) => when >= e))
  const [a, b] = [WOBBLE[i - 1], WOBBLE[i]]
  const part = seg(e, a[0], b[0])
  return { tilt: mix(a[1], b[1], part), lift: mix(a[2], b[2], part) }
}
export type InviteLook = ReturnType<typeof inviteAt>
