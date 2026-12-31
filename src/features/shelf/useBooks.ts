// 고른 아이의 완성한 책. 아이가 바뀔 때, 부모 팝업이 닫힐 때, 홈을 드나들 때, 인터넷이 다시 연결될 때 서버에서 다시 읽는다.
import { useEffect, useState } from 'react'
import { booksClient } from '../../api/booksClient'
import type { Keep } from '../../api/offline'
import { demoBooks, type ShelfEntry } from './books'

const NONE: readonly ShelfEntry[] = []

/** 앱을 켤 때 끊겨 있어 아직 찾지 못한 아이 (app/useSavedChild.ts) */
type Late<P extends { id: string }> = {
  /** 로그인했는데 누가 쓰는지 아직 모른다 */
  unknown: boolean
  find: (signal: AbortSignal) => Promise<P | undefined>
  resume: (profile: P | undefined) => void
}

export function useBooks<P extends { id: string }>(child: string | undefined, { unknown, find, resume }: Late<P>, covered: boolean, atHome: boolean, atBare: boolean, keep: Keep) {
  const [demo] = useState(() => demoBooks(window.location.search, import.meta.env.DEV))
  const [saved, setSaved] = useState<{ child: string; books: readonly ShelfEntry[] }>()
  /** 책을 아직 못 받아 빈 책장을 보고 있다. 책이 없는 줄 알지 않게, 받을 때까지 구름을 띄운다 */
  const waits = atBare && (child ? saved?.child !== child : unknown)

  useEffect(() => {
    if (covered || !(child || waits)) return
    let request: AbortController | undefined
    const read = () => {
      request?.abort()
      const { signal } = (request = new AbortController())
      const ask = async () => {
        const late = child ? undefined : await find(signal)
        const id = child ?? late?.id
        return { late, now: id ? { child: id, books: await booksClient.books(id, signal) } : undefined }
      }
      ;(waits ? keep(ask, signal) : ask()).then(
        ({ late, now }) => {
          if (signal.aborted) return
          if (now) setSaved(now)
          if (!child) resume(late)
        },
        // 읽지 못하면 마지막 목록을 그대로 둔다
        () => {},
      )
    }
    read()
    // 구름이 쉬는 동안에는 구름이 스스로 다시 한다
    if (!waits) window.addEventListener('online', read)
    return () => {
      request?.abort()
      window.removeEventListener('online', read)
    }
  }, [child, covered, atHome, waits, keep, find, resume])

  // 누구인지 모르는 동안 예시 책을 보이면 제 책으로 안다
  if (!child) return unknown ? NONE : demo
  return saved?.child === child ? saved.books : NONE
}
