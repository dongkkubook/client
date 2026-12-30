// 친구 바꾸기의 움직임: 누른 액자가 흔들리며 내려오고, 새 친구의 액자가 올라가 걸린 뒤 좌우로 흔들리다 멈춘다. "좋아!"를 누르면 내려온 액자는 아래로 치워지고, 벽의 액자 셋이 그대로 커지며 내 친구 화면이 된다.
import { calm } from '../../screen-player/calm'
import { isFriend, kindOf } from '../../screen-player/kind'
import type { Layer } from '../../screen-player/types'
import type { Item, View } from '../../screen-player/view'
import { respond } from './gestures'
import { friendScreen, isBubble, isFrame, slotOf, SLOTS, TAG_DROP } from './picks'
import { FRAME, isDown, SIZE, WALL } from './swap'
import { WELCOME } from './talk'

const EACH = [0, 1, 2]
/** 내려놓은 액자는 살짝 기울인다. 벽에 걸리지 않았다는 표시다 */
const TILT = 3
const tiltOf = (L: Layer) => (isDown(L) ? (L.id === 'swap-new' ? -TILT : TILT) : 0)
const at = (x: number, y: number, r: number) => `translate(${x}px, ${y}px) rotate(${r}deg)`

/** 액자를 옮기는 시간과, 벽에 닿는 때(비율) */
const LIFT = 1150
const LAND = 0.6
const LOWER = 800
/** 올라가는 액자와 내려오는 액자가 겹치지 않게 서로 다른 쪽으로 돌아간다(px) */
const ASIDE = 150

const moving = new WeakMap<Item, Animation>()
const run = (o: Item, frames: Keyframe[], duration: number) => moving.set(o, o.g.animate(frames, { duration, easing: 'ease-in-out' }))

/** 지금 보이는 자리에서 이어 움직인다. 움직이는 도중에 또 눌러도 튀지 않는다 */
function carry(o: Item, was: Layer, L: Layer) {
  const running = moving.get(o)
  let [x, y, r] = [was.x - L.x, was.y - L.y, tiltOf(was)]
  if (running?.playState === 'running') {
    const now = new DOMMatrixReadOnly(getComputedStyle(o.g).transform)
    ;[x, y, r] = [x + now.e, y + now.f, (Math.atan2(now.b, now.a) * 180) / Math.PI]
  }
  running?.cancel()
  Object.assign(o.g.style, { left: `${L.x}px`, top: `${L.y}px`, transform: at(0, 0, tiltOf(L)) })
  if (calm) return
  const from = { transform: at(x, y, r) }
  const end = { transform: at(0, 0, tiltOf(L)) }
  if (isDown(L)) {
    const side = x / 2 - ASIDE
    run(o, [from, { transform: at(x, y - 6, r - 5), offset: 0.12 }, { transform: at(x, y - 6, r + 5), offset: 0.24 }, { transform: at(side, y * 0.45, -9), offset: 0.6 }, { transform: at(0, 10, tiltOf(L) + 3), offset: 0.88 }, end], LOWER)
  } else {
    // 옆 액자로 옮길 때는 아래로 조금 내려갔다 올라간다
    const [side, dip] = y ? [x / 2 + ASIDE, y * 0.5] : [x / 2, 70]
    run(o, [from, { transform: at(side, dip, 8), offset: LAND * 0.55 }, { transform: at(0, 0, 9), offset: LAND }, { transform: at(0, 0, -6), offset: 0.72 }, { transform: at(0, 0, 3.5), offset: 0.83 }, { transform: at(0, 0, -1.5), offset: 0.92 }, end], LIFT)
  }
}

