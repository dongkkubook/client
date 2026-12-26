import { useEffect, useState } from 'react'
import { apiRequest } from '../../api/request'
import type { components } from '../../api/schema'
import { PaperPanel, PaperShell } from '../../components/paper'
import type { ShelfBook } from './BookShelf'
import { coverUrl } from './booksClient'
import { uuid } from './profileClient'
import { StageBackdrop } from './ParentSurface'
import { useVoicePlayback } from './useVoicePlayback'

type Props = { childId: string; book: ShelfBook; onClose: () => void }
type Page = { lines: string[]; background: string | null; actors: string[]; narration: string | null }

async function readPages(id: string, signal: AbortSignal): Promise<Page[]> {
  if (!uuid.test(id)) throw new Error('INVALID_REQUEST')
  const data = await apiRequest(`/v1/stories/${id}/book`, { signal }) as components['schemas']['Book']
  if (data?.id !== id || !Array.isArray(data.pages) || !data.pages.length) throw new Error('INVALID_RESPONSE')
  return data.pages.map(page => {
    if (!Array.isArray(page?.lines) || page.lines.some(line => typeof line !== 'string') ||
        !Array.isArray(page.actors)) throw new Error('INVALID_RESPONSE')
    return {
      lines: page.lines,
      background: coverUrl(page.background?.url),
      actors: page.actors.flatMap(actor => coverUrl(actor?.asset?.cutout_url ?? null) ?? []),
      narration: page.narration?.status === 'ready' ? coverUrl(page.narration.url) : null,
    }
  })
}

export function BookReader(props: Props) {
  return <OpenedBook key={props.childId + '/' + props.book.id} {...props} />
}

const button = 'parent-btn-cream min-h-14 min-w-32 rounded-2xl px-6 text-xl font-bold disabled:opacity-40'

function OpenedBook({ book, onClose }: Props) {
  const [pages, setPages] = useState<Page[] | 'error' | null>(null)
  const [attempt, setAttempt] = useState(0)
  const [index, setIndex] = useState(0)
  const playback = useVoicePlayback()
  useEffect(() => {
    const controller = new AbortController()
    const { signal } = controller
    readPages(book.id, signal).then(
      result => { if (!signal.aborted) setPages(result) },
      () => { if (!signal.aborted) setPages('error') },
    )
    return () => controller.abort()
  }, [attempt, book.id])

  const turn = (next: number) => { playback.stop(); setIndex(next) }
  const page = Array.isArray(pages) ? pages[index] : null
  return <PaperShell>
    <div data-screen="W-17" className="relative size-full p-12 text-[var(--text-primary)]">
      <StageBackdrop dim="var(--parent-dim-login)" />
      <PaperPanel className="flex size-full flex-col gap-6 p-10">
        <header className="flex items-center justify-between gap-8">
          <h1 className="truncate text-[32px] font-black">{book.title}</h1>
          <button className={button} onClick={onClose}>닫기</button>
        </header>
        {pages === 'error' ? <div className="m-auto space-y-6 text-center text-2xl">
          <p role="alert">동화책을 불러오지 못했어요.</p>
          <button className={button} onClick={() => { setPages(null); setAttempt(n => n + 1) }}>다시 시도</button>
        </div> : page && pages ? <>
          <div key={index} className="grid min-h-0 flex-1 grid-cols-2 overflow-hidden rounded-3xl border-2 border-[var(--paper-stitch)]">
            <div className="relative grid place-items-center bg-[var(--parent-badge-mint)]">
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-8 bg-[var(--paper-cream)] p-8">
                <img alt="" className="w-40" src="/assets/parent/book-logo-crayon-and-book.svg" />
                <p className="line-clamp-3 max-w-full text-center text-3xl font-black break-words">{book.title}</p>
              </div>
              {(page.background || book.cover) && <img alt="" referrerPolicy="no-referrer" className="absolute size-full object-cover"
                src={page.background ?? book.cover ?? undefined} onError={e => { e.currentTarget.hidden = true }} />}
              <div className="absolute inset-x-4 bottom-12 flex h-2/5 justify-center gap-4">
                {page.actors.map((src, i) => <img key={i} alt="" referrerPolicy="no-referrer" className="min-w-0 object-contain"
                  src={src} onError={e => { e.currentTarget.hidden = true }} />)}
              </div>
            </div>
            <div className="overflow-auto bg-[var(--paper-cream)] p-10 text-[27px] leading-relaxed break-words">
              {page.lines.map((line, i) => <p key={i}>{line}</p>)}
            </div>
          </div>
          <footer className="flex items-center justify-between gap-4">
            <button className={button} disabled={!index} onClick={() => turn(index - 1)}>이전 장</button>
            <span aria-live="polite" className="text-xl">{index + 1} / {pages.length}</span>
            {page.narration && <button className={button} onClick={() => playback.toggle(String(index), page.narration)}>
              {playback.playing ? '그만 듣기' : '듣기'}</button>}
            {playback.failed && <p role="alert">낭독을 재생하지 못했어요.</p>}
            <button className={button} disabled={index + 1 === pages.length} onClick={() => turn(index + 1)}>다음 장</button>
          </footer>
        </> : <p role="status" className="m-auto text-2xl">동화책을 펼치고 있어요.</p>}
      </PaperPanel>
    </div>
  </PaperShell>
}
