// 내 책: 책장에 꽂힌 책과 홈 "내 책"의 모습. 아이를 고르지 않으면 예시 책을 쓰고, 고르면 서버의 완성 동화를 쓴다.
import type { ShelfBook } from '../../api/booksClient'
import { VARIABLE } from '../../figma/ids'
import { type Cover, type Tale, titleOf } from '../../screen-player/cover'

export type Book = Tale
export type ShelfEntry = Book | ShelfBook

/** 속 장이 있어 꺼내 읽을 수 있는 예시 책 → 변수 "고른 동화"의 값(features/shelf/bookScreens.ts의 TALE). 나머지 예시 책은 속 장이 없다 */
const INSIDE: Partial<Record<Book, number>> = { red: 1, pigs: 2, hare: 3, whale: 4 }
const CLASSICS = { red_hood: 1, three_pigs: 2, tortoise_hare: 3 }
/** 서버의 책은 모두 펼칠 수 있고, 자유 동화는 공룡 이야기의 그림을 쓴다 */
export const insideOf = (book: ShelfEntry) => (typeof book === 'string' ? INSIDE[book] : book.classic ? CLASSICS[book.classic] : 4)

const CLASSIC_COVER = { red_hood: 'red', three_pigs: 'pigs', tortoise_hare: 'hare' } as const
/** 책의 표지. 옛날 동화는 정해진 표지 앞에 아이 그림을 붙이고, 자유 동화는 노란 틀에 그림을 담는다. 그림이 없는 자유 동화는 고래 표지를 쓴다. picture는 이야기의 장면으로 만든 그림이다 */
export const coverFor = (book: ShelfEntry, picture?: string): Cover => {
  if (typeof book === 'string') return { tale: book, title: titleOf(book) }
  const tale = book.classic ? CLASSIC_COVER[book.classic] : undefined
  // 옛날 동화의 제목은 이야기 고르기에서 본 그대로 쓴다. 서버의 제목은 띄어쓰기가 다르다
  return { tale, title: tale ? titleOf(tale) : book.title, picture, scene: book.cover, drawing: book.cutout, spare: 'whale' }
}

/** 데모에서 누구에게나 보이는 책 12권. 표지가 8가지라 뒤의 4권은 다시 쓴다 */
export const BOOKS: Book[] = ['whale', 'hare', 'pigs', 'flower', 'red', 'family', 'dragon', 'dino', 'hare', 'red', 'pigs', 'flower']

/** 개발할 때만 주소에 ?books=<권수>를 붙여 다른 권수를 본다 */
export const demoBooks = (search: string, allowAddress: boolean): Book[] => {
  const count = allowAddress ? new URLSearchParams(search).get('books') : null
  return count === null ? BOOKS : Array.from({ length: Number(count) || 0 }, (_, i) => BOOKS[i % BOOKS.length])
}

/** Figma 변수 "빈 책장". 참이면 홈의 책장이 빈 책장(SCR-17)으로 간다 */
export const EMPTY_SHELF = VARIABLE.emptyShelf
