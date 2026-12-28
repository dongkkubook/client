// 이야기 고르기(SCR-12): 책을 고르면 그 책만 제자리에서 커지고 초록 테두리와 체크가 붙는다.
// Figma의 고른 책은 커진 책·테두리·체크가 그림 한 장이라, 작은 책 그림과 겹쳐 바꾸면 두 책이 어긋나 흐려 보인다.
// 그래서 작은 책 그림을 그대로 키우고, 고른 그림에서는 테두리(책 뒤)와 체크(책 앞)만 오려 붙인다.
import type { Layer } from '../../../../screen-player/types'
import { calm } from '../../../../screen-player/calm'
import { OUT, SPRING } from '../../../../screen-player/motion'
import type { Item, View } from '../../../../screen-player/view'

/** 작은 책 그림 → 고른 책 그림 */
export const PICKED_ART: Record<string, string> = { pf217b53ad5: 'p2276072828', pbad67a96c1: 'pf5aa806083', paff3921a51: 'pa0dc32075a' }
const SMALL_ART = Object.fromEntries(Object.entries(PICKED_ART).map(([small, big]) => [big, small]))

// 두 그림을 겹쳐 잰 값(px). 책 그림을 다시 뽑으면 여기도 고친다
const SMALL = { w: 341, h: 336 }
const BIG = { w: 396, h: 405 }
/** 고른 그림이 작은 그림보다 왼쪽·위로 나온 만큼 */
const OUTSET = { x: 26, y: 74 }
/** 고른 그림 안에서 책이 놓인 자리와, 작은 책보다 커진 배율 */
const INSET = { x: -0.25, y: 16.75 }
export const GROW = 352 / 304
/** 고른 그림에서 체크의 가운데와 반지름 */
const CHECK = { x: 353.5, y: 38.5, r: 37.5 }
export const PICKED = `translate(${INSET.x - OUTSET.x}px, ${INSET.y - OUTSET.y}px) scale(${GROW.toFixed(5)})`

// 걸리는 시간과 늦추는 시간(ms)
const GROW_MS = 420
const SHRINK_MS = 260
const FRAME_AT = 90
const CHECK_AT = 170
const FADE_MS = 120

/** 그 화면에 책이 있으면 더 있어야 하는 그림. 고른 그림은 테두리와 체크에 한 장씩 쓴다 */
export const bookImages = (layers: Layer[]) =>
  layers.flatMap(({ k = '' }) => {
    const small = SMALL_ART[k] ?? k
    const big = PICKED_ART[small]
    return big ? [small, big, big] : []
  })

type Parts = { grow: HTMLElement; frame: HTMLElement; check: HTMLElement }
const isPicked = (L: Layer) => !!SMALL_ART[L.k ?? '']

/** 지금 보이는 모습에서 이어서 바꾼다. 하던 움직임을 끊어도 튀지 않는다 */
function turn(el: HTMLElement, name: 'transform' | 'opacity', to: string, timing: KeyframeAnimationOptions | null) {
  const from = getComputedStyle(el)[name]
  for (const a of el.getAnimations?.() ?? []) if (a.id === name) a.cancel()
  el.style[name] = to
  if (timing && from !== to) el.animate([{ [name]: from || to }, { [name]: to }], { ...timing, id: name, fill: 'backwards' })
}

function show({ grow, frame, check }: Parts, picked: boolean, moves: boolean) {
  const go = moves && !calm
  turn(grow, 'transform', picked ? PICKED : 'none', go ? { duration: picked ? GROW_MS : SHRINK_MS, easing: picked ? SPRING : OUT } : null)
  for (const [el, delay, from] of [[frame, FRAME_AT, 0.93], [check, CHECK_AT, 0.2]] as const) {
    turn(el, 'opacity', picked ? '1' : '0', go ? { duration: picked ? 60 : FADE_MS, delay: picked ? delay : 0, easing: 'linear' } : null)
    // 붙을 때만 톡 커진다. 떨어질 때는 그대로 흐려진다
    if (picked && go) el.animate([{ transform: `scale(${from})` }, { transform: 'none' }], { duration: GROW_MS, delay, easing: SPRING, fill: 'backwards' })
  }
}

const part = (parent: HTMLElement, css: string) => {
  const el = document.createElement('div')
  el.className = 'kid-item'
  el.style.cssText = css
  parent.append(el)
  return el
}

/** 책 층을 "커지는 책 + 테두리 + 체크"로 바꿔 끼운다. 층의 겉(g)은 골라도 늘 작은 책의 자리에 있다 */
function build(o: Item, pic: View['pic']) {
  const { L, g } = o
  const picked = isPicked(L)
  const small = picked ? SMALL_ART[L.k!] : L.k!
  const big = PICKED_ART[small]
  const { x, y } = picked ? OUTSET : { x: 0, y: 0 }
  Object.assign(g.style, { left: `${L.x + x}px`, top: `${L.y + y}px`, width: `${SMALL.w}px`, height: `${SMALL.h}px` })
  g.replaceChildren()

  const grow = part(g, 'inset:0;transform-origin:0 0')
  // 고른 그림을 작은 책에 맞춰 줄여 둔다. 책과 함께 커지면 Figma의 자리와 크기가 된다
  const fit = `left:${-INSET.x / GROW}px;top:${-INSET.y / GROW}px;width:${BIG.w}px;height:${BIG.h}px;transform-origin:0 0;transform:scale(${1 / GROW})`
  const at = `${CHECK.x}px ${CHECK.y}px`
  const frame = part(part(grow, fit), 'inset:0')
  // 체크에 가린 테두리 모서리는 그림에 없다. 체크가 붙기 전에 비어 보이지 않게 같은 색을 깔아 둔다
  part(frame, 'left:318px;top:28px;width:53px;height:78px;border-radius:0 13px 0 0;background:#3c8a40')
  part(frame, `inset:0;mask-image:radial-gradient(circle at ${at},transparent ${CHECK.r}px,#000 ${CHECK.r + 0.5}px)`).append(pic(big))
  o.i = pic(small)
  part(grow, 'inset:0').append(o.i)
  const check = part(part(grow, fit), `inset:0;transform-origin:${at};clip-path:circle(${CHECK.r}px at ${at})`)
  check.append(pic(big))

  const parts = { grow, frame, check }
  o.change = (next) => show(parts, isPicked(next), true)
  show(parts, picked, false)
}

/** 화면에 책이 있으면 고를 수 있는 책으로 만든다. 이미 만든 책은 그대로 둔다 */
export function makeBooks(view: View) {
  for (const o of view.items) if (!o.change && bookImages([o.L]).length) build(o, view.pic)
}
