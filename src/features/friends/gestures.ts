// 내 친구: 고른 친구를 누르면 춤이나 폴짝을 한다. 무엇을 할지는 친구의 말(talk.ts)을 따른다. 하던 움직임이 끝나기 전에 누른 것은 세지 않는다.
import { OUT } from '../../screen-player/motion'
import type { Item } from '../../screen-player/view'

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

const memory = new WeakMap<Item, { order: Gesture[]; count: number; now: Animation }>()

/** 아직 하던 움직임을 하는 중인지 */
export const isMoving = (o: Item) => memory.get(o)?.now.playState === 'running'

/** 따로 정하지 않았을 때의 차례. 목록이 바뀌면 처음부터 세므로 하나만 만들어 둔다 */
const TURNS = [HOP, DANCE]

/** order의 다음 차례 움직임을 한다. order가 바뀌면 처음부터 한다 */
export function respond(o: Item, order = TURNS) {
  if (isMoving(o)) return
  const was = memory.get(o)
  const count = was?.order === order ? was.count : 0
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
  memory.set(o, { order, count: count + 1, now })
}

const ONCE = { hop: [HOP], dance: [DANCE] }
/** 말풍선(bubble)이 머리에 붙어 함께 뛰고 들썩인다. 글이 기울거나 눌리지는 않는다 */
export function respondWith(o: Item, bubble: Item | undefined, how: keyof typeof ONCE) {
  if (isMoving(o)) return
  const order = ONCE[how]
  respond(o, order)
  const [{ ms, poses }] = order
  bubble?.g.animate(poses.map(({ at, x = 0, y = 0, e = 'ease-in-out' }) => ({ offset: at, easing: e, transform: `translate(${x}px,${y}px)` })), ms)
}

/** 누르면 움직이는 곳인지 */
export const isChosenFriend = (name: string) => name.startsWith('고른 친구 / ')
