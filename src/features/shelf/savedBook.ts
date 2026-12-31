// 장면마다 한 장씩 넘겨 보는 책: 책장에서 꺼낸 책과 막 완성한 책. 화면은 완성 책의 첫 장과 둘째 장을 쓰고, 셋째 장부터는 둘째 장에 글과 그림만 바꿔 담는다.
import { readBook, type BookPage, type ShelfBook } from '../../api/booksClient'
import type { Keep } from '../../api/offline'
import { pageOf, PAGES, readingOf } from '../../figma/pages'
import type { ScreenDef } from '../../screen-player/types'
import { BOOK_SLOT, type Leaf, SHELF } from './bookScreens'

/** 이만큼(ms) 기다리면 가져오는 중이라고 알린다 */
const LATE_MS = 800
const [FIRST_READ, SECOND_READ, MINE] = PAGES
const SECOND = readingOf(SECOND_READ)
/** 다음 장을 누르면 가는 화면. 뒤의 셋은 마지막 장에서만 간다 */
const AHEAD = [SECOND, readingOf(MINE), BOOK_SLOT, SHELF]
const markOf = ({ scene }: BookPage) => `~page:${scene.id}`

/** keep은 인터넷이 끊기면 구름을 띄우고 될 때까지 다시 하는 것이다. made는 막 완성한 책의 장들. 책장에서 꺼낸 책이 있으면 그 책을 보여 준다 */
export function createSavedBook(toast: (text: string) => void, keep: Keep, made: () => BookPage[] = () => [], read = readBook) {
  let request: AbortController | undefined
  let pulled: BookPage[] = []
  const pages = () => (pulled.length ? pulled : made())
  /** 보이는 장과 가려는 장. 그림을 기다리는 동안 또 눌러도 한 장만 넘어간다 */
  let at = 0
  let to = 0
  /** 보이는 장의 몇째 글인지. 다 읽었으면 글 수와 같다 */
  let line = 0
  let cur = ''

  const close = () => {
    request?.abort()
    pulled = []
    at = to = line = 0
  }

  return {
    /** 책을 받아 온다. 못 받았거나 그사이 책장을 떠났으면 false */
    async open({ id }: ShelfBook): Promise<boolean> {
      close()
      const { signal } = (request = new AbortController())
      const late = setTimeout(() => { if (!signal.aborted) toast('책을 가져오고 있어요!') }, LATE_MS)
      try {
        const got = await keep(() => read(id, signal), signal)
        if (signal.aborted) return false
        pulled = got
        return true
      } catch {
        if (!signal.aborted) toast('이 책은 펼칠 수 없어요')
        return false
      } finally {
        clearTimeout(late)
      }
    },
    /** 완성 책의 연결은 두 장짜리다. 장 수에 맞게 갈 화면을 바꾼다. tapped는 눌러서 가는지 */
    route(next: string, from: string | null, tapped = false): string {
      if (!pages().length || !from || pageOf(from) < 0) return next
      // 같은 장의 다음 글이다. 다 읽으면 귀퉁이가 나온다. 말풍선을 눌렀으면 첫 글부터 다시 읽는다
      if (next === from || readingOf(next) === from) {
        to = at
        line = tapped ? 0 : line + 1
        return tapped || line < (pages()[at]?.scene.lines.length ?? 0) ? from : next
      }
      if (AHEAD.includes(next)) {
        to = at + 1
        return to < pages().length ? SECOND : next === SECOND ? SHELF : next
      } else if (next === FIRST_READ || next === SECOND_READ) {
        to = at - 1
        return to ? SECOND_READ : FIRST_READ
      }
      return next
    },
    /** 화면이 바뀐다 */
    entered(id: string) {
      if (pageOf(id) < 0) close()
      else if (at !== to) [at, line] = [to, 0]
      cur = id
    },
    /** 다음에 갈 수 있는 화면들. 다음 장의 그림을 미리 만드는 데 쓴다 */
    ahead: (ids: string[]) => (pageOf(cur) >= 0 && at + 1 < pages().length ? ids.map((id) => (AHEAD.includes(id) ? SECOND : id)) : ids),
    /** 그 화면에 담을 장. 책의 장이 아니면 null */
    now(id: string): Leaf | null {
      // 아직 넘기지 않았으면, 읽는 화면은 다음 장이다
      const n = to === at && id === SECOND && cur !== SECOND ? at + 1 : to
      const page = pageOf(id) < 0 ? undefined : pages()[n]
      return page ? { at: n, text: page.scene.lines[n === at ? Math.min(line, page.scene.lines.length - 1) : 0], mark: markOf(page) } : null
    },
    /** 지금 읽어 줄 글. 다 읽었거나 책의 장이 아니면 null */
    line(id: string) {
      const scene = pageOf(id) < 0 ? undefined : pages()[at]?.scene
      return scene && line < scene.lines.length ? { scene, page: line } : null
    },
    /** 막 완성한 책의 표지 뒤 카드에는 첫 장면을, "우리가 그렸어요" 장에는 마지막으로 답한 장면을 담는다 */
    stills: (def: ScreenDef): ScreenDef => {
      const [card, last] = [made()[0], made().filter(({ scene }) => scene.question).at(-1)]
      return { ...def, layers: def.layers.map((L) => {
        const page = L.k?.startsWith('pe703dacf30') ? card : L.k?.startsWith('p30cf561ad0') ? last : undefined
        return page ? { ...L, k: L.k + markOf(page) } : L
      }) }
    },
    /** 그림 이름에 적힌 장 */
    pageIn: (key: string) => pages().find((page) => key.endsWith(markOf(page))),
    dispose: close,
  }
}
