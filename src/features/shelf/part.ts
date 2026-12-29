// 책장 담당: 내 책장에 책을 꽂고, 꺼낸 책을 펼치고, 책장을 넘긴다. 화면 바꾸는 쪽(screen-player)이 시키는 대로 한다.
import type { ShelfBook } from '../../api/booksClient'
import { showPicture } from '../../screen-player/cover'
import type { Desk, ScreenPart } from '../../screen-player/part'
import type { Layer } from '../../screen-player/types'
import type { View } from '../../screen-player/view'
import { FIRST, isNewOnly, SHELF } from './bookScreens'
import { insideOf, type ShelfEntry } from './books'
import { bindBook, bindBookDrag, openPulled, spreadImages } from './pageTurn'
import { BARE_SHELF, mountShelf, PULLED, shelfImages, type Fetching, type ShelfSpot } from './shelf'

/** 책장을 보는 동안 만들어진 표지 그림이 나타나는 시간(ms) */
const PICTURE_MS = 400

/** 표지 주소는 읽을 때마다 바뀌므로, 책장이 달라졌는지는 책과 제목으로만 본다 */
const shelfKey = (books: readonly ShelfEntry[]) => JSON.stringify(books.map((book) => (typeof book === 'string' ? book : [book.id, book.title])))

export type ShelfPartOptions = {
  /** 내 책장에 꽂힌 책 */
  books: () => readonly ShelfEntry[]
  /** 책장의 책을 눌렀다 */
  openBook: (book: ShelfEntry) => void
  /** 서버의 책을 받아 온다. 펼칠 수 있으면 true */
  loadBook?: (book: ShelfBook) => Promise<boolean>
  /** 제목을 다 보여 줬는데도 책이 오지 않으면 띄우는 로딩창 */
  fetching?: Omit<Fetching, 'putBack'>
  /** 이야기의 장면으로 만든 표지 그림. 아직 만들지 않았으면 undefined */
  picture?: (id: string) => string | undefined
  /** 책장이 비면 돌아갈 화면 */
  home: string
  /** 홈 화면인지. 홈에 가면 꺼낸 책을 내려놓는다 */
  isHome: (id: string) => boolean
}

export function createShelfPart(desk: Desk, { books, openBook, loadBook, fetching, picture, home, isHome }: ShelfPartOptions) {
  /** 떠 있는 책장에 꽂힌 책과, 그 책장을 치우는 함수 */
  let shelved = ''
  let clearShelf = () => {}
  const spot: ShelfSpot = { left: null }
  /** 책장에서 꺼내 읽고 있는 책의 표지. 꺼내는 동안부터 책장이나 홈으로 돌아갈 때까지 있다 */
  let pulled: Layer | undefined
  /** 이번에 펼칠 표지와, 앞 화면(책장)에 꺼내 놓은 책 */
  let opening: { cover: Layer; out: HTMLElement } | undefined
  const unbindDrag = bindBookDrag(desk.root.parentElement ?? desk.root, (name) => desk.view()?.named(name))

  const putBooks = (at: View) => {
    shelved = shelfKey(books())
    clearShelf = mountShelf(at, books(), spot, (book) => {
      openBook(book)
      if (!insideOf(book)) return
      pulled = PULLED
      if (typeof book === 'string') void desk.images.ensure(desk.needs(FIRST))
    }, () => desk.go(FIRST), loadBook && (async (book) => {
      // 첫 장의 그림까지 와야 바로 펼쳐진다
      if (!(await loadBook(book))) return false
      await desk.images.ensure(desk.needs(FIRST))
      return true
    }), picture, fetching && {
      ...fetching,
      // 로딩창에서 홈으로 가면 책을 받던 일도 끊겨 여기로 온다. 그때는 홈이 다 나타난 뒤에 엔진이 걷는다
      close: () => { if (desk.id() === SHELF) fetching.close() },
      putBack: () => {
        pulled = undefined
        sync()
      },
    })
  }
  /** 책장에서 꺼낸 책이 펼쳐지는 때. 배경이 같아도 이어 그리지 않고, 새 화면 위에서 책을 연다 */
  const pulls = (from: string | null, next: string) => from === SHELF && next === FIRST && !!pulled

  const sync = () => {
    const [id, view] = [desk.id(), desk.view()]
    if (id === BARE_SHELF && books().length) return desk.go(SHELF)
    if (id !== SHELF || !view || pulled || shelved === shelfKey(books())) return
    if (!books().length) return desk.go(home)
    clearShelf()
    putBooks(view)
  }

  return {
    images: (layers, id) => [...spreadImages(layers), ...(id === SHELF ? shelfImages(books()) : [])],
    skips: (id) => !!pulled && isNewOnly(id),
    enter(next, from) {
      // 펼칠 표지는 내려놓기 전에 챙긴다
      opening = pulls(from, next) ? { cover: pulled!, out: desk.view()!.root.querySelector<HTMLElement>('.kid-pulled')! } : undefined
      if (next === SHELF || isHome(next)) pulled = undefined
    },
    alone: (next, from) => pulls(from, next),
    // 내 책장은 빈 책장과 배경이 같아도 새로 띄운다. 이어 쓰면 배경의 층 번호가 책을 덮는다
    redraws: ({ next }) => next === SHELF,
    attach(view, id, fresh) {
      if (fresh && id === SHELF) putBooks(view)
      bindBook(view)
      if (!fresh || !opening) return
      opening.out.remove()
      openPulled(view, opening.cover, opening.out)
    },
    // 꺼낸 책은 책장 위에서 펼쳐지므로 새 화면이 흐려지며 나타나지 않는다
    appear: () => (opening ? { whole: true } : undefined),
    shuts: () => desk.id() === SHELF && !!pulled,
    dispose: unbindDrag,
    /** 책장에서 꺼내 읽고 있는 책의 표지 */
    pulled: () => pulled,
    /** 꽂혀 있는 책의 표지 그림이 다 만들어졌다 */
    pictured(id: string, url: string) {
      const cover = desk.view()?.root.querySelector<HTMLElement>(`[data-book="${id}"] > .kid-cover`)
      if (cover) showPicture(cover, url, PICTURE_MS)
    },
    /** 책장 화면이 떠 있을 때 책 목록이 달라졌으면 다시 그리고, 비었으면 홈으로 돌아간다. 빈 책장에 책이 도착하면 내 책장으로 간다 */
    sync,
  } satisfies ScreenPart & { pulled(): Layer | undefined; pictured(id: string, url: string): void; sync(): void }
}
