// 내 책장(SCR-14): 두 줄로 꽂힌 책을 옆으로 밀어 본다. 미는 움직임과 칸에 멈추는 것은 브라우저의 기본 스크롤이 맡는다.
import type { ShelfBook } from '../../api/booksClient'
import { coverFor, insideOf, type ShelfEntry } from './books'
import type { Layer } from '../../screen-player/types'
import { FRESH_MS, SAME_SPOT_MS } from '../../screen-player/guide'
import { calm } from '../../screen-player/calm'
import { coverImages, makeCover } from '../../screen-player/cover'
import { SCREEN } from '../../figma/ids'
import { H, OUT, SPRING, W } from '../../screen-player/motion'
import type { View } from '../../screen-player/view'

/** 빈 책장(SCR-17) */
export const BARE_SHELF = SCREEN.bareShelf

// 자리는 Figma SCR-14에서 읽은 값(px). 책은 위, 아래 순서로 한 칸씩 채운다
const CLIP = { x: 18, y: 146, w: 1158, h: 670 }
const LEFT = 88 - CLIP.x
const ROWS = [164 - CLIP.y, 479.16 - CLIP.y]
const BOOK = { w: 255.76, h: 251.16 }
const PITCH = 299.76
/** 맨 끝까지 밀었을 때 마지막 책 오른쪽에 남는 여백 */
const END = 70

/** 책 띠의 너비. 6권까지는 한 화면이라 밀리지 않는다 */
export const shelfWidth = (count: number) => Math.max(CLIP.w, LEFT + (Math.ceil(count / 2) - 1) * PITCH + BOOK.w + END)

const HINT = ['shelf-hint-arrow', 'shelf-hint-finger']
/** 들어온 뒤, 그리고 가만히 있을 때 손가락 안내가 나오기까지와 안내의 길이(ms) */
const HINT_FIRST = 900
const HINT_AGAIN = 8000
const HINT_MS = 2500
/** 끄는 손이 이만큼(화면 px) 넘게 움직이면 누르기가 아니라 밀기다 */
const DRAG_START = 10
const SNAP_BACK = 600

// 책 꺼내기(SCR-48A~C): 눌린 책이 들리고, 가운데로 나와, 제목을 보여 준다. 한 번 더 누르면 바로, 누르지 않으면 잠시 뒤 저절로 펼쳐진다. 펼치는 것은 첫 장이 맡는다(storyBook.ts의 openPulled)
// Figma의 시간(0.12초, 0.45초)은 책이 튀어나오는 것처럼 빨라 보여서 늦췄다
const PRESS_MS = 150
/** 가운데로 나오는 평균 빠르기(px/ms). 먼 책은 그만큼 오래 걸려서, 어느 책이든 같은 빠르기로 나온다 */
const OUT_SPEED = 0.85
/** 천천히 떠올라 부드럽게 멈춘다 */
const GLIDE = 'cubic-bezier(.45,.05,.3,1)'
/** 제목을 보여 주며 누르기를 기다리는 시간(ms). 또 눌러야 하는 줄 모르는 아이도 멈춰 있지 않게, 지나면 저절로 펼친다 */
const TITLE_MS = 3000
/** 기다리는 동안 숨 쉬는 횟수. 저절로 펼칠 때 제 크기가 되도록 정수로 둔다 */
const BREATHS = 2
/** 눌린 책이 살짝 들어갔다 나오는 시간(ms). 그다음에 펼친다 */
const TAP_MS = 160
/** 가운데에 선 책의 자리(그림자 뺌)와, 꽂힌 책보다 커지는 배율 */
const CENTER = [370, 151, 454, 445.8]
const GROW = CENTER[2] / BOOK.w
/** 꽂힌 표지 그림의 자리와 크기. 책보다 큰 만큼은 그림자다 (app/play.css의 .kid-book > .kid-cover) */
const COVER = { x: -14, y: -8, w: 292, h: 286 }
const SPARKLE = 'shelf-sparkle'
const SPARKLES = [[753, 476, 55, 59], [444, 540, 41, 44]]
/** 가운데로 꺼낸 책의 표지 */
export const PULLED: Layer = { n: '꺼낸 책', id: 'pulled-book', x: CENTER[0] + COVER.x * GROW, y: CENTER[1] + COVER.y * GROW, w: COVER.w * GROW, h: COVER.h * GROW, b: CENTER }

/** 책 한 권에 드는 그림 파일. 서버의 그림은 책장이 뜬 뒤에 온다 */
const coverFiles = (book: ShelfEntry) => {
  const { tale, scene, drawing, spare } = coverFor(book)
  return coverImages(tale ?? (scene || drawing ? undefined : spare))
}
export const shelfImages = (books: readonly ShelfEntry[]) => [...books.flatMap(coverFiles), ...HINT, ...(books.some(insideOf) ? SPARKLES.map(() => SPARKLE) : [])]

