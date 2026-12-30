// 빈 책장에서 첫 책을 누르고 홈에 왔을 때의 안내: 이젤과 탁자가 번갈아 흔들리고 안내 친구가 그쪽으로 돌아선다.
// three.js를 모르는 순수한 셈이라 시험으로 지킨다. 시간은 모두 ms.
import { mix, seg } from '../math'

/** 아무것도 누르지 않으면 이때 저절로 밝아진다 */
export const INVITE_MS = 4200
/** 밝아지는 시간 */
export const INVITE_FADE = 420

/** 한 번 흔들리는 시간 */
export const WOBBLE_MS = 950
const TURN_MS = 420
const EASEL_AT = [500, 2350]
const TABLE_AT = [1250, 3100]
/** 돌아서는 때와 보는 쪽 (-1 이젤, 1 탁자. 탁자 쪽이 평소 모습) */
const TURNS = [[350, -1], [1150, 1], [2250, -1], [3000, 1]]

/** [시점, 기운 각도(도, 왼쪽이 +), 들린 높이(px)] */
const WOBBLE = [[0, 0, 0], [0.2, 2.6, 7], [0.45, -2.2, 0], [0.68, 1.3, 0], [0.86, -0.6, 0], [1, 0, 0]]
/** [시점, 가로 크기, 세로 크기, 들린 높이(px)]. 종이 인형이 뒤집히듯 폴짝 돌아선다 */
const TURN = [[0, -1, 1, 0], [0.45, 0.55, 1, 16], [0.78, 1.05, 0.95, 0], [1, 1, 1, 0]]

/** 시점이 맨 앞에 적힌 표에서 t(0~1)일 때의 값 */
const at = (table: number[][], t: number) => {
  const i = Math.max(1, table.findIndex(([when]) => when >= t))
  const [a, b] = [table[i - 1], table[i]]
  return a.slice(1).map((v, n) => mix(v, b[n + 1], seg(t, a[0], b[0])))
}

const wobble = (starts: number[], t: number, until: number) => {
  const from = starts.find((s) => s <= until && t >= s && t < s + WOBBLE_MS)
  if (from === undefined) return { tilt: 0, lift: 0 }
  const k = (t - from) / WOBBLE_MS
  const [tilt, lift] = at(WOBBLE, k * k * (3 - 2 * k))
  return { tilt, lift }
}

const turn = (t: number, until: number) => {
  const turns = TURNS.filter(([s]) => s <= until)
  // 이젤을 보다가 끝나면 평소 모습으로 돌아선다
  const last = turns.at(-1)
  if (last && last[1] < 0) turns.push([Math.max(until, last[0] + TURN_MS), 1])
  const now = turns.filter(([s]) => t >= s).at(-1)
  if (!now) return { x: 1, y: 1, lift: 0 }
  const k = seg(t, now[0], now[0] + TURN_MS)
  const [x, y, lift] = at(TURN, 1 - (1 - k) ** 2)
  return { x: x * now[1], y, lift }
}

/** 시작하고 t가 지났을 때의 모습. until에 끝났으면 하던 움직임만 마저 한다 */
export const inviteAt = (t: number, until = Infinity) => ({
  easel: wobble(EASEL_AT, t, until),
  table: wobble(TABLE_AT, t, until),
  friend: turn(t, until),
})
export type InviteLook = ReturnType<typeof inviteAt>
