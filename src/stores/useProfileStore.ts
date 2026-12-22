import { create } from 'zustand'

// FR-10 화면용 모델. 서버의 프로필 API 계약과 분리한다.
export type Profile = {
  nickname: string
  ageGroup: '5' | '6-7'
}

export type SafetyMode = 'strict' | 'standard'

type ProfileSelection = {
  profile: Profile
  voiceId?: string | null
  safetyMode?: SafetyMode
}

type ProfileStore = {
  profile: Profile | null
  voiceId: string | null
  safetyMode: SafetyMode | null
  selectProfile: (selection: ProfileSelection) => void
  clearProfile: () => void
}

const emptyProfile = { profile: null, voiceId: null, safetyMode: null }

export const useProfileStore = create<ProfileStore>((set) => ({
  ...emptyProfile,
  selectProfile: ({ profile, voiceId, safetyMode }) =>
    set({
      profile,
      voiceId: voiceId ?? null,
      safetyMode: safetyMode ?? (profile.ageGroup === '5' ? 'strict' : 'standard'),
    }),
  clearProfile: () => set(emptyProfile),
}))
