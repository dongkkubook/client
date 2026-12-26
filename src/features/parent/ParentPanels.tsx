import { profileRequest } from './profileRequest'
import { useEffect, useState } from 'react'
import type { ChildProfile } from './profile/ChildProfiles'
import type { ShelfBook } from './books/BookShelf'

interface Summary { softened: number; blocked: number }
export interface BooksClient {
  /** 현재 아이의 완성된 동화 전체 목록 */
  books(id: string, signal: AbortSignal): Promise<readonly ShelfBook[]>
  /** 결과가 불확실하면 예외를 던지고, 확정된 실패만 failed로 반환한다. */
  deleteBook(childId: string, bookId: string, signal: AbortSignal): Promise<'deleted' | 'failed'>
}

export interface SafetyClient {
  /** 명확한 거절만 failed로 반환한다. 응답 유실 시에는 예외를 던져 저장 여부를 다시 확인한다. */
  saveLevel(id: string, level: ChildProfile['filterLevel'], signal: AbortSignal): Promise<void | 'failed'>
  summary(id: string, signal: AbortSignal): Promise<Summary>
}

export type OverviewClient = BooksClient & SafetyClient

export function SafetySummary({ child, client }: { child: ChildProfile; client: SafetyClient }) {
  const [data, setData] = useState<Summary | 'error' | null>(null)
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    const controller = new AbortController()
    const { signal } = controller
    profileRequest(signal, s => client.summary(child.id, s)).then(
      result => { if (!signal.aborted) setData(result) },
      () => { if (!signal.aborted) setData('error') },
    )
    return () => controller.abort()
  }, [child.id, client, attempt])

  return <div className="mt-6 flex h-[110px] items-center gap-4 rounded-[22px] bg-[var(--parent-badge-amber)] px-6">
    <div className="mr-auto max-w-[510px]">
      <h3 className="text-xl">{data && data !== 'error' && !data.softened && !data.blocked
        ? '아직 순화하거나 다시 물어본 말이 없어요.' : '지금까지 이렇게 지켰어요'}</h3>
      <p className="mt-1 text-base break-keep">이 아이의 누계예요. 개발용 익명 기록은 아이와 연결되지 않아요.</p>
    </div>
    {!data ? <p role="status">안전 기록을 불러오고 있어요.</p>
      : data === 'error' ? <div role="alert">안전 기록을 불러오지 못했어요.
        <button className="parent-btn-cream ml-3 h-14 rounded-2xl px-4" onClick={() => { setData(null); setAttempt(n => n + 1) }}>다시 시도</button>
      </div>
      : <>
        <p className="w-[210px] rounded-2xl bg-white/80 py-2 text-center"><strong className="block text-2xl">{data.softened}번</strong>부드럽게 바꾼 말</p>
        <p className="w-[210px] rounded-2xl bg-white/80 py-2 text-center"><strong className="block text-2xl">{data.blocked}번</strong>다시 물어본 말</p>
      </>}
  </div>
}
