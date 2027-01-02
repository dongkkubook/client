// 종이 인형의 움직임: AI가 줄마다 고른 이름(MOVES)을 시각마다의 자세로 바꾼다. 그림이 무엇이든 통째로 움직인다. three.js를 모르는 셈이다.
import { arc, mix, part, settle, spring } from '../math'

export const MOVES = ['appear', 'go', 'hop', 'dance', 'fly', 'roll', 'shake', 'grow', 'shrink', 'bump', 'fall', 'hide', 'surprise', 'leave', 'stay'] as const
export type Move = (typeof MOVES)[number]
export const isMove = (name: string): name is Move => (MOVES as readonly string[]).includes(name)

/** 줄과 줄 사이에 남는 모습. x는 발끝, size는 처음 크기의 몇 배인지 */
export type Standing = { x: number; size: number; gone?: boolean; hidden?: boolean }
/** 제자리에서 벗어난 만큼. turn은 발끝을, spin은 그림 가운데를 축으로 돈 정도(시계 방향, 도), wide·tall은 가로세로로 늘인 정도 */
export type Offset = { dx: number; dy: number; turn: number; spin: number; wide: number; tall: number; seen: number }

/** 움직이는 시간(초) */
const LONG: Record<Move, number> = { appear: 0.7, go: 1.3, hop: 1, dance: 1.9, fly: 2.2, roll: 1.2, shake: 0.9, grow: 0.9, shrink: 0.9, bump: 1, fall: 1.7, hide: 0.7, surprise: 0.8, leave: 1.3, stay: 0.5 }
export const lengthOf = (move: Move) => LONG[move]

const [LEFT, RIGHT] = [150, 1044]
/** 가는 쪽. 오른쪽 끝에 가까우면 왼쪽으로 간다 */
const wayOf = (x: number) => (x > 740 ? -1 : 1)
const within = (x: number) => Math.max(LEFT, Math.min(RIGHT, x))

/** 그 움직임을 마친 뒤의 모습 */
export function after(was: Standing, move: Move): Standing {
  const now = move === 'leave' ? { ...was } : { ...was, gone: false, hidden: false }
  if (move === 'go') now.x = within(was.x + 250 * wayOf(was.x))
  if (move === 'roll') now.x = within(was.x + 220 * wayOf(was.x))
  if (move === 'grow') now.size = Math.min(1.7, was.size * 1.35)
  if (move === 'shrink') now.size = Math.max(0.5, was.size * 0.7)
  if (move === 'hide') now.hidden = true
  if (move === 'leave') now.gone = true
  return now
}

const REST: Offset = { dx: 0, dy: 0, turn: 0, spin: 0, wide: 1, tall: 1, seen: 1 }
/** 떨어져 바닥에 닿을 때 납작해졌다 돌아온다. k는 닿은 뒤로 0~1 */
const squash = (k: number, much = 0.14) => ({ wide: 1 + much * arc(k), tall: 1 - much * arc(k) })
const hopAt = (k: number, high: number) => ({ dy: -high * arc(part(k, 0, 0.55)), ...squash(part(k, 0.55, 0.45)) })