/** 한 번 밀어 봤으면 다시 들어와도 안내하지 않는다 */
let swiped = false
/** 책을 꺼낼 때 밀려 있던 자리. 돌아오면 그대로 보여 준다. 다음 아이에게 남지 않게 플레이어가 갖고 있는다 */
export type ShelfSpot = { left: number | null }

const box = <K extends 'div' | 'button'>(tag: K, className: string, [left, top, width, height]: number[]): HTMLElementTagNameMap[K] => {
  const el = document.createElement(tag)
  el.className = className
  el.style.cssText = `left:${left}px;top:${top}px;width:${width}px;height:${height}px`
  return el
}

/** 꺼낸 책이 제목을 다 보여 주도록 속 장이 오지 않았을 때 띄우는 로딩창 (features/loading) */
export type Fetching = {
  /** 창을 띄운다. cover는 꺼낸 책의 표지, back은 뒤로를 눌렀을 때 하는 일이다. 돌려준 것을 부르면 책이 왔다고 말하고 창을 걷는다. 다 걷히면 true, 그 전에 닫혔으면 false */
  show(cover: Element, back: () => void): () => Promise<boolean>
  close(): void
  /** 책을 도로 꽂았다 */
  putBack(): void
}
const NONE: Fetching = { show: () => async () => true, close() {}, putBack() {} }
/** 가져오지 못한 책이 제자리로 돌아가는 시간(ms) */
const BACK_MS = 360

