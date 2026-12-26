// 고른 아이의 완성한 책. 아이가 바뀔 때, 부모 팝업이 닫힐 때, 홈을 드나들 때, 인터넷이 다시 연결될 때 서버에서 다시 읽는다.
import { useEffect, useState } from 'react'
import { booksClient } from '../parent/books/booksClient'
import { profileRequest } from '../parent/profileRequest'
import { demoBooks, type ShelfEntry } from './data/myBooks'

const NONE: readonly ShelfEntry[] = []

export function useKidBooks(child: string | undefined, covered: boolean, atHome: boolean) {
  const [demo] = useState(() => demoBooks(window.location.search, import.meta.env.DEV))
  const [saved, setSaved] = useState<{ child: string; books: readonly ShelfEntry[] }>()

  useEffect(() => {
    if (!child || covered) return
    let request: AbortController | undefined
    const read = () => {
      request?.abort()
      const { signal } = (request = new AbortController())
      profileRequest(signal, (s) => booksClient.books(child, s)).then(
        (books) => { if (!signal.aborted) setSaved({ child, books }) },
        // 읽지 못하면 마지막 목록을 그대로 둔다
        () => {},
      )
    }
    read()
    window.addEventListener('online', read)
    return () => {
      request?.abort()
      window.removeEventListener('online', read)
    }
  }, [child, covered, atHome])

  if (!child) return demo
  return saved?.child === child ? saved.books : NONE
}
