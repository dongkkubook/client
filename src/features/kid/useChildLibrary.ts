import { useEffect, useState } from 'react'
import { clearPendingBookDelete, markBookRemoved, setPendingSafety, useSession } from '../../stores/session'
import type { ChildProfile } from '../parent/ChildProfiles'
import type { ShelfBook } from '../parent/BookShelf'
import { booksClient } from '../parent/booksClient'
import { profileClient } from '../parent/profileClient'
import { profileRequest } from '../parent/profileRequest'
import { useKid } from './kidStore'
import { HOME } from './layers/screens/home'
import { SHELF } from './layers/screens/shelf'
import { demoBooks, type ShelfEntry } from './data/books'

function selected() {
  return (useSession.getState().profile as ChildProfile | null)?.id
}

async function syncSafety(childId: string, signal: AbortSignal) {
  const level = useSession.getState().pendingSafety.get(childId)
  if (!level) return
  const children = await profileRequest(signal, s => profileClient.list(s)).catch(() => null)
  const profile = children?.find(child => child.id === childId)
  if (!profile || profile.filterLevel !== level || signal.aborted || selected() !== childId ||
      useSession.getState().pendingSafety.get(childId) !== level) return
  setPendingSafety(childId, null)
  useSession.setState({ profile, safetyMode: level })
}

type Library = { books: ShelfEntry[]; screen: string }
export function useChildLibrary(childId: string | undefined, screen: string) {
  const [library, setLibrary] = useState<Library | null>(() =>
    childId ? null : { books: demoBooks(window.location.search, import.meta.env.DEV), screen })
  const [failed, setFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    if (!childId) return
    const id = childId
    let request: AbortController | undefined
    let timer: ReturnType<typeof setTimeout> | undefined
    let checks = 0
    let opened = false
    const retryDelays = [1000, 2000, 4000, 8000, 16000, 30000]

    async function refresh(verificationOnly = false) {
      request?.abort()
      clearTimeout(timer)
      request = new AbortController()
      const { signal } = request
      const pending = useSession.getState().pendingBookDeletes.get(id)
      const safety = syncSafety(id, signal)
      // 안전 단계만 확인할 때는 책장과 표지 서명 주소를 다시 받지 않는다.
      const list = verificationOnly && opened && !pending
        ? undefined
        : await profileRequest(signal, s => booksClient.books(id, s)).catch(() => null)
      if (signal.aborted || selected() !== id) return
      if (list) {
        for (const [bookId, token] of pending ?? []) {
          if (!list.some(book => book.id === bookId) && clearPendingBookDelete(id, bookId, token)) {
            markBookRemoved(id, bookId)
          }
        }
        const cur = useKid.getState().cur
        // 동화 감상·그리기 도중에는 무대를 다시 만들지 않는다.
        if (!opened || cur === HOME || cur === SHELF) {
          const removed = useSession.getState().removedBooks.get(id)
          const books = list.filter(book => !removed?.has(book.id))
          const nextScreen = !opened ? screen : cur === SHELF && books.length ? SHELF : HOME
          setLibrary(last => last && sameBooks(last.books, books) ? last : { books, screen: nextScreen })
          opened = true
        }
        setFailed(false)
      } else if (!opened) setFailed(true)
      await safety
      if (signal.aborted || selected() !== id) return
      const session = useSession.getState()
      if (checks < retryDelays.length && (session.pendingSafety.has(id) || session.pendingBookDeletes.has(id))) {
        timer = setTimeout(() => void refresh(true), retryDelays[checks++])
      }
    }

    const reconnect = () => { checks = 0; void refresh() }
    const unsubscribe = useKid.subscribe((next, prev) => {
      if (opened && next.cur === HOME && prev.cur && prev.cur !== HOME) reconnect()
    })
    void refresh()
    window.addEventListener('online', reconnect)
    return () => {
      unsubscribe()
      request?.abort()
      clearTimeout(timer)
      window.removeEventListener('online', reconnect)
    }
  }, [childId, screen, attempt])
  return { library, failed, retry: () => { setFailed(false); setAttempt(n => n + 1) } }
}

function sameBooks(previous: ShelfEntry[], current: readonly ShelfBook[]) {
  return previous.length === current.length && previous.every((book, index) => {
    const next = current[index]
    return typeof book !== 'string' && book.id === next.id && book.title === next.title &&
      book.cover === next.cover && book.cutout === next.cutout
  })
}
