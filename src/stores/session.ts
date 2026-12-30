import { create } from 'zustand'
import type { Command } from '../drawing-engine'

export type SafetyLevel = 'respect_imagination' | 'balanced_protection' | 'active_protection'

/** 한 아이의 내 친구: 액자에 왼쪽부터 걸린 친구의 고유 번호와, 그중 직접 그린 친구의 이름(같은 자리)과 그림(그리기 명령) */
export type FriendList = { ids: readonly string[]; names?: readonly string[]; drawings: ReadonlyMap<string, readonly Command[]> }

type Session = Record<'profile' | 'voiceId' | 'safetyMode', unknown> & {
  pendingProfileDeletes: ReadonlySet<string>
  pendingSafety: ReadonlyMap<string, SafetyLevel>
  pendingBookDeletes: ReadonlyMap<string, ReadonlyMap<string, object>>
  /** 아이 ID별로 정한 친구의 고유 번호. 고른 아이가 없으면 ID 대신 빈 글자를 쓴다 */
  friendPicks: ReadonlyMap<string, string>
  /** 아이 ID별 내 친구. 그린 친구가 없으면 비어 있다 */
  friendLists: ReadonlyMap<string, FriendList>
}

// 프로필 API가 확정되면 생성된 타입으로 연결한다.
export const useSession = create<Session>(() => ({
  profile: null,
  voiceId: null,
  safetyMode: null,
  pendingProfileDeletes: new Set(),
  pendingSafety: new Map(),
  pendingBookDeletes: new Map(),
  friendPicks: new Map(),
  friendLists: new Map(),
}))

const SAVED_CHILD = 'dongkkubook.child'
/** 이 기기에서 마지막으로 고른 아이의 ID. 별명과 나이는 남기지 않는다 */
export function savedChildId() {
  try {
    return localStorage.getItem(SAVED_CHILD) ?? undefined
  } catch {
    return undefined
  }
}
// 로그아웃하면 profile이 비므로 저장한 ID도 함께 지워진다
useSession.subscribe(({ profile }, before) => {
  const id = (profile as { id: string } | null)?.id
  if (id === (before.profile as { id: string } | null)?.id) return
  try {
    if (id) localStorage.setItem(SAVED_CHILD, id)
    else localStorage.removeItem(SAVED_CHILD)
  } catch {
    // 저장소가 막힌 기기에서는 켤 때마다 다시 고른다
  }
})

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

export function setFriendList(childId: string, list: FriendList) {
  useSession.setState(state => ({ friendLists: new Map(state.friendLists).set(childId, list) }))
}

/** 정한 친구를 기억한다. null이면 그 아이의 친구를 모두 지운다 */
export function setFriendPick(childId: string, friendId: string | null) {
  useSession.setState(state => {
    const friendPicks = new Map(state.friendPicks)
    if (friendId !== null) return { friendPicks: friendPicks.set(childId, friendId) }
    const friendLists = new Map(state.friendLists)
    friendPicks.delete(childId)
    friendLists.delete(childId)
    return { friendPicks, friendLists }
  })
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
