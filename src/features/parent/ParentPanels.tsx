import { useEffect, useState } from 'react'
import type { ChildProfile } from './ChildProfiles'

interface Book { id: string; title: string; date: string; cover: string }
interface Summary { softened: number; blocked: number }
export interface OverviewClient {
  books(id: string, signal: AbortSignal): Promise<readonly Book[]>
  summary(id: string, signal: AbortSignal): Promise<Summary>
}

const title = 'text-[34px] leading-[48px] font-black'
const hint = 'mt-2 text-lg font-medium text-[var(--parent-subtext-muted)]'
const card = 'rounded-[24px] border border-[var(--paper-stitch)] bg-[var(--paper-cream)]'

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

export interface Voice { id: string; name: string }
export function Voices({ voices }: { voices: readonly Voice[] }) {
  return <section className="mt-5">
    <button disabled className="parent-btn-green float-right mt-2 h-[62px] w-[244px] rounded-[18px] text-xl opacity-60">＋ 새 목소리 등록</button>
    <h2 className={title}>동화를 읽어 줄 목소리</h2>
    <p className={hint}>가족의 목소리를 등록하면 아이가 동화를 들을 때 선택할 수 있어요.</p>
    <div className="mt-7 grid h-[228px] grid-cols-2 gap-5 overflow-y-auto">
      {voices.length === 0 && <p className="col-span-2 self-center text-center text-xl">등록한 목소리가 없어요.</p>}
      {voices.map(({ id, name }, index) => <article key={id} className={card + ' h-[224px] p-6'}>
        <div className="flex items-center gap-5">
          <span className={'grid size-20 shrink-0 place-items-center rounded-full text-[42px] ' + (index % 2 ? 'bg-sky-100' : 'bg-[var(--parent-badge-amber)]')} aria-hidden>🎤</span>
          <div className="min-w-0"><h3 className="truncate text-2xl font-black">{name} 목소리</h3><p className={hint}>등록됨</p></div>
        </div>
        <div className="mt-7 flex gap-6 text-xl opacity-60">
          <button disabled className="parent-btn-cream h-16 flex-1 rounded-[18px]">▶ 미리 듣기</button><button disabled className="w-[100px]">삭제</button>
        </div>
      </article>)}
    </div>
    <div className="mt-6 rounded-[24px] bg-[var(--parent-badge-sand)] p-6">
      <h3 className="text-[22px] font-black">보호자 동의</h3>
      <p className="mt-5 text-lg">가족의 목소리로 동화를 읽으려면 목소리 등록에 따로 동의해야 해요.</p>
      <p className={hint}>동의를 철회하면 등록한 목소리가 함께 삭제돼요.</p>
    </div>
  </section>
}

const levels = [
  ['respect_imagination', '상상 존중', '가벼운 갈등은 살리고 스스로 해결하는 이야기로 이어 가요.', '공룡과 괴물이 다투다가 서로의 말을 들어 줬어요.'],
  ['balanced_protection', '균형 보호', '다투는 표현을 부드럽게 바꿔 놀이로 이어 가요.', '공룡과 괴물이 재미있게 힘겨루기 놀이를 했어요.'],
  ['active_protection', '적극 보호', '무서운 장면이 나오면 편안한 다른 이야기로 이끌어요.', '공룡과 새 친구가 함께 보물을 찾으러 떠났어요.'],
] as const

