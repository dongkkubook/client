import { create } from 'zustand'

export type SafetyLevel = 'respect_imagination' | 'balanced_protection' | 'active_protection'

type Session = Record<'profile' | 'voiceId' | 'safetyMode', unknown> & {
  removedBooks: ReadonlyMap<string, ReadonlySet<string>>
  pendingProfileDeletes: ReadonlySet<string>
  pendingSafety: ReadonlyMap<string, SafetyLevel>
  pendingBookDeletes: ReadonlyMap<string, ReadonlyMap<string, object>>
}

// 프로필 API가 확정되면 생성된 타입으로 연결한다.
export const useSession = create<Session>(() => ({
  profile: null,
  voiceId: null,
  safetyMode: null,
  removedBooks: new Map(),
  pendingProfileDeletes: new Set(),
  pendingSafety: new Map(),
  pendingBookDeletes: new Map(),
}))

export function setPendingBookDelete(childId: string, bookId: string | null) {
  if (bookId === null) {
    useSession.setState(state => {
      const pendingBookDeletes = new Map(state.pendingBookDeletes)
      pendingBookDeletes.delete(childId)
      return { pendingBookDeletes }
    })
    return undefined
  }
  const token = useSession.getState().pendingBookDeletes.get(childId)?.get(bookId) ?? {}
  useSession.setState(state => {
    const pendingBookDeletes = new Map(state.pendingBookDeletes)
    const books = new Map(pendingBookDeletes.get(childId))
    books.set(bookId, token)
    pendingBookDeletes.set(childId, books)
    return { pendingBookDeletes }
  })
  return token
}

export function clearPendingBookDelete(childId: string, bookId: string, expected: object) {
  let cleared = false
  useSession.setState(state => {
    const current = state.pendingBookDeletes.get(childId)
    const token = current?.get(bookId)
    if (token !== expected) return state
    cleared = true
    const pendingBookDeletes = new Map(state.pendingBookDeletes)
    const books = new Map(current)
    books.delete(bookId)
    if (books.size) pendingBookDeletes.set(childId, books)
    else pendingBookDeletes.delete(childId)
    return { pendingBookDeletes }
  })
  return cleared
}

export function setPendingSafety(childId: string, level: SafetyLevel | null) {
  useSession.setState(state => {
    const pendingSafety = new Map(state.pendingSafety)
    if (level === null) pendingSafety.delete(childId)
    else pendingSafety.set(childId, level)
    return { pendingSafety }
  })
}

export function setPendingProfileDelete(childId: string, pending: boolean) {
  useSession.setState(state => {
    const pendingProfileDeletes = new Set(state.pendingProfileDeletes)
    if (pending) pendingProfileDeletes.add(childId)
    else pendingProfileDeletes.delete(childId)
    return { pendingProfileDeletes }
  })
}

// 서버 목록이 삭제보다 먼저 만들어졌어도 이미 지운 책이 되살아나지 않게 한다.
export function markBookRemoved(childId: string, id: string) {
  useSession.setState(state => {
    const removedBooks = new Map(state.removedBooks)
    removedBooks.set(childId, new Set(removedBooks.get(childId)).add(id))
    return { removedBooks }
  })
}

export function forgetBooks(childId: string) {
  useSession.setState(state => {
    const removedBooks = new Map(state.removedBooks)
    removedBooks.delete(childId)
    return { removedBooks }
  })
}
