import { useEffect, useEffectEvent, useRef, useState } from 'react'
import { PaperModal } from '../../components/paper'
import { setPendingBookDelete, useSession } from '../../stores/session'
import { shelfLook } from '../kid/data/books'
import type { ChildProfile } from './ChildProfiles'
import type { BooksClient } from './ParentPanels'
import { profileRequest } from './profileRequest'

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
  acceptBook?: (book: ShelfBook) => boolean
  isRemoved: (id: string) => boolean
  onRead: (book: ShelfBook) => void
  onRemoved: (id: string) => void
}

type Notice = { kind: 'deleted' } | { kind: 'failed' | 'unknown'; book: ShelfBook }

export function BookShelf({ child, client, acceptBook, isRemoved, onRead, onRemoved }: Props) {
  const [books, setBooks] = useState<readonly ShelfBook[] | 'error' | null>(null)
  const [attempt, setAttempt] = useState(0)
  const [target, setTarget] = useState<ShelfBook | null>(null)
  const [notice, setNotice] = useState<Notice | null>(null)
  const [pending, setPending] = useState(false)
  const request = useRef<AbortController | null>(null)

  const loaded = useEffectEvent((result: readonly ShelfBook[]) => {
    if (acceptBook) result = result.filter(acceptBook)
    setBooks(result)
    const pending = useSession.getState().pendingBookDeletes.get(child.id)
    if (!pending) return
    const book = result.find(b => b.id === pending.bookId)
    if (book) {
      setNotice({ kind: 'unknown', book })
      return
    }
    setPendingBookDelete(child.id, null)
    setNotice({ kind: 'deleted' })
    onRemoved(pending.bookId)
  })
  useEffect(() => {
    const controller = new AbortController()
    const { signal } = controller
    profileRequest(signal, s => client.books(child.id, s)).then(
      result => { if (!signal.aborted) loaded(result) },
      () => { if (!signal.aborted) setBooks('error') },
    )
    return () => controller.abort()
  }, [child.id, client, attempt])

  useEffect(() => () => request.current?.abort(), [])
  const reconnect = useEffectEvent(() => {
    if (notice?.kind === 'unknown') void remove(notice.book, true)
    else if (books === 'error') setAttempt(n => n + 1)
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

  async function deleteOrVerify(id: string, signal: AbortSignal, verifyOnly: boolean) {
    if (!verifyOnly) {
      try {
        return await profileRequest(signal, s => client.deleteBook(child.id, id, s))
      } catch {
        if (signal.aborted) return
      }
    }
    // 목록 조회가 삭제보다 먼저 끝날 수 있어 책이 남아 있어도 실패로 단정하지 않는다.
    const current = await profileRequest(signal, s => client.books(child.id, s)).catch(() => null)
    if (!current || current.some(book => book.id === id)) return 'unknown'
    return 'deleted'
  }

  async function remove(book: ShelfBook, verifyOnly = false) {
    if (request.current) return
    const controller = new AbortController()
    const { signal } = controller
    request.current = controller
    setPending(true)
    if (!verifyOnly) setPendingBookDelete(child.id, book.id)
    const deletion = useSession.getState().pendingBookDeletes.get(child.id)
    const result = await deleteOrVerify(book.id, signal, verifyOnly)
    if (signal.aborted || !result) return
    request.current = null
    setPending(false)
    setTarget(null)
    if (!deletion || deletion !== useSession.getState().pendingBookDeletes.get(child.id)) {
      setNotice(null)
      return
    }
    if (result !== 'unknown') setPendingBookDelete(child.id, null)
    if (result === 'deleted') {
      setBooks(previous => previous && previous !== 'error' ? previous.filter(b => b.id !== book.id) : previous)
      setNotice({ kind: 'deleted' })
      onRemoved(book.id)
    } else {
      setNotice({ kind: result, book })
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
        {visible.map(book => <article key={book.id} className="flex items-center gap-6 rounded-[24px] border border-[var(--paper-stitch)] bg-[var(--paper-cream)] px-4 py-3">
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
            <p className="mt-2 text-lg text-[var(--parent-subtext-muted)]">{book.date}</p></div>
          <button disabled={pending || (notice?.kind === 'unknown' && notice.book.id === book.id)}
            className="h-[54px] w-[156px] rounded-2xl bg-[var(--parent-badge-mint)] text-lg disabled:opacity-60"
            onClick={() => onRead(book)}>다시 보기</button>
          <button disabled={pending || notice?.kind === 'unknown'} className="h-[54px] w-[106px] text-lg text-[var(--parent-danger-ink)] disabled:opacity-60"
            onClick={() => setTarget(book)}>삭제</button>
        </article>)}
      </div>
      {notice && <div className="fixed bottom-[26px] left-1/2 flex -translate-x-1/2 items-center gap-4 rounded-full bg-slate-800 px-6 text-lg text-white">
        {notice.kind === 'deleted' ? <span role="status" className="py-2">✓ 동화책을 삭제했어요</span> : <>
          <span role="alert"><span aria-hidden className="mr-2 inline-block size-6 rounded-full bg-[var(--parent-danger-ink)] text-center">!</span>
            {notice.kind === 'unknown' ? '삭제 여부를 확인하지 못했어요' : '동화책을 삭제하지 못했어요'}</span>
          <button className="h-12 text-green-200" disabled={pending}
            onClick={() => notice.kind === 'unknown' ? void remove(notice.book, true) : setTarget(notice.book)}>
            {notice.kind === 'unknown' ? '다시 확인' : '다시 시도'}</button>
        </>}
      </div>}
    </div>
    <PaperModal open={!!target} danger pending={pending} title={'‘' + target?.title + '’ 동화책을 삭제할까요?'}
      description="이 책과 책에 그린 그림이 함께 삭제돼요. 다른 책과 마스코트는 남아요. 삭제하면 되돌릴 수 없어요."
      confirmLabel={pending ? '삭제 중…' : '동화책 삭제'} onCancel={() => setTarget(null)}
      onConfirm={() => { if (target) void remove(target) }} />
  </section>
}
