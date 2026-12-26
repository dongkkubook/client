import { create } from 'zustand'

export type SafetyLevel = 'respect_imagination' | 'balanced_protection' | 'active_protection'

type Session = Record<'profile' | 'voiceId' | 'safetyMode', unknown> & {
  pendingSafety: ReadonlyMap<string, SafetyLevel>
  pendingBookDeletes: ReadonlyMap<string, { bookId: string }>
}

// 프로필 API가 확정되면 생성된 타입으로 연결한다.
export const useSession = create<Session>(() => ({
  profile: null,
  voiceId: null,
  safetyMode: null,
  pendingSafety: new Map(),
  pendingBookDeletes: new Map(),
}))

export function setPendingBookDelete(childId: string, bookId: string | null) {
  useSession.setState(state => {
    const pendingBookDeletes = new Map(state.pendingBookDeletes)
    if (bookId === null) pendingBookDeletes.delete(childId)
    else pendingBookDeletes.set(childId, { bookId })
    return { pendingBookDeletes }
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
