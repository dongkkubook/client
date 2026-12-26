import { create } from 'zustand'

export type SafetyLevel = 'respect_imagination' | 'balanced_protection' | 'active_protection'

type Session = Record<'profile' | 'voiceId' | 'safetyMode', unknown> & {
  pendingSafety: ReadonlyMap<string, SafetyLevel>
}

// 프로필 API가 확정되면 생성된 타입으로 연결한다.
export const useSession = create<Session>(() => ({
  profile: null,
  voiceId: null,
  safetyMode: null,
  pendingSafety: new Map(),
}))

export function setPendingSafety(childId: string, level: SafetyLevel | null) {
  useSession.setState(state => {
    const pendingSafety = new Map(state.pendingSafety)
    if (level === null) pendingSafety.delete(childId)
    else pendingSafety.set(childId, level)
    return { pendingSafety }
  })
}