/** 움직이기 시작한 뒤로 k(0~1)만큼 지난 자세 */
export function offsetAt(move: Move, k: number, was: Standing): Offset {
  const way = wayOf(was.x)
  if (k >= 1) return REST
  switch (move) {
    case 'appear': return was.gone ? { ...REST, tall: Math.max(0.02, spring(k, 5, 9)), seen: part(k, 0, 0.1) } : { ...REST, ...hopAt(k, 36) }
    case 'go': return { ...REST, dy: -12 * Math.abs(Math.sin(k * Math.PI * 4)), turn: 4 * Math.sin(k * Math.PI * 4) }
    case 'hop': return k < 0.6 ? { ...REST, ...hopAt(k / 0.6, 95) } : { ...REST, ...hopAt((k - 0.6) / 0.4, 48) }
    case 'dance': return { ...REST, turn: 12 * Math.sin(k * Math.PI * 6), dy: -20 * Math.abs(Math.sin(k * Math.PI * 6)), wide: k > 0.4 && k < 0.6 ? Math.cos((k - 0.4) * Math.PI * 10) : 1 }
    case 'fly': return { ...REST, dx: 34 * Math.sin(k * Math.PI * 2), dy: -230 * Math.sin(Math.min(1, k * 1.05) * Math.PI) ** 0.7, turn: 7 * Math.sin(k * Math.PI * 4) }
    case 'roll': return { ...REST, spin: 360 * way * (k * k * (3 - 2 * k)) }
    case 'shake': return { ...REST, dx: 11 * Math.sin(k * Math.PI * 14) * (1 - k), turn: 2.5 * Math.sin(k * Math.PI * 11) * (1 - k) }
    case 'grow': case 'shrink': return { ...REST, turn: 3 * Math.sin(k * Math.PI * 6) * (1 - k) }
    case 'bump': return { ...REST, dx: way * (k < 0.35 ? 80 * (k / 0.35) ** 2 : 80 * (1 - settle(part(k, 0.35, 0.65)))), wide: 1 - 0.24 * arc(part(k, 0.28, 0.22)), turn: -way * 10 * arc(part(k, 0.35, 0.5)) }
    case 'fall': {
      const down = k < 0.22 ? (k / 0.22) ** 2 : k < 0.68 ? 1 : 1 - settle(part(k, 0.68, 0.32))
      // 발끝을 축으로 누우면 반쪽이 땅 아래로 가므로 그만큼 올린다
      return { ...REST, turn: way * 84 * down, dy: -84 * down }
    }
    case 'hide': return { ...REST }
    case 'surprise': return { ...REST, ...hopAt(Math.min(1, k * 1.6), 62), wide: 1 + 0.1 * arc(part(k, 0, 0.4)) }
    case 'leave': return { ...REST, dy: -46 * Math.abs(Math.sin(k * Math.PI * 3)), turn: 5 * Math.sin(k * Math.PI * 3) }
    case 'stay': return { ...REST, dy: -8 * arc(k) }
  }
}

/** 그 시각(초)의 발끝, 크기, 보이는 정도. 움직임이 끝나면 숨을 쉬듯 가만히 있다. breath는 인물마다 다른 숨의 어긋남 */
export function poseAt(seconds: number, { was, now, move, wait = 0, breath = 0 }: { was: Standing; now: Standing; move?: Move; wait?: number; breath?: number }) {
  const long = move ? LONG[move] : 0
  const k = move ? part(seconds, wait, long) : 1
  const glide = k * k * (3 - 2 * k)
  const off = move ? offsetAt(move, k, was) : REST
  const calm = Math.sin((seconds + breath) * 2.1)
  // 무대를 나갈 때는 가까운 쪽 밖으로 간다
  const out = now.gone ? (was.x > 597 ? 1400 : -210) : now.x
  const seen = now.hidden ? mix(was.hidden ? 0.3 : 1, 0.3, glide) : now.gone ? (move === 'leave' ? 1 - part(k, 0.85, 0.15) : 0) : off.seen * (was.hidden ? mix(0.3, 1, glide) : 1)
  return {
    x: mix(was.x, out, move === 'leave' ? k * k : glide) + off.dx,
    lift: off.dy + (now.hidden ? 24 * glide : 0),
    turn: off.turn + (k >= 1 ? 0.8 * Math.sin((seconds + breath) * 1.3) : 0),
    spin: off.spin,
    size: move === 'grow' || move === 'shrink' ? mix(was.size, now.size, settle(k)) : now.size,
    wide: off.wide * (k >= 1 ? 1 - calm * 0.008 : 1),
    tall: off.tall * (k >= 1 ? 1 + calm * 0.012 : 1),
    seen: k <= 0 && move === 'appear' && was.gone ? 0 : seen,
  }
}
