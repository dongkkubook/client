import { expect, test } from 'vitest'
import type { BookPage } from '../../api/booksClient'
import type { Scene } from '../../api/storyClient'
import { PAGES, readingOf } from '../../figma/pages'
import { BOOK_COVER, BOOK_SLOT, FIRST } from './bookScreens'
import { createSavedBook } from './savedBook'

const pages = ['a', 'b', 'c'].map((id): BookPage => ({ scene: { id, lines: [id] } as Scene, drawing: null }))
const [first, second, mine] = PAGES

test('막 완성한 책은 장 수만큼 넘어간 뒤 "우리가 그렸어요"로 가고, 거기서 앞으로 오면 마지막 장이다', () => {
  let made: BookPage[] = []
  const book = createSavedBook(() => {}, (run) => run(), () => made)
  // 이야기를 만드는 동안에는 책이 없다
  expect([book.now(FIRST), book.route(readingOf(second), first)]).toEqual([null, readingOf(second)])
  made = pages
  let cur: string = BOOK_COVER
  const move = (next: string) => {
    const to = book.route(next, cur)
    const shown = book.now(to)?.text
    book.entered(to)
    cur = to
    return [to, shown]
  }
  expect([move(FIRST), move(first)]).toEqual([[FIRST, 'a'], [first, 'a']])
  // 다 읽은 장에서는 다음 장의 그림을 미리 만든다
  expect([book.ahead([readingOf(second)]), book.now(readingOf(second))?.text]).toEqual([[readingOf(second)], 'b'])
  expect([move(readingOf(second)), move(second)]).toEqual([[readingOf(second), 'b'], [second, 'b']])
  expect([book.ahead([first, readingOf(mine)]), book.now(readingOf(second))?.text]).toEqual([[first, readingOf(second)], 'c'])
  expect([move(readingOf(mine)), move(second)]).toEqual([[readingOf(second), 'c'], [second, 'c']])
  expect(book.ahead([readingOf(mine)])).toEqual([readingOf(mine)])
  expect([move(readingOf(mine)), move(mine)]).toEqual([[readingOf(mine), undefined], [mine, undefined]])
  expect([move(second), move(first), move(first)]).toEqual([[second, 'c'], [second, 'b'], [first, 'a']])
  // 그린 것이 없으면 마지막 장에서 바로 꽂으러 간다
  move(readingOf(second)); move(second); move(BOOK_SLOT); move(second)
  expect(move(BOOK_SLOT)).toEqual([BOOK_SLOT, undefined])
  expect(book.pageIn('p807abc60ae-hood~page:b')?.scene.id).toBe('b')
  // 표지 뒤 카드에는 첫 장면을, "우리가 그렸어요" 장에는 마지막으로 답한 장면을 담는다
  made = [pages[0], { ...pages[1], scene: { id: 'b', lines: ['b'], question: { text: '?' } } as Scene }, pages[2]]
  const layers = ['pe703dacf30-hood', 'p30cf561ad0-hood-boat~3', 'pc4b4b8f8aa-boat~3'].map((k) => ({ n: k, id: k, k, x: 0, y: 0, w: 1, h: 1 }))
  expect(book.stills({ id: 'x', code: '', name: '', layers }).layers.map(({ k }) => k)).toEqual(['pe703dacf30-hood~page:a', 'p30cf561ad0-hood-boat~3~page:b', 'pc4b4b8f8aa-boat~3'])
})

test('한 장의 글은 한 줄씩 읽고, 다 읽어야 귀퉁이가 나온다. 앞 장으로 돌아오면 첫 줄부터 다시 읽는다', () => {
  const made = [['가', '나', '다'], ['라']].map((lines, i): BookPage => ({ scene: { id: `${i}`, lines } as Scene, drawing: null }))
  const book = createSavedBook(() => {}, (run) => run(), () => made)
  let cur: string = BOOK_COVER
  const move = (next: string, tapped = false) => {
    cur = book.route(next, cur, tapped)
    book.entered(cur)
    return [cur, book.now(cur)?.text, book.line(cur)?.page]
  }
  expect([move(FIRST), move(first), move(first), move(first)]).toEqual([[FIRST, '가', 0], [FIRST, '나', 1], [FIRST, '다', 2], [first, '다', undefined]])
  expect([move(readingOf(second)), move(second)]).toEqual([[readingOf(second), '라', 0], [second, '라', undefined]])
  expect([move(first), move(first), move(first), move(first)]).toEqual([[first, '가', 0], [first, '나', 1], [first, '다', 2], [first, '다', undefined]])
  // 말풍선을 누르면 첫 줄부터 다시 읽는다. 처음 읽는 장에서는 귀퉁이가 미리 나오지 않는다
  expect([move(first, true), move(first), move(first, true)]).toEqual([[first, '가', 0], [first, '나', 1], [first, '가', 0]])
  move(BOOK_COVER); move(FIRST); move(first)
  expect(move(first, true)).toEqual([FIRST, '가', 0])
  move(first); move(first); move(first)
  // 읽는 중에도 다음 장으로 넘길 수 있다
  move(readingOf(second)); move(second); move(first)
  expect(move(readingOf(second))).toEqual([readingOf(second), '라', 0])
})