function Safety({ child, summary }: { child: ChildProfile; summary: Summary }) {
  return <>
    <h2 className={title}>안전 단계</h2>
    <p className={hint}>아이마다 따로 저장된 안전 단계와 지금까지의 기록을 확인할 수 있어요.</p>
    <div className="mt-5 grid grid-cols-3 gap-5">
      {levels.map(([id, name, text, example], index) => {
        const selected = id === child.filterLevel
        return <article key={id} aria-current={selected} className={card + ' flex h-[300px] flex-col p-5 aria-current:border-2 aria-current:border-[var(--paper-green)] aria-current:bg-[var(--parent-badge-mint)]'}>
          <div><span className="rounded-full bg-[var(--parent-badge-amber)] px-5 py-2">{index + 1}단계</span>
            {selected && <strong className="float-right text-[var(--parent-mint-ink)]">✓ 선택됨</strong>}</div>
          <h3 className="mt-5 text-[28px] font-black">{name}</h3>
          <p className="mt-2 text-lg break-keep">{text}</p>
          <div className="mt-auto rounded-2xl bg-white/80 p-3 text-base">“괴물과 싸웠어!”<p className="mt-1 break-keep">{example}</p></div>
        </article>
      })}
    </div>
    <div className="mt-6 flex items-center gap-4 rounded-[22px] bg-[var(--parent-badge-amber)] px-6 py-4">
      <div className="mr-auto"><h3 className="text-xl">지금까지 이렇게 지켜왔어요</h3><p className="mt-2">아이의 안전을 위해 유해한 내용은 항상 차단해요.</p></div>
      <p className="w-[210px] rounded-2xl bg-white/80 py-2 text-center"><strong className="block text-2xl">{summary.softened}번</strong>부드럽게 바꾼 말</p>
      <p className="w-[210px] rounded-2xl bg-white/80 py-2 text-center"><strong className="block text-2xl">{summary.blocked}번</strong>다시 물어본 말</p>
    </div>
  </>
}

function Shelf({ child, books }: { child: ChildProfile; books: readonly Book[] }) {
  return <>
    <img alt="" src="/assets/kid/home/shelf.webp" className="float-right mr-24 h-24" />
    <h2 className={title + ' flex gap-2'}><span className="max-w-[680px] truncate">{child.nickname}</span> 책장</h2>
    <p className={hint}>완성한 동화 {books.length}권을 모았어요.</p>
    <div className="mt-6 grid max-h-[420px] grid-cols-1 gap-3 overflow-y-auto">
      {!books.length && <p className="mt-24 text-center text-xl">아직 완성한 동화가 없어요.</p>}
      {books.map(book => <article key={book.id} className={card + ' flex items-center gap-6 px-4 py-2'}>
        <img alt="" className="h-[76px] w-[104px] rounded-xl object-cover" src={book.cover}/>
        <div className="min-w-0 flex-1"><h3 className="truncate text-2xl">{book.title}</h3><p className={hint}>{book.date}</p></div>
        <button disabled className="h-[54px] w-[156px] rounded-2xl bg-[var(--parent-badge-mint)] text-lg opacity-60">다시 보기</button>
        <button disabled className="h-[54px] w-[106px] text-lg opacity-60">삭제</button>
      </article>)}
    </div>
  </>
}

interface OverviewProps { child: ChildProfile; tab: 'W-23' | 'W-24'; client: OverviewClient }
type Result = { books: readonly Book[] } | { summary: Summary } | 'error' | null

// 탭 또는 아이가 바뀌면 이전 화면을 해제하고 늦게 도착한 응답도 무시한다.
export function ChildOverview({ child, tab, client }: OverviewProps) {
  const [data, setData] = useState<Result>(null)
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    const controller = new AbortController()
    const { signal } = controller
    async function load() {
      try {
        const result = tab === 'W-23' ? { summary: await client.summary(child.id, signal) }
          : { books: await client.books(child.id, signal) }
        if (!signal.aborted) setData(result)
      } catch {
        if (!signal.aborted) setData('error')
      }
    }
    void load()
    return () => controller.abort()
  }, [child.id, tab, client, attempt])

  return <section className="mt-5">
    {!data ? <p role="status" className="pt-48 text-center text-xl">불러오고 있어요.</p>
      : data === 'error' ? <div className="pt-40 text-center text-xl">
        <p role="alert" className="text-[var(--parent-danger-ink)]">! {tab === 'W-23' ? '안전 기록' : '책장'}을 불러오지 못했어요.</p>
        <button className="parent-btn-cream mt-6 rounded-2xl px-10 py-4" onClick={() => { setData(null); setAttempt(n => n + 1) }}>다시 시도</button>
      </div>
      : 'books' in data ? <Shelf child={child} books={data.books} /> : <Safety child={child} summary={data.summary} />}
  </section>
}
