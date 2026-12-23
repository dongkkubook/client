import { create } from 'zustand'

// 프로필 API가 확정되면 생성된 타입으로 연결한다.
export const useSession = create<Record<'profile' | 'voiceId' | 'safetyMode', unknown>>(() => ({
  profile: null,
  voiceId: null,
  safetyMode: null,
}))
