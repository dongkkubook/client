// 책장에서 꺼낸 서버의 책. 화면은 완성 책의 첫 장과 둘째 장을 쓰고, 셋째 장부터는 둘째 장에 글과 그림만 바꿔 담는다.
import { readBook, type BookPage, type ShelfBook } from '../../api/booksClient'
import { OFFLINE, passing } from '../../api/offline'
import { ApiError } from '../../api/request'
import { pageOf, PAGES, readingOf } from '../../figma/pages'
import { type Leaf, SHELF } from './bookScreens'

const [FIRST_READ, SECOND_READ] = PAGES
const SECOND = readingOf(SECOND_READ)

export function createSavedBook(toast: (text: string) => void, read = readBook) {
  let request: AbortController | undefined
  let pages: BookPage[] = []
  /** 보이는 장과 가려는 장. 그림을 기다리는 동안 또 눌러도 한 장만 넘어간다 */
  let at = 0
  let to = 0

  const close = () => {
    request?.abort()
    pages = []
    at = to = 0
  }

  /** 늦을 뿐이면(TIMEOUT) 올 때까지 다시 부른다. 그동안 로딩창이 떠 있다 */
  const fetchBook = async (id: string, signal: AbortSignal): Promise<BookPage[]> => {
    for (;;) {
      try {
        return await read(id, signal)
      } catch (error) {
        if (signal.aborted || !(error instanceof ApiError) || error.code !== 'TIMEOUT') throw error
      }
    }
  }

  return {
    /** 책을 받아 온다. 못 받았거나 그사이 책장을 떠났으면 false */
    async open({ id }: ShelfBook): Promise<boolean> {
      close()
      const { signal } = (request = new AbortController())
      try {
        const got = await fetchBook(id, signal)
        if (signal.aborted) return false
        pages = got
        return true
      } catch (error) {
        if (!signal.aborted) toast(passing(error) ? OFFLINE : '이 책은 펼칠 수 없어요')
        return false
      }
    },
    /** 완성 책의 연결은 두 장짜리다. 장 수에 맞게 갈 화면을 바꾼다 */
    route(next: string, from: string | null): string {
      if (!pages.length || !from || pageOf(from) < 0) return next
      // 다 읽어 귀퉁이가 나올 때는 같은 장이다
      if (readingOf(next) === from) to = at
      else if (next === SECOND || next === SHELF) {
        to = at + 1
        return to < pages.length ? SECOND : SHELF
      } else if (next === FIRST_READ) {
        to = at - 1
        return to ? SECOND_READ : FIRST_READ
      }
      return next
    },
    /** 화면이 바뀐다 */
    entered(id: string) {
      if (pageOf(id) < 0) close()
      else at = to
    },
    /** 가져오던 책을 그만 받는다 */
    close,
    now: (): Leaf | null => (pages[to] ? { at: to, ...pages[to] } : null),
    dispose: close,
  }
}
