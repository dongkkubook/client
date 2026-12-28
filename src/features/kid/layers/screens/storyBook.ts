// 완성 책(SCR-08)의 움직임: 표지가 열리고, 귀퉁이를 누르거나 끌면 종이가 넘어가고, 책을 끌어다 책장에 꽂는다.
// 어느 화면으로 갈지는 길잡이가 정한다. 여기서는 끈 것을 누른 것으로 바꿔 주고, 바뀌는 모습만 그린다.
import { isCorner } from '../../data/storyBook'
import type { Layer } from '../../../../screen-player/types'
import { kindOf } from '../../../../screen-player/kind'
import { H, OUT, SPRING, W } from '../../../../screen-player/motion'
import type { Item, View } from '../../../../screen-player/view'

const MINE = '내 책'
const SPREAD = '펼친 책'
const SLOT = '책이 들어갈 자리'

// 걸리는 시간(ms)
const TURN_MS = 620
const OPEN_MS = 760
/** 책장에서 꺼낸 책이 펼쳐지는 시간 (SCR-48D·E). Figma의 0.55초는 넘어가는 표지가 잘 보이지 않아 늦췄다 */
const PULLED_MS = 800
const LAND_MS = 560
/** 펼친 책 그림에서 책등(두 쪽 사이)의 x, 그리고 표지 테두리의 두께(px) */
const SPINE = 320
const EDGE = 16
/** 표지 그림에서 종이가 실제로 있는 자리: 책 상자(b)에서 왼쪽, 위, 너비, 높이의 비율. 책장의 표지와 SCR-08A의 표지가 같다 */
const PAPER = [0.02, 0.04, 0.97, 0.963]

/** 넘어가는 종이와 바뀐 뒤의 책에 한 장씩 쓴다 */
export const spreadImages = (layers: Layer[]) => layers.flatMap((L) => (L.n === SPREAD ? [L.k!, L.k!] : []))

/** 책의 한쪽만 남긴다. edge만큼 표지 테두리도 뺀다 */
const half = (left: boolean, edge = 0) => (left ? `inset(${edge}px calc(100% - ${SPINE}px) ${edge}px ${edge}px)` : `inset(${edge}px ${edge}px ${edge}px ${SPINE}px)`)

/** 책등을 축으로 종이 한 장을 넘긴다. 앞면은 넘기기 전에, 뒷면은 넘긴 뒤에 보인다 */
function turnLeaf(g: HTMLElement, front: HTMLElement, back: HTMLElement, toLeft: boolean, duration: number) {
  const leaf = document.createElement('div')
  leaf.className = 'kid-leaf'
  back.style.transform = 'rotateY(180deg)'
  leaf.append(front, back)
  g.classList.add('kid-spread')
  g.append(leaf)
  const timing = { duration, easing: 'cubic-bezier(.45,.05,.35,1)', fill: 'forwards' as const }
  front.animate([{ filter: 'none' }, { filter: 'brightness(.7)' }], timing)
  back.animate([{ filter: 'brightness(.7)' }, { filter: 'none' }], timing)
  return leaf.animate([{ transform: 'none' }, { transform: `rotateY(${toLeft ? -180 : 180}deg)` }], timing).finished.catch(() => {}).then(() => leaf.remove())
}

/** 넘긴 뒤의 그림을 아래에 깔고, 넘기기 전 그림은 종이가 덮는 쪽만 남겼다가 치운다 */
function turnPage(o: Item, was: Layer, pic: View['pic']) {
  const next = o.L
  const ahead = (next.page ?? 0) > (was.page ?? 0)
  const old = o.i
  // 빠르게 거듭 넘기면 앞에서 넘기던 종이가 남아 있다
  for (const el of [...o.g.children]) if (el !== old) el.remove()
  o.i = pic(next.k!)
  o.g.prepend(o.i)
  old.style.clipPath = half(ahead)
  const [front, back] = [pic(was.k!), pic(next.k!)]
  front.style.clipPath = half(!ahead, EDGE)
  back.style.clipPath = half(ahead, EDGE)
  void turnLeaf(o.g, front, back, ahead, TURN_MS).then(() => old.remove())
}