/** open은 책을 눌렀을 때, pulledOut은 꺼낸 책이 제목까지 보여 준 뒤에 부른다. 서버의 책은 꺼내는 동안 load로 속 장을 받고, 표지에 picture를 담는다 */
export function mountShelf(view: View, books: readonly ShelfEntry[], spot: ShelfSpot, open: (book: ShelfEntry) => void, pulledOut: () => void, load: (book: ShelfBook) => Promise<boolean> = async () => false, picture: (id: string) => string | undefined = () => undefined, fetching = NONE) {
  // 책의 귀퉁이를 두 번 누르고 돌아왔을 때, 그 자리의 책이 바로 나오지 않게 한다
  const pressableFrom = performance.now() + (spot.left === null ? FRESH_MS : SAME_SPOT_MS)
  const shelf = box('div', 'kid-shelf', [CLIP.x, CLIP.y, CLIP.w, CLIP.h])
  const track = box('div', 'kid-item', [0, 0, shelfWidth(books.length), CLIP.h])
  shelf.append(track)
  view.root.append(shelf)
  if (spot.left !== null) shelf.scrollLeft = spot.left
  spot.left = null
  const canSwipe = shelfWidth(books.length) > CLIP.w
  const slide = (left: number) => shelf.scrollTo({ left, behavior: calm ? 'auto' : 'smooth' })
  /** 직접 끌고 있는 동안. 민 뒤에 따라오는 click은 누르기로 치지 않는다 */
  let drag: { pointer: number; x: number; left: number } | null = null
  let dragged = false
  let stopHint = () => {}
  let pulling: ReturnType<typeof setTimeout> | undefined
  view.onDestroy.push(() => clearTimeout(pulling))

  /** 책을 가운데로 꺼낸다. 꽂혀 있던 자리는 비고 나머지는 어두워진다. coming은 속 장이 다 오면 풀린다. 못 받으면 false */
  const pull = (button: HTMLElement, x: number, y: number, coming?: Promise<boolean>) => {
    const L = PULLED
    const out = box('button', 'kid-item kid-hot kid-pulled', [L.x, L.y, L.w, L.h])
    out.type = 'button'
    out.setAttribute('aria-label', button.getAttribute('aria-label')!)
    const dim = box('div', 'kid-item kid-dim', [0, 0, W, H])
    const dx = CLIP.x + x - shelf.scrollLeft + BOOK.w / 2 - CENTER[0] - CENTER[2] / 2
    const dy = CLIP.y + y + BOOK.h / 2 - CENTER[1] - CENTER[3] / 2
    const from = (up: number, scale: number) => `translate(${dx}px,${dy - up}px) scale(${scale / GROW})`
    // 책은 나오면서 커지므로, 가장 멀리 움직이는 모서리로 거리를 잰다
    const grown = (1 - 1.08 / GROW) / 2
    const outMs = Math.hypot(Math.abs(dx) + CENTER[2] * grown, Math.abs(dy - 18) + CENTER[3] * grown) / OUT_SPEED
    stopHint()
    spot.left = shelf.scrollLeft
    button.classList.add('kid-hole')
    out.append(...button.childNodes)
    view.root.append(dim, out)
    // 빈자리에 초점이 남으면 키보드로 한 번 더 눌러도 펼쳐지지 않는다
    out.focus({ preventScroll: true })
    out.style.transformOrigin = `${CENTER[0] + CENTER[2] / 2 - L.x}px ${CENTER[1] + CENTER[3] / 2 - L.y}px`
    // 누르고 있던 모습(app/play.css의 .kid-book:active)에서 이어진다
    out.animate([{ transform: from(9, 1.045), easing: OUT }, { transform: from(18, 1.08), offset: PRESS_MS / (PRESS_MS + outMs), easing: GLIDE }, { transform: 'none' }], PRESS_MS + outMs)
    // 기다리는 동안 숨 쉬듯 살짝 커졌다가 돌아온다
    out.animate([1, 1.035, 1].map((scale) => ({ transform: `scale(${scale})`, easing: 'ease-in-out' })), { duration: TITLE_MS / BREATHS, iterations: BREATHS, delay: PRESS_MS + outMs })
    dim.animate([{ opacity: 0 }, { opacity: 1 }], { duration: outMs, easing: 'ease-out' })
    const stars = SPARKLES.map(([left, top, width, height], i) => {
      const star = box('div', 'kid-item', [left, top, width, height])
      star.style.pointerEvents = 'none'
      star.append(view.pic(SPARKLE))
      view.root.append(star)
      star.animate([{ transform: 'scale(0) rotate(-30deg)' }, { transform: 'none' }], { duration: 460, delay: PRESS_MS + outMs + i * 110, easing: SPRING, fill: 'backwards' })
      return star
    })
    let arrived = !coming
    let gone = false
    /** 책을 제자리에 도로 꽂는다 */
    const putBack = () => {
      if (gone || !shelf.isConnected) return
      gone = true
      out.onclick = null
      clearTimeout(pulling)
      fetching.close()
      for (const star of stars) star.remove()
      // 나오는 도중이면 있던 자리에서 돌아간다
      out.animate([{ transform: getComputedStyle(out).transform }, { transform: from(0, 1) }], { duration: BACK_MS, easing: GLIDE, fill: 'forwards' })
      dim.animate([{ opacity: getComputedStyle(dim).opacity }, { opacity: 0 }], { duration: BACK_MS, easing: 'ease-out', fill: 'forwards' })
      pulling = setTimeout(() => {
        button.append(...out.childNodes)
        button.classList.remove('kid-hole')
        out.remove()
        dim.remove()
        button.focus({ preventScroll: true })
        spot.left = null
        pulling = undefined
        fetching.putBack()
      }, BACK_MS)
    }
    /** 제목을 다 보여 줬다. 속 장이 왔으면 펼치고, 아직이면 로딩창에서 기다린다 */
    const spread = () => {
      if (arrived) return pulledOut()
      out.onclick = null
      const done = fetching.show(out.querySelector('.kid-cover')!, putBack)
      void coming!.then(async (ok) => { if (ok && !gone && (await done()) && !gone) pulledOut() })
    }
    void coming?.then((ok) => {
      arrived = ok
      if (!ok) putBack()
    })
    pulling = setTimeout(spread, PRESS_MS + outMs + TITLE_MS)
    // 나오는 도중에 누른 것은 세지 않는다. 책을 두 번 톡톡 눌러도 제목을 보고 넘어간다
    const opensFrom = performance.now() + PRESS_MS + outMs
    out.onclick = () => {
      if (performance.now() < opensFrom) return
      out.onclick = null
      clearTimeout(pulling)
      out.animate([{ transform: getComputedStyle(out).transform }, { transform: 'scale(.96)' }, { transform: 'none' }], { duration: TAP_MS, easing: 'ease-out' })
      pulling = setTimeout(spread, TAP_MS)
    }
  }

  books.forEach((book, i) => {
    const x = LEFT + (i >> 1) * PITCH
    const button = box('button', 'kid-book kid-hot', [x, ROWS[i % 2], BOOK.w, BOOK.h])
    button.type = 'button'
    const cover = coverFor(book, typeof book === 'string' ? undefined : picture(book.id))
    if (typeof book !== 'string') button.dataset.book = book.id
    button.setAttribute('aria-label', cover.title)
    button.append(makeCover(view.pic, cover))
    button.onclick = () => {
      if (pulling || dragged || performance.now() < pressableFrom) return
      // 잘려 보이는 책은 열지 않고 다 보이게 민다
      if (x < shelf.scrollLeft - 1) slide(x - LEFT)
      else if (x + BOOK.w > shelf.scrollLeft + CLIP.w + 1) slide(Math.ceil((x + BOOK.w - CLIP.w) / PITCH) * PITCH)
      else {
        open(book)
        if (insideOf(book)) pull(button, x, ROWS[i % 2], typeof book === 'string' ? undefined : load(book))
      }
    }
    track.append(button)
  })

  // 더 밀 곳이 없는 쪽으로 밀면 브라우저가 뒤로·앞으로 가 버린다. overscroll-behavior로는 막히지 않아 여기서 막는다.
  // 손을 떼지 않고 방향을 바꾸면 바로 따라오게, 처음 댄 곳이 아니라 바로 앞의 자리와 견준다
  let touchX = 0
  shelf.addEventListener('touchstart', (e) => { touchX = e.touches[0].clientX }, { passive: true })
  shelf.addEventListener('touchmove', (e) => {
    const way = touchX - e.touches[0].clientX
    touchX = e.touches[0].clientX
    const stuck = way < 0 ? shelf.scrollLeft <= 0 : shelf.scrollLeft >= shelf.scrollWidth - shelf.clientWidth - 1
    if (way && stuck && e.cancelable) e.preventDefault()
  }, { passive: false })
  if (!canSwipe) return () => shelf.remove()

  // ---- 손가락 안내: 들어오면 한 번, 가만히 있으면 한 번 더 ----
  const hint = box('div', 'kid-item kid-shelf-hint', [1020, 407, 129, 121])
  hint.append(...HINT.map(view.pic))
  let shown = 0
  let timer: ReturnType<typeof setTimeout> | undefined
  const hide = () => {
    clearTimeout(timer)
    hint.remove()
    track.classList.remove('kid-shelf-peek')
  }
  const plan = (wait: number) => {
    hide()
    if (swiped || shown >= 2) return
    timer = setTimeout(() => {
      shown++
      view.root.append(hint)
      track.classList.add('kid-shelf-peek')
      timer = setTimeout(plan, HINT_MS, HINT_AGAIN)
    }, wait)
  }
  stopHint = hide
  plan(HINT_FIRST)

  // ---- 밀기: 손가락과 트랙패드는 브라우저가 맡는다. 마우스로 끌 때와, 태블릿을 쥔 손이 닿아 있어
  // 브라우저가 밀어 주지 않는 두 번째 손가락만 여기서 맡는다 ----
  let snapTimer: ReturnType<typeof setTimeout> | undefined
  const onMove = (e: PointerEvent) => {
    if (!drag || e.pointerId !== drag.pointer || (!dragged && Math.abs(e.clientX - drag.x) < DRAG_START)) return
    dragged = true
    shelf.style.scrollSnapType = 'none'
    shelf.scrollLeft = drag.left - (e.clientX - drag.x) / (shelf.getBoundingClientRect().width / CLIP.w || 1)
  }
  const onUp = (e: PointerEvent) => {
    if (!drag || e.pointerId !== drag.pointer) return
    if (dragged) {
      const way = Math.sign(shelf.scrollLeft - drag.left)
      slide(Math.round(shelf.scrollLeft / PITCH + way * 0.3) * PITCH)
      snapTimer = setTimeout(() => { shelf.style.scrollSnapType = '' }, SNAP_BACK)
      // 손을 뗄 때 곧바로 따라오는 click만 막는다. 계속 막으면 다음에 키보드로 누른 책이 열리지 않는다
      setTimeout(() => { dragged = false })
    }
    drag = null
  }
  shelf.addEventListener('pointerdown', (e) => {
    plan(HINT_AGAIN)
    dragged = false
    if (e.pointerType === 'mouse' ? e.button : e.isPrimary) return
    clearTimeout(snapTimer)
    drag = { pointer: e.pointerId, x: e.clientX, left: shelf.scrollLeft }
  })
  // 두 번째 손가락이 닿으면 브라우저가 확대하려고 가져가지 않게 한다
  shelf.addEventListener('touchstart', (e) => { if (e.touches.length > 1 && e.cancelable) e.preventDefault() }, { passive: false })
  shelf.addEventListener('scroll', () => {
    swiped = true
    hide()
  })
  window.addEventListener('pointermove', onMove)
  window.addEventListener('pointerup', onUp)
  window.addEventListener('pointercancel', onUp)
  const clear = () => {
    shelf.remove()
    hide()
    clearTimeout(snapTimer)
    window.removeEventListener('pointermove', onMove)
    window.removeEventListener('pointerup', onUp)
    window.removeEventListener('pointercancel', onUp)
  }
  view.onDestroy.push(clear)
  return clear
}
