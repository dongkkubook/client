import { ApiError, apiRequest } from './request'
import type { components, paths } from './schema'
import { childPath, uuid } from './profileClient'
import type { Scene } from './storyClient'

export interface ShelfBook {
  id: string
  title: string
  date: string
  cover: string | null
  cutout?: string | null
  voiceId: string | null
  /** 자유 동화면 null */
  classic?: components['schemas']['ClassicKey'] | null
}

/** 책의 한 장(장면 하나). river면 강을 건너는 장면 */
export type BookPage = { text: string; river: boolean }

export interface BooksClient {
  /** 현재 아이의 완성된 동화 전체 목록 */
  books(id: string, signal: AbortSignal): Promise<readonly ShelfBook[]>
  /** 결과가 불확실하면 예외를 던지고, 확정된 실패만 failed로 반환한다. */
  deleteBook(childId: string, bookId: string, signal: AbortSignal): Promise<'deleted' | 'failed'>
}

type ListStories = paths['/v1/children/{child_id}/stories']['get']
type StoryList = ListStories['responses'][200]['content']['application/json']
const query = new URLSearchParams({ status: 'completed' } satisfies ListStories['parameters']['query'])
const day = new Intl.DateTimeFormat('ko-KR', { timeZone: 'Asia/Seoul', dateStyle: 'medium' })

/** 책의 속 장. 글이 없는 장면은 뺀다 */
export async function readBook(id: string, signal: AbortSignal): Promise<BookPage[]> {
  if (!uuid.test(id)) throw new ApiError('INVALID_REQUEST')
  const data = await apiRequest(`/v1/stories/${id}/book`, { signal }) as components['schemas']['Book'] | null
  if (!Array.isArray(data?.pages) || !data.pages.every(page => Array.isArray(page?.lines))) throw new ApiError('INVALID_RESPONSE')
  const pages = data.pages
    .map(({ lines, background }) => ({ text: lines.join(' ').trim(), river: background?.prefab_key === 'river' }))
    .filter(({ text }) => text)
  if (!pages.length) throw new ApiError('INVALID_RESPONSE')
  return pages
}

/** 책의 마지막 장면과, 거기에 나오는 아이 그림의 주소 */
export type Ending = { scene: Scene; drawing: string }
/** 책의 마지막 장. 아이 그림이 나오지 않으면 null */
export async function readEnding({ id }: ShelfBook, signal: AbortSignal): Promise<Ending | null> {
  if (!uuid.test(id)) throw new ApiError('INVALID_REQUEST')
  const data = await apiRequest(`/v1/stories/${id}/book`, { signal }) as components['schemas']['Book'] | null
  const page = data?.pages?.at(-1)
  if (!Array.isArray(page?.lines) || !page.background || !Array.isArray(page.actors)) throw new ApiError('INVALID_RESPONSE')
  // 이야기에서처럼 가장 나중에 그린 그림을 쓴다
  const drawing = coverUrl(page.actors.filter(({ role }) => role === 'drawn').at(-1)?.asset?.cutout_url ?? null)
  const { scene_id, scene_no, lines, background, actors } = page
  return drawing ? { drawing, scene: { id: scene_id, scene_no, status: 'ready', question: null, lines, background, actors } } : null
}

export const booksClient: BooksClient = {
  async books(childId, signal) {
    const data = await apiRequest(`${childPath(childId)}/stories?${query}`, { signal }) as StoryList
    // 목록에 없는 책은 삭제 완료로 판단하므로 잘못된 항목을 조용히 건너뛰지 않는다.
    if (!Array.isArray(data?.stories)) throw new ApiError('INVALID_RESPONSE')
    const books = data.stories.map(toBook)
    if (new Set(books.map(book => book.id)).size !== books.length) throw new ApiError('INVALID_RESPONSE')
    return books
  },

  async deleteBook(childId, bookId, signal) {
    if (!uuid.test(childId) || !uuid.test(bookId)) throw new ApiError('INVALID_REQUEST')
    try {
      const result = await apiRequest(`/v1/stories/${bookId}`, { method: 'DELETE', signal })
      if (result !== undefined) throw new ApiError('INVALID_RESPONSE')
      return 'deleted'
    } catch (error) {
      if (error instanceof ApiError && [400, 401, 403, 404, 422, 429].includes(error.status)) return 'failed'
      throw error
    }
  },
}

function toBook(story: StoryList['stories'][number]): ShelfBook {
  if (story?.status !== 'completed' || typeof story.id !== 'string' || !uuid.test(story.id) ||
      (story.title !== null && typeof story.title !== 'string')) throw new ApiError('INVALID_RESPONSE')
  const date = story.completed_at ?? story.updated_at
  if (typeof date !== 'string' || !Number.isFinite(Date.parse(date))) throw new ApiError('INVALID_RESPONSE')
  return {
    id: story.id,
    title: story.title?.trim() || '제목 없는 동화',
    date: (story.completed_at ? '완성일 ' : '수정일 ') + day.format(new Date(date)),
    cover: coverUrl(story.cover?.background?.url),
    cutout: coverUrl(story.cover?.cutout_url),
    classic: story.classic_key,
    voiceId: null, // 목록에는 화자 정보가 없으므로 다시 보기에서 책 ID로 조회한다.
  }
}

function coverUrl(value: string | null) {
  if (typeof value !== 'string' || !URL.canParse(value)) return null
  const url = new URL(value)
  // 서버가 서명 주소 대신 내려주는 임시 example.com 주소로 요청하지 않는다.
  if (url.protocol !== 'https:' || url.username || url.password || url.hostname === 'example.com') return null
  return url.href
}
