// 내 책: 책장에 꽂힌 책과 홈 "내 책"의 모습. 아이를 고르지 않으면 예시 책을 쓰고, 고르면 서버의 완성 동화를 쓴다.
import type { ShelfBook } from '../../api/booksClient'
import { VARIABLE } from '../../figma/ids'

export const COVERS = {
  whale: '공룡과 파란 고래',
  hare: '토끼와 거북이',
  pigs: '아기돼지 삼형제',
  flower: '꽃밭 친구들',
  red: '빨간 모자',
  family: '가족 동화책',
  dragon: '꼬마 용의 크레파스',
  dino: '공룡과 토끼',
}
export type Book = keyof typeof COVERS
export type ShelfEntry = Book | ShelfBook

/** 속 장이 있어 꺼내 읽을 수 있는 예시 책 → 변수 "고른 동화"의 값(features/shelf/bookScreens.ts의 TALE). 나머지 예시 책은 속 장이 없다 */
const INSIDE: Partial<Record<Book, number>> = { red: 1, pigs: 2, hare: 3, whale: 4 }
const CLASSICS = { red_hood: 1, three_pigs: 2, tortoise_hare: 3 }
/** 서버의 책은 모두 펼칠 수 있고, 자유 동화는 공룡 이야기의 그림을 쓴다 */
export const insideOf = (book: ShelfEntry) => (typeof book === 'string' ? INSIDE[book] : book.classic ? CLASSICS[book.classic] : 4)

/** 데모에서 누구에게나 보이는 책 12권. 표지가 8가지라 뒤의 4권은 다시 쓴다 */
export const BOOKS: Book[] = ['whale', 'hare', 'pigs', 'flower', 'red', 'family', 'dragon', 'dino', 'hare', 'red', 'pigs', 'flower']

/** 개발할 때만 주소에 ?books=<권수>를 붙여 다른 권수를 본다 */
export const demoBooks = (search: string, allowAddress: boolean): Book[] => {
  const count = allowAddress ? new URLSearchParams(search).get('books') : null
  return count === null ? BOOKS : Array.from({ length: Number(count) || 0 }, (_, i) => BOOKS[i % BOOKS.length])
}

/** Figma 변수 "빈 책장". 참이면 홈의 책장이 빈 책장(SCR-17)으로 간다 */
export const EMPTY_SHELF = VARIABLE.emptyShelf
