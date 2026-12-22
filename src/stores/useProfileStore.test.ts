import { afterEach, expect, it } from 'vitest'
import { useProfileStore } from './useProfileStore'

const { getState } = useProfileStore
const profile = { nickname: '별', ageGroup: '6-7' } as const

afterEach(() => getState().clearProfile())

it('부모가 선택한 설정을 우선하고 프로필 전환 시 이전 목소리와 설정을 지운다', () => {
  getState().selectProfile({ profile, voiceId: 'test', safetyMode: 'strict' })
  expect(getState()).toMatchObject({ voiceId: 'test', safetyMode: 'strict' })
  getState().selectProfile({ profile: { ...profile, nickname: '달' } })
  expect(getState()).toMatchObject({ voiceId: null, safetyMode: 'standard' })
})

it('5세는 초엄격으로 시작하며 로그아웃 시 공용 상태를 비운다', () => {
  getState().selectProfile({ profile: { ...profile, ageGroup: '5' }, voiceId: 'test' })
  expect(getState().safetyMode).toBe('strict')
  getState().clearProfile()
  expect(getState()).toMatchObject({ profile: null, voiceId: null, safetyMode: null })
})