/** 내려온 액자가 먼저 치워지고(ms), 벽의 액자가 커지고, 진짜 화면에 자리를 넘긴다 */
const [WAIT, GROW, HAND] = [200, 480, 260]
const remove = (o: Item, frames: Keyframe[], options: KeyframeAnimationOptions) => {
  const gone = () => o.g.remove()
  o.g.animate(frames, { ...options, fill: 'both' }).finished.then(gone, gone)
}
/** 아직 옮겨지는 중이면 지금 보이는 모습. "좋아!"를 서둘러 눌러도 그 자리에서 이어져 튀지 않는다 */
const midway = (o: Item) => (moving.get(o)?.playState === 'running' ? getComputedStyle(o.g) : null)
/** 살짝 들렸다가 화면 아래로 내려간다 */
const sink = (o: Item) => {
  const now = midway(o)
  const from = now ? [{ transform: now.transform }] : [{ transform: at(0, 0, TILT) }, { transform: at(0, -14, TILT + 1), offset: 0.22 }]
  remove(o, [...from, { transform: at(16, 400, 12) }], { duration: 600, easing: 'ease-in' })
}
/** 벽의 slot 자리에 있던 것이 내 친구의 큰 액자 자리로 커진다 */
const grow = (o: Item, slot: number, z: number) => {
  const { x, y } = o.L
  const big = `translate(${SLOTS[slot] + (x - WALL[slot].x) / SIZE - x}px, ${207 + (y - WALL[slot].y) / SIZE - y}px) scale(${1 / SIZE})`
  // 기준점이 왼쪽 위로 바뀌므로, 보이던 모습을 새 기준점에 맞춰 적는다
  const now = midway(o)
  const [ox, oy] = now?.transformOrigin.split(' ') ?? []
  const from = now ? `translate(${ox}, ${oy}) ${now.transform} translate(-${ox}, -${oy})` : 'none'
  Object.assign(o.g.style, { transformOrigin: '0 0', zIndex: String(z) })
  // 내 친구의 이름표는 조금 더 아래에 있다. 이름표와 끈은 나무 액자보다 먼저 놓인 조각이다
  const tags = [...o.g.querySelectorAll('.kid-item')].slice(0, o.L.parts?.findIndex(isFrame) ?? 0)
  for (const el of tags) el.animate([{ transform: 'none' }, { transform: `translateY(${TAG_DROP * SIZE}px)` }], { delay: WAIT, duration: GROW, easing: 'cubic-bezier(.4,0,.2,1)', fill: 'both' })
  const [delay, ms] = now ? [0, WAIT + GROW] : [WAIT, GROW]
  const [grown, handed] = [ms / (ms + HAND), 1 - 0.06 * (GROW + HAND) / (ms + HAND)]
  remove(o, [{ transform: from, opacity: 1, easing: 'cubic-bezier(.4,0,.2,1)' }, { transform: big, opacity: 1, offset: grown }, { transform: big, opacity: 1, offset: handed }, { transform: big, opacity: 0 }], { delay, duration: ms + HAND })
}

const known = new WeakSet<Item>()
/** 벽의 액자가 내 친구의 큰 액자로 넘어가는 중인 화면과, 새 친구의 자리 */
const handing = new WeakMap<View, number>()

/** 화면을 이어 그리기 전과 후에 부른다. next는 곧 보일(이미 보이는) 화면 */
export function swapFrames(view: View, next: string) {
  const frames = view.items.filter(({ L }) => L.n.startsWith(FRAME))
  const slot = EACH.find((one) => next === friendScreen(3, one))
  const wall = frames.filter(({ L }) => !isDown(L)).sort((a, b) => a.L.x - b.L.x)
  if (slot !== undefined && wall.length) {
    handing.set(view, slot)
    for (const o of view.items) {
      const at = wall.indexOf(o)
      if (at >= 0) o.leave = () => grow(o, at, 101)
      else if (frames.includes(o)) o.leave = () => sink(o)
      else if (o.L.n.startsWith('초록 고름 테두리')) o.leave = () => grow(o, slot, 100)
      else if (o.L.n.startsWith('고름 표시')) o.leave = () => grow(o, slot, 102)
      else if (kindOf(o.L) === 'hint') {
        // 손가락은 액자를 가로질러 가지 않고, 다 커진 뒤에 새 자리에서 나타난다
        o.change = (L) => {
          o.change = undefined
          Object.assign(o.g.style, { left: `${L.x}px`, top: `${L.y}px`, width: `${L.w}px`, height: `${L.h}px` })
          if (!calm) o.g.animate([{ opacity: 0 }, { opacity: 0, offset: 0.85 }, { opacity: 1 }], WAIT + GROW + HAND + 700)
        }
      }
    }
    return
  }
  welcome(view)
  for (const o of frames) {
    if (!known.has(o)) {
      known.add(o)
      Object.assign(o.g.style, { transformOrigin: '50% 3%', transform: at(0, 0, tiltOf(o.L)) })
    }
    const was = o.L
    o.change = (L) => {
      if (was.x !== L.x || was.y !== L.y) carry(o, was, L)
    }
  }
}

/** 커지는 액자가 다 온 다음에 진짜 화면이 나타나, 액자가 두 겹으로 보이지 않는다. 그리고 새 친구가 폴짝 뛴다 */
function welcome(view: View) {
  const slot = handing.get(view)
  if (slot === undefined) return
  handing.delete(view)
  for (const o of view.items) {
    if (o.kept) continue
    const mine = isBubble(o.L)
    if (mine || /^(fade|mark)$/.test(kindOf(o.L))) {
      o.m.stop()
      // 나타나기 전에 다른 친구를 고르면 보이지 않은 채 치워진다
      o.late = true
      if (mine) o.m.pop(o, WAIT + GROW + HAND)
      else o.m.fade(o, WAIT + GROW)
    }
    // 그 사이에 다른 친구를 고르면 작아지므로 뛰지 않는다
    const { w } = o.L
    if (!calm && isFriend(o.L) && slotOf(o.L) === slot) setTimeout(() => { if (o.g.isConnected && o.L.w === w) respond(o, WELCOME.order) }, WAIT + GROW + HAND)
  }
}
