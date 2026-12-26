// 내 책장(SCR-14): 두 줄로 꽂힌 책을 옆으로 밀어 본다. 미는 움직임과 칸에 멈추는 것은 브라우저의 기본 스크롤이 맡는다.
import { HOME_BASE } from '../../data'
import { COVERS, type Book, type ShelfEntry } from '../../data/myBooks'
import { FRESH_MS } from '../../flow/guide'
import { calm } from '../calm'
import type { View } from '../view'

export const SHELF = '685:17483'
/** 빈 책장(SCR-17) */
export const BARE_SHELF = '685:19100'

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

const isDemoBook = (book: ShelfEntry): book is Book => typeof book === 'string'
export const shelfImages = (books: readonly ShelfEntry[]) => [...books.filter(isDemoBook).map((book) => `shelf-cover-${book}`), ...HINT]

/** 한 번 밀어 봤으면 다시 들어와도 안내하지 않는다 */
let swiped = false

const box = <K extends 'div' | 'button'>(tag: K, className: string, [left, top, width, height]: number[]): HTMLElementTagNameMap[K] => {
  const el = document.createElement(tag)
  el.className = className
  el.style.cssText = `left:${left}px;top:${top}px;width:${width}px;height:${height}px`
  return el
}

export function mountShelf(view: View, books: readonly ShelfEntry[], open: (title: string) => void) {
  const pressableFrom = performance.now() + FRESH_MS
  const shelf = box('div', 'kid-shelf', [CLIP.x, CLIP.y, CLIP.w, CLIP.h])
  const track = box('div', 'kid-item', [0, 0, shelfWidth(books.length), CLIP.h])
  shelf.append(track)
  view.root.append(shelf)
  const canSwipe = shelfWidth(books.length) > CLIP.w
  const slide = (left: number) => shelf.scrollTo({ left, behavior: calm ? 'auto' : 'smooth' })
  /** 직접 끌고 있는 동안. 민 뒤에 따라오는 click은 누르기로 치지 않는다 */
  let drag: { pointer: number; x: number; left: number } | null = null
  let dragged = false

  books.forEach((book, i) => {
    const x = LEFT + (i >> 1) * PITCH
    const button = box('button', 'kid-book kid-hot', [x, ROWS[i % 2], BOOK.w, BOOK.h])
    button.type = 'button'
    const title = isDemoBook(book) ? COVERS[book] : book.title
    button.setAttribute('aria-label', title)
    const cover = isDemoBook(book) ? view.pic(`shelf-cover-${book}`) : document.createElement('img')
    if (!isDemoBook(book)) {
      cover.alt = ''
      cover.referrerPolicy = 'no-referrer'
      const fallback = `${HOME_BASE}cover.webp`
      cover.src = book.cover || book.cutout || fallback
      cover.onerror = () => {
        cover.onerror = null
        cover.src = fallback
      }
    }
    cover.draggable = false
    button.append(cover)
    if (!isDemoBook(book)) {
      button.classList.add('kid-saved-book')
      const label = document.createElement('span')
      label.textContent = title
      button.append(label)
    }
    button.onclick = () => {
      if (dragged || performance.now() < pressableFrom) return
      // 잘려 보이는 책은 열지 않고 다 보이게 민다
      if (x < shelf.scrollLeft - 1) slide(x - LEFT)
      else if (x + BOOK.w > shelf.scrollLeft + CLIP.w + 1) slide(Math.ceil((x + BOOK.w - CLIP.w) / PITCH) * PITCH)
      else open(title)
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
