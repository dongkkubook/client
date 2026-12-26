// 내 친구: 고른 친구를 누를 때마다 춤과 폴짝을 번갈아 한다. 무엇이 먼저인지는 친구의 말(friendTalk.ts)을 따른다. 하던 움직임이 끝나기 전에 누른 것은 세지 않는다.
import { OUT } from '../motion'
import type { Item } from '../view'

type Pose = { at: number; x?: number; y?: number; r?: number; sx?: number; sy?: number; e?: string }
export type Gesture = { ms: number; poses: Pose[] }

/** 움츠렸다 뛰어오르고, 내려앉으며 한 번 눌렸다 펴진다 */
export const HOP: Gesture = {
  ms: 640,
  poses: [
    { at: 0, e: 'ease-out' },
    { at: 0.16, sx: 1.05, sy: 0.93, e: OUT },
    { at: 0.46, y: -40, sx: 0.98, sy: 1.03, e: 'cubic-bezier(.5,0,.8,.5)' },
    { at: 0.74, sx: 1.05, sy: 0.94, e: 'ease-out' },
    { at: 1 },
  ],
}
/** 왼쪽 오른쪽으로 두 번씩 들썩인다 */
export const DANCE: Gesture = {
  ms: 1000,
  poses: [
    { at: 0 },
    { at: 0.16, x: -12, y: -8, r: -5 },
    { at: 0.4, x: 12, y: -8, r: 5 },
    { at: 0.62, x: -10, y: -8, r: -4 },
    { at: 0.82, x: 8, y: -5, r: 3 },
    { at: 1 },
  ],
}

const memory = new WeakMap<Item, { count: number; now: Animation }>()

export function respond(o: Item, order = [HOP, DANCE]) {
  const was = memory.get(o)
  if (was?.now.playState === 'running') return
  const count = was?.count ?? 0
  const { ms, poses } = order[count % order.length]
  const now = o.g.animate(
    poses.map(({ at, x = 0, y = 0, r = 0, sx = 1, sy = 1, e = 'ease-in-out' }) => ({
      offset: at,
      easing: e,
      transformOrigin: '50% 96%',
      transform: `translate(${x}px,${y}px) rotate(${r}deg) scale(${sx},${sy})`,
    })),
    ms,
  )
  memory.set(o, { count: count + 1, now })
}

/** 누르면 움직이는 곳인지 */
export const isChosenFriend = (name: string) => name.startsWith('고른 친구 / ')
