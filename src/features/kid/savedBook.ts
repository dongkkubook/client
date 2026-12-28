// 방금 완성하거나 책장에서 꺼낸 서버의 책. 화면은 완성 책의 첫 장과 둘째 장을 쓰고, 셋째 장부터는 둘째 장에 글과 그림만 바꿔 담는다.
import { readBook, type BookPage, type ShelfBook } from '../../api/booksClient'
import { BOOK_COVER, BOOK_SLOT, FIRST, isNewOnly, type Leaf, pageOf, PAGES, readingOf, SHELF } from './data/storyBook'
import { OFFLINE, passing } from './liveStory'

/** 이만큼(ms) 기다리면 가져오는 중이라고 알린다 */
const LATE_MS = 800
const [FIRST_READ, SECOND_READ] = PAGES
const IN_SHELF = '685:18918'
const SECOND = readingOf(SECOND_READ)

export function createSavedBook(toast: (text: string) => void, read = readBook) {
  let request: AbortController | undefined
  let pages: BookPage[] = []
  let end = SHELF
  /** 보이는 장과 가려는 장. 그림을 기다리는 동안 또 눌러도 한 장만 넘어간다 */
  let at = 0
  let to = 0

  const close = () => {
    request?.abort()
    end = SHELF
    pages = []
    at = to = 0
  }

  return {
    completed(got: BookPage[], hasDrawing = false) {
      close()
      end = hasDrawing ? readingOf(PAGES[2]) : BOOK_SLOT
      pages = got
    },
    /** 책을 받아 온다. 못 받았거나 그사이 책장을 떠났으면 false */
    async open({ id }: ShelfBook): Promise<boolean> {
      close()
      const { signal } = (request = new AbortController())
      const late = setTimeout(() => { if (!signal.aborted) toast('책을 가져오고 있어요!') }, LATE_MS)
      try {
        const got = await read(id, signal)
        if (signal.aborted) return false
        pages = got
        return true
      } catch (error) {
        if (!signal.aborted) toast(passing(error) ? OFFLINE : '이 책은 펼칠 수 없어요')
        return false
      } finally {
        clearTimeout(late)
      }
    },
    /** 완성 책의 연결은 두 장짜리다. 장 수에 맞게 갈 화면을 바꾼다 */
    route(next: string, from: string | null): string {
      if (next === FIRST) to = 0
      if (from === PAGES[2]) {
        if (next === SECOND_READ && pages.length) {
          to = pages.length - 1
          return to ? SECOND_READ : FIRST_READ
        }
        return next
      }
      if (!pages.length || !from || pageOf(from) < 0) return next
      // 다 읽어 귀퉁이가 나올 때는 같은 장이다
      if (readingOf(next) === from) to = at
      else if (next === SECOND || next === SHELF || isNewOnly(next)) {
        to = at + 1
        return to < pages.length ? SECOND : end
      } else if (next === FIRST_READ) {
        to = at - 1
        return to ? SECOND_READ : FIRST_READ
      }
      return next
    },
    /** 화면이 바뀐다 */
    entered(id: string) {
      if (id === BOOK_COVER || id === BOOK_SLOT || id === IN_SHELF) return
      if (pageOf(id) < 0) close()
      else at = to
    },
    now: (): Leaf | null => (pages[to] ? { at: to, ...pages[to] } : null),
    dispose: close,
  }
}
