import { expect, test } from 'vitest'
import { setPendingProfileDelete, useSession } from './session'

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

test('아이별 삭제 확인 기록은 중복 없이 남기고 해당 아이의 확인이 끝나면 해제한다', () => {
  try {
    setPendingProfileDelete('a', true)
    setPendingProfileDelete('b', true)
    setPendingProfileDelete('a', true)
    expect(useSession.getState().pendingProfileDeletes).toEqual(new Set(['a', 'b']))
    setPendingProfileDelete('a', false)
    expect(useSession.getState().pendingProfileDeletes).toEqual(new Set(['b']))
  } finally {
    useSession.setState(useSession.getInitialState())
  }
})
