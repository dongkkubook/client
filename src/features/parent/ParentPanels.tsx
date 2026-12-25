import { profileRequest } from './profileRequest'
import { useEffect, useState } from 'react'
import type { ChildProfile } from './ChildProfiles'
import type { ShelfBook } from './BookShelf'

interface Summary { softened: number; blocked: number }
export interface OverviewClient {
  /** 현재 아이의 완성된 동화 전체 목록 */
  books(id: string, signal: AbortSignal): Promise<readonly ShelfBook[]>
  /** 결과가 불확실하면 예외를 던지고, 확정된 실패만 failed로 반환한다. */
  deleteBook(childId: string, bookId: string, signal: AbortSignal): Promise<'deleted' | 'failed'>
  saveLevel(id: string, level: ChildProfile['filterLevel'], signal: AbortSignal): Promise<void>
  summary(id: string, signal: AbortSignal): Promise<Summary>
}

const hint = 'mt-2 text-lg font-medium text-[var(--parent-subtext-muted)]'

export function Settings({ child, provider, onBack }: { child: ChildProfile; provider: string; onBack: () => void }) {
  return <>
    <header className="relative flex h-[82px] justify-center border-b border-[var(--parent-badge-sand)]">
      <button onClick={onBack} className="parent-btn-cream absolute left-0 h-[52px] w-[166px] rounded-[18px] text-lg">← 돌아가기</button>
      <h1 className="text-[30px] leading-[52px] font-black">설정</h1>
    </header>
    <div className="mt-8 grid grid-cols-[372px_1fr] items-start gap-6">
      <section className="rounded-[24px] border border-[var(--paper-stitch)] bg-[var(--parent-badge-amber)] p-4 text-center">
        <img alt="" className="mx-auto h-[110px]" src="/assets/parent/book-rabbit.png" />
        <h2 className="mt-2 truncate text-[26px] font-black">{child.nickname} 보호자</h2>
        <p className={hint}>{provider} 계정으로 로그인 중</p>
      </section>
      <div className="space-y-4">
        {['로그아웃', '동화·목소리 모두 삭제', '회원 탈퇴'].map((label, index) =>
          <div key={label}>
            {index === 1 && <p className="my-4 text-xl text-[var(--parent-subtext-muted)]">삭제하면 되돌릴 수 없어요</p>}
            <button disabled className="flex h-[84px] w-full items-center gap-4 rounded-[22px] border border-[var(--parent-badge-sand)] bg-white px-6 text-xl disabled:opacity-65">
              <span aria-hidden className="grid size-11 place-items-center rounded-full bg-[var(--parent-badge-mint)]">{['↪','−','×'][index]}</span>
              {label}<span className="ml-auto">›</span>
            </button>
          </div>)}
        <div className="mt-4 flex gap-4 text-[var(--parent-subtext-muted)]"><button disabled>이용약관</button>·<button disabled>개인정보처리방침</button></div>
      </div>
    </div>
  </>
}

export function SafetySummary({ child, client }: { child: ChildProfile; client: OverviewClient }) {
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