/** 표지가 책등을 축으로 열리며, 책이 첫 장의 자리로 옮겨 간다 */
function openCover(cover: Layer, spread: Item, pic: View['pic'], duration = OPEN_MS, front: HTMLElement = pic(cover.k!)) {
  const [bx, by, bw, bh] = cover.b!
  // 상자에 맞추면 속 장이 표지의 왼쪽과 위로 삐져나온다
  const [x, y, w, h] = [bx + bw * PAPER[0], by + bh * PAPER[1], bw * PAPER[2], bh * PAPER[3]]
  const { L, g, i } = spread
  // 표지가 오른쪽 쪽을 꼭 덮은 채 시작한다
  const [sx, sy] = [w / (L.w - SPINE), h / L.h]
  front.style.cssText = `left:${SPINE - (x - cover.x) / sx}px;top:${-(y - cover.y) / sy}px;width:${cover.w / sx}px;height:${cover.h / sy}px`
  const back = pic(L.k!)
  back.style.clipPath = half(true)
  i.style.clipPath = half(false)
  spread.m.stop()
  g.animate([{ transformOrigin: `${SPINE}px 0`, transform: `translate(${x - L.x - SPINE}px,${y - L.y}px) scale(${sx},${sy})` }, { transformOrigin: `${SPINE}px 0`, transform: 'none' }], { duration, easing: OUT })
  void turnLeaf(g, front, back, true, duration).then(() => { i.style.clipPath = '' })
}

/** 책장에서 꺼낸 책(cover)이 그 자리에서 펼쳐진다. 책은 비치지 않게 두고 배경만 책장 위에 나타난다. 내레이션은 다 펼쳐진 뒤에 올라온다 */
export function openPulled(view: View, cover: Layer, out?: HTMLElement | null) {
  let face: HTMLElement | undefined
  // 서버의 책은 표지 그림이 따로 없어, 꺼낸 책의 모습을 그대로 넘긴다
  if (!cover.k && out) {
    face = document.createElement('div')
    face.className = 'kid-saved-book'
    face.append(...out.childNodes)
  }
  openCover(cover, view.named(SPREAD)!, view.pic, PULLED_MS, face)
  for (const o of view.items) {
    const kind = kindOf(o.L)
    if (kind === 'still') o.m.fade(o, 0)
    else if (kind === 'bubble') {
      o.m.stop()
      o.m.rise(o, PULLED_MS)
    }
  }
}

/** 책이 빈자리로 쏙 들어가고, 옆 책이 통통 튄다 */
function land(o: Item, was: Layer, view: View) {
  const { L, i: old } = o
  o.m.stop()
  o.change = undefined
  o.i = view.pic(L.k!)
  o.g.prepend(o.i)
  Object.assign(o.g.style, rectOf(L), { transition: '' })
  old.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 160, delay: 60, fill: 'both' }).finished.then(() => old.remove(), () => old.remove())
  const from = `translate(${was.x + was.w / 2 - L.x - L.w / 2}px,${was.y + was.h / 2 - L.y - L.h / 2}px) scale(${was.w / L.w})`
  o.g.animate([{ transform: from, easing: OUT }, { transform: 'translateY(-16px) scale(1.05)', offset: 0.55, easing: 'ease-in' }, { transform: 'scale(.96)', offset: 0.8, easing: 'ease-out' }, { transform: 'none' }], LAND_MS)
  for (const { L: { n }, g } of view.items) {
    if (n === MINE || !n.endsWith(' 책')) continue
    g.animate([0, -14, 0, -5, 0].map((y) => ({ transform: `translateY(${y}px)`, easing: 'ease-in-out' })), { duration: 520, delay: LAND_MS * 0.72 })
  }
}

const rectOf = (L: Layer) => ({ left: `${L.x}px`, top: `${L.y}px`, width: `${L.w}px`, height: `${L.h}px` })

/** 책이 있는 화면이면 바뀔 때의 움직임을 건다. 이미 건 것은 그대로 둔다 */
export function bindBook(view: View) {
  const slot = view.named(SLOT)
  for (const o of view.items) {
    if (isCorner(o.L)) o.g.style.transformOrigin = o.L.n.startsWith('앞') ? '0 100%' : '100% 100%'
    if (o.change || o.leave) continue
    let was = o.L
    if (o.L.n === SPREAD) o.change = (L) => {
      if (L.page !== was.page) turnPage(o, was, view.pic)
      was = L
    }
    else if (o.L.n === MINE && slot) {
      o.m.sway(o)
      o.change = () => land(o, dragged.get(o) ?? was, view)
    } else if (o.L.n === MINE && view.named('종이 빛줄기')) o.leave = () => {
      const spread = view.named(SPREAD)
      // 새 층이 나타나는 움직임이 걸린 다음에 책을 연다
      if (spread) queueMicrotask(() => openCover(o.L, spread, view.pic))
      o.g.remove()
    }
  }
}

/** 끌고 있는 책의 지금 자리 */
const dragged = new WeakMap<Item, Layer>()
/** 이만큼(화면 px) 움직이면 누르기가 아니라 끌기다 */
const DRAG_START = 10
/** 귀퉁이를 이만큼(px) 끌면 넘어간다. 브라우저는 15px쯤 움직이면 누르기로 보지 않으므로, 그보다 짧아야 살짝 민 것도 놓치지 않는다 */
const PULL = 12
/** 책 가운데가 빈자리 가운데에서 이만큼(px) 안이면 꽂힌다. 여기서부터 꽂힐 크기로 작아진다 */
const NEAR = 190
/** 꽂힌 책의 크기 ÷ 들고 있는 책의 크기 */
const SHRINK = 256 / 359

