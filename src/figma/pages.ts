// 완성 책의 장 화면. 이야기와 책장이 함께 쓴다.
import { PAGE_SCREENS, SCREEN } from './ids'

/** 낭독 파일이 없을 때 글 하나를 듣는 시간(초) */
export const READ = 7
/** 다 읽은 뒤의 화면. 앞에서부터 차례로 첫 장, 둘째 장, 내가 그린 친구 */
export const PAGES = PAGE_SCREENS
/** 다 읽은 화면 id → 그 장을 읽어 주는 중인 화면 id */
export const readingOf = (page: string) => (page === PAGES[0] ? SCREEN.bookFirst : `${page}-reading`)
/** 몇째 장을 읽는 화면인지. 책을 읽는 화면이 아니면 -1 */
export const pageOf = (id: string) => PAGES.findIndex((page) => id === page || id === readingOf(page))
