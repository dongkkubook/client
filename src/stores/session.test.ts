import { expect, test } from 'vitest'
import { useSession } from './session'

test('공용 세션은 프로필, 낭독 목소리, 안전 수준이 모두 비어 있는 상태로 시작한다', () => {
  expect(useSession.getInitialState()).toStrictEqual({
    profile: null,
    voiceId: null,
    safetyMode: null,
    pendingProfileDeletes: new Set(),
    pendingSafety: new Map(),
    pendingBookDeletes: new Map(),
  })
})