/** 귀퉁이와 책을 끄는 것을 누르기로 바꿔 준다 */
export function bindBookDrag(stage: HTMLElement, named: (name: string) => Item | undefined) {
  let drag: { button: HTMLElement; name: string; pointer: number; x: number; y: number; scale: number; moved: boolean; book?: Item } | null = null
  /** 끈 뒤에 브라우저가 보내는 click은 누르기로 치지 않는다 */
  let swallow = false

  const middle = (L: Layer): [number, number] => [L.x + L.w / 2, L.y + L.h / 2]
  const putBack = (o: Item) => {
    const at = dragged.get(o)
    dragged.delete(o)
    Object.assign(o.g.style, rectOf(o.L), { transition: '' })
    if (at) o.g.animate([rectOf(at), rectOf(o.L)], { duration: 460, easing: SPRING })
    named(SLOT)?.g.classList.remove('kid-glow')
    const hint = named('손가락 안내')
    if (hint) hint.g.style.visibility = ''
  }
  const distance = (L: Layer) => {
    const [[x, y], [sx, sy]] = [middle(L), middle(named(SLOT)!.L)]
    return Math.hypot(x - sx, y - sy)
  }

  const onDown = (e: PointerEvent) => {
    const button = e.target instanceof Element ? e.target.closest<HTMLElement>('[data-hot]') : null
    const name = button?.getAttribute('aria-label') ?? ''
    const book = name === MINE && named(SLOT) ? named(MINE) : undefined
    if (!button || drag || e.button || !(book || isCorner({ n: name }))) return
    drag = { button, name, pointer: e.pointerId, x: e.clientX, y: e.clientY, scale: stage.getBoundingClientRect().width / W || 1, moved: false, book }
  }
  const onMove = (e: PointerEvent) => {
    if (!drag || e.pointerId !== drag.pointer) return
    const [dx, dy] = [(e.clientX - drag.x) / drag.scale, (e.clientY - drag.y) / drag.scale]
    const { book } = drag
    if (!book) {
      // 다음 장은 왼쪽으로, 앞 장은 오른쪽으로 끈다
      if ((drag.name.startsWith('앞') ? dx : -dx) < PULL) return
      drag.button.click()
      swallow = true
      drag = null
      return
    }
    const slot = named(SLOT)
    if (named(MINE) !== book || !slot) { drag = null; return }
    if (!drag.moved) {
      if (Math.hypot(dx, dy) * drag.scale < DRAG_START) return
      drag.moved = true
      Object.assign(book.g.style, { zIndex: '99', transition: 'none' })
      slot.g.classList.add('kid-glow')
      const hint = named('손가락 안내')
      if (hint) hint.g.style.visibility = 'hidden'
    }
    const [hx, hy] = middle(book.L)
    const [x, y] = [Math.min(W, Math.max(0, hx + dx)), Math.min(H, Math.max(0, hy + dy))]
    const far = distance({ ...book.L, x: x - book.L.w / 2, y: y - book.L.h / 2 })
    const size = 1 - (1 - SHRINK) * Math.min(1, Math.max(0, (NEAR - far) / (NEAR / 2)))
    const [w, h] = [book.L.w * size, book.L.h * size]
    const now = { ...book.L, x: x - w / 2, y: y - h / 2, w, h }
    dragged.set(book, now)
    Object.assign(book.g.style, rectOf(now))
  }
  const onUp = (e: PointerEvent) => {
    if (swallow) setTimeout(() => { swallow = false })
    if (!drag || e.pointerId !== drag.pointer) return
    const { book, moved, button } = drag
    drag = null
    if (!book || !moved) return
    const at = dragged.get(book)
    if (e.type === 'pointerup' && named(SLOT) && at && distance(at) < NEAR) button.click()
    swallow = true
    setTimeout(() => { swallow = false })
    // 꽂히지 않았으면 있던 자리로 돌아온다
    if (named(SLOT) && named(MINE) === book) putBack(book)
  }
  // 브라우저가 보낸 click과 input.ts가 대신 누른 click(detail 1)을 함께 막는다. 여기서 부른 button.click()은 detail이 0이다
  const onClick = (e: MouseEvent) => { if (swallow && (e.isTrusted || e.detail)) e.stopPropagation() }

  stage.addEventListener('pointerdown', onDown)
  stage.addEventListener('click', onClick, true)
  window.addEventListener('pointermove', onMove)
  window.addEventListener('pointerup', onUp)
  window.addEventListener('pointercancel', onUp)
  return () => {
    stage.removeEventListener('pointerdown', onDown)
    stage.removeEventListener('click', onClick, true)
    window.removeEventListener('pointermove', onMove)
    window.removeEventListener('pointerup', onUp)
    window.removeEventListener('pointercancel', onUp)
  }
}
