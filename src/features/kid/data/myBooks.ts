// 내 책: 책장에 꽂힌 책과 홈 "내 책"의 모습. 아이를 고르지 않으면 예시 책을 쓰고, 고르면 서버의 완성 동화를 쓴다.
import type { ShelfBook } from '../../../api/booksClient'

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

/** 데모에서 누구에게나 보이는 책 12권. 표지가 8가지라 뒤의 4권은 다시 쓴다 */
export const BOOKS: Book[] = ['whale', 'hare', 'pigs', 'flower', 'red', 'family', 'dragon', 'dino', 'hare', 'red', 'pigs', 'flower']

/** 개발할 때만 주소에 ?books=<권수>를 붙여 다른 권수를 본다 */
export const demoBooks = (search: string, allowAddress: boolean): Book[] => {
  const count = allowAddress ? new URLSearchParams(search).get('books') : null
  return count === null ? BOOKS : Array.from({ length: Number(count) || 0 }, (_, i) => BOOKS[i % BOOKS.length])
}

/** 홈 책장에 그려진 책 수. 0, 3, 6, 9, 12 다섯 가지이고, 숫자는 실제 권수를 쓴다 */
export const shelfLook = (count: number) => Math.min(12, Math.ceil(count / 3) * 3)

/** 홈 숫자 동그라미의 지름에 대한 글자 크기 */
export const badgeFont = (count: number) => (count < 10 ? 0.52 : count < 100 ? 0.45 : 0.34)

/** Figma 변수 "빈 책장". 참이면 홈의 책장이 빈 책장(SCR-17)으로 간다 */
export const EMPTY_SHELF = 'VariableID:3b158a668bbc094b2ac2c568425649f2c1e9ad99/657:2'
