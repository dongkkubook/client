import { useEffect, useEffectEvent, useRef, useState } from 'react'
import { PaperModal } from '../../../components/paper'
import { clearPendingBookDelete, setPendingBookDelete, useSession } from '../../../stores/session'
import { shelfLook } from '../../../stages/home/shelfLook'
import type { ChildProfile } from '../profile/ChildProfiles'
import type { BooksClient } from '../ParentPanels'
import { profileRequest } from '../profileRequest'

export interface ShelfBook {
  id: string
  title: string
  date: string
  cover: string | null
  cutout?: string | null
  voiceId: string | null
}

export interface ReaderProps {
  book: ShelfBook
  childId: string
  from: 'W-24'
  onClose: () => void
}

interface Props {
  child: ChildProfile
  client: BooksClient
  isRemoved: (id: string) => boolean
  onRead?: (book: ShelfBook) => void
  onRemoved: (id: string) => void
}

type Notice = { kind: 'deleted' } | { kind: 'failed'; book: ShelfBook }

export function BookShelf({ child, client, isRemoved, onRead, onRemoved }: Props) {
  const [books, setBooks] = useState<readonly ShelfBook[] | 'error' | null>(null)
  const [attempt, setAttempt] = useState(0)
  const [target, setTarget] = useState<{ book: ShelfBook; token?: object } | null>(null)
  const [notice, setNotice] = useState<Notice | null>(null)
  const [busy, setBusy] = useState<ReadonlySet<string>>(new Set())
  const pending = useSession(s => s.pendingBookDeletes.get(child.id))
  const requests = useRef(new Map<string, AbortController>())

  function chooseTarget(book: ShelfBook) {
    setTarget({ book, token: pending?.get(book.id) })
  }

  const reconcile = useEffectEvent((result: readonly ShelfBook[], snapshot?: ReadonlyMap<string, object>) => {
    // 조회 중 시작한 삭제나 교체된 세션에는 이전 목록을 적용하지 않는다.
    if (snapshot !== useSession.getState().pendingBookDeletes.get(child.id)) {
      // 아이 모드로 나갈 때 보낸 조회가 먼저 끝나면 첫 목록을 새 상태로 다시 읽는다.
      if (books === null || books === 'error') setAttempt(n => n + 1)
      return
    }
    setBooks(result)
    for (const [id, token] of snapshot ?? []) {
      if (result.some(book => book.id === id) || !clearPendingBookDelete(child.id, id, token)) continue
      setTarget(previous => previous?.book.id === id ? null : previous)
      onRemoved(id)
      setNotice({ kind: 'deleted' })
    }
  })

  useEffect(() => {
    const controller = new AbortController()
    const { signal } = controller
    const snapshot = useSession.getState().pendingBookDeletes.get(child.id)
    profileRequest(signal, s => client.books(child.id, s)).then(
      result => { if (!signal.aborted) reconcile(result, snapshot) },
      () => { if (!signal.aborted) setBooks(previous => previous && previous !== 'error' ? previous : 'error') },
    )
    return () => controller.abort()
  }, [child.id, client, attempt])

  useEffect(() => () => {
    for (const controller of requests.current.values()) controller.abort()
    requests.current.clear()
  }, [])

  const reconnect = useEffectEvent(() => {
    const unknown = useSession.getState().pendingBookDeletes.get(child.id)
    if (unknown?.size || books === 'error') setAttempt(n => n + 1)
  })
  useEffect(() => {
    const online = () => reconnect()
    window.addEventListener('online', online)
    return () => window.removeEventListener('online', online)
  }, [])

  useEffect(() => {
    if (notice?.kind !== 'deleted') return
    const timer = setTimeout(() => setNotice(null), 3000)
    return () => clearTimeout(timer)
  }, [notice])

  async function inspect(id: string, signal: AbortSignal) {
    const current = await profileRequest(signal, s => client.books(child.id, s)).catch(() => null)
    if (!current || signal.aborted) return 'unknown'
    if (!current.some(book => book.id === id)) return 'deleted'
    return 'present'
  }

  async function remove(book: ShelfBook, verifyOnly = false) {
    const id = book.id
    if (requests.current.has(id)) return
    const currentToken = () => useSession.getState().pendingBookDeletes.get(child.id)?.get(id)
    const previous = currentToken()
    if (verifyOnly && !previous) return
    if (!verifyOnly && target?.token !== previous) {
      setTarget(null)
      return
    }

    const token = previous ?? setPendingBookDelete(child.id, id)!
    const controller = new AbortController()
    const { signal } = controller
    requests.current.set(id, controller)
    setBusy(new Set(requests.current.keys()))
    setNotice(null)

    function finish(result: 'deleted' | 'failed') {
      if (signal.aborted || !clearPendingBookDelete(child.id, id, token)) return
      if (result === 'failed') {
        setNotice({ kind: 'failed', book })
        return
      }
      setBooks(list => list && list !== 'error' ? list.filter(item => item.id !== id) : list)
      setNotice({ kind: 'deleted' })
      onRemoved(id)
    }

    try {
      // 다시 확인은 조회만 한다. 보호자가 재삭제를 확인해도 책이 남아 있을 때만 요청한다.
      if (previous) {
        const checked = await inspect(id, signal)
        if (checked === 'deleted') return finish('deleted')
        if (verifyOnly || checked !== 'present' || currentToken() !== token || signal.aborted) return
      }
      const response = await profileRequest(signal, s => client.deleteBook(child.id, id, s)).catch(() => 'unknown' as const)
      if (signal.aborted || currentToken() !== token) return
      if (response === 'deleted' || (response === 'failed' && !previous)) return finish(response)
      // 재시도가 거절돼도 앞선 요청의 결과는 여전히 미확정일 수 있다.
      if (await inspect(id, signal) === 'deleted') return finish('deleted')
      if (response === 'failed' && !signal.aborted && currentToken() === token) {
        setNotice({ kind: 'failed', book })
      }
    } finally {
      if (requests.current.get(id) === controller) {
        requests.current.delete(id)
        setBusy(new Set(requests.current.keys()))
        if (!verifyOnly) setTarget(previous => previous?.book.id === id ? null : previous)
      }
    }
  }

  if (!books) return <p role="status" className="pt-48 text-center text-xl">책장을 불러오고 있어요.</p>
  if (books === 'error') return <div className="pt-40 text-center text-xl">
    <p role="alert">책장을 불러오지 못했어요.</p>
    <button className="parent-btn-cream mt-6 rounded-2xl px-10 py-4"
      onClick={() => { setBooks(null); setAttempt(n => n + 1) }}>다시 시도</button>
  </div>

  const visible = books.filter(book => !isRemoved(book.id))
  return <section className="mt-5">
    <div inert={!!target}>
      <img alt="" src={`/assets/kid/home/shelf-${shelfLook(visible.length)}.webp`} className="float-right mr-24 h-24" />
      <h2 className="flex gap-2 text-[34px] leading-[48px] font-black"><span className="max-w-[680px] truncate">{child.nickname}</span> 책장</h2>
      <p className="mt-2 text-lg text-[var(--parent-subtext-muted)]">완성한 동화 {visible.length}권을 모았어요.</p>
      <div className="mt-6 grid max-h-[420px] grid-cols-1 gap-3 overflow-y-auto">
        {!visible.length && <p className="mt-24 text-center text-xl">아직 완성한 동화가 없어요.</p>}
        {visible.map(book => {
          const uncertain = target?.book.id === book.id ? !!target.token : pending?.has(book.id)
          return <article key={book.id} className="flex items-center gap-6 rounded-[24px] border border-[var(--paper-stitch)] bg-[var(--paper-cream)] px-4 py-3">
            <div className="relative h-[76px] w-[104px] overflow-hidden rounded-xl">
              <img alt="" referrerPolicy="no-referrer" className="size-full object-cover" src={book.cover || '/assets/kid/home/cover.webp'}
                onError={event => {
                  const image = event.currentTarget
                  if (!image.src.endsWith('/assets/kid/home/cover.webp')) image.src = '/assets/kid/home/cover.webp'
                }} />
              {book.cutout && <img alt="" referrerPolicy="no-referrer" className="absolute inset-2 mx-auto h-[60px] object-contain"
                src={book.cutout} onError={event => { event.currentTarget.hidden = true }} />}
            </div>
            <div className="min-w-0 flex-1"><h3 className="truncate text-2xl">{book.title}</h3>
              <p className="mt-2 text-lg text-[var(--parent-subtext-muted)]">{book.date}</p>
              {uncertain && <p role="status" className="text-sm text-[var(--parent-danger-ink)]">삭제 여부를 확인하지 못했어요</p>}</div>
            <button disabled={!onRead || busy.has(book.id) || pending?.has(book.id)}
              className="h-[54px] w-[156px] rounded-2xl bg-[var(--parent-badge-mint)] text-lg disabled:opacity-60"
              onClick={() => onRead?.(book)}>{onRead ? '다시 보기' : '준비 중'}</button>
            {uncertain && <button disabled={busy.has(book.id)} className="parent-btn-cream h-[54px] w-[112px] rounded-2xl text-lg"
              onClick={() => void remove(book, true)}>{busy.has(book.id) ? '확인 중…' : '다시 확인'}</button>}
            <button disabled={busy.has(book.id)} className="h-[54px] w-[106px] text-lg text-[var(--parent-danger-ink)] disabled:opacity-60"
              onClick={() => chooseTarget(book)}>{uncertain ? '다시 삭제' : '삭제'}</button>
          </article>
        })}
      </div>
      {notice && <div className="fixed bottom-[26px] left-1/2 flex -translate-x-1/2 items-center gap-4 rounded-full bg-slate-800 px-6 text-lg text-white">
        {notice.kind === 'deleted' ? <span role="status" className="py-2">✓ 동화책을 삭제했어요</span> : <>
          <span role="alert"><span aria-hidden className="mr-2 inline-block size-6 rounded-full bg-[var(--parent-danger-ink)] text-center">!</span>
            동화책을 삭제하지 못했어요</span>
          <button className="h-12 text-green-200" onClick={() => chooseTarget(notice.book)}>다시 시도</button>
        </>}
      </div>}
    </div>
    <PaperModal open={!!target} danger pending={target ? busy.has(target.book.id) : false}
      title={`‘${target?.book.title}’ 동화책을 ${target?.token ? '다시 ' : ''}삭제할까요?`}
      description="이 책과 책에 그린 그림이 함께 삭제돼요. 다른 책과 마스코트는 남아요. 삭제하면 되돌릴 수 없어요."
      confirmLabel={target && busy.has(target.book.id) ? '삭제 중…' : target?.token ? '동화책 다시 삭제' : '동화책 삭제'}
      onCancel={() => setTarget(null)} onConfirm={() => { if (target) void remove(target.book) }} />
  </section>
}
