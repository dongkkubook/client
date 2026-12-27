import { afterEach, expect, test } from 'vitest'
import { clearPendingBookDelete, setPendingBookDelete, setPendingProfileDelete, useSession } from './session'

afterEach(() => { useSession.setState(useSession.getInitialState()) })

test('공용 세션은 프로필, 낭독 목소리, 안전 수준이 모두 비어 있는 상태로 시작한다', () => {
  expect(useSession.getInitialState()).toStrictEqual({
    profile: null,
    voiceId: null,
    safetyMode: null,
    pendingProfileDeletes: new Set(),
    pendingSafety: new Map(),
    pendingBookDeletes: new Map(),
    friendPicks: new Map(),
    friendLists: new Map(),
  })
})

test('아이별 삭제 확인 기록은 중복 없이 남기고 해당 아이의 확인이 끝나면 해제한다', () => {
  setPendingProfileDelete('a', true)
  setPendingProfileDelete('b', true)
  setPendingProfileDelete('a', true)
  expect(useSession.getState().pendingProfileDeletes).toEqual(new Set(['a', 'b']))
  setPendingProfileDelete('a', false)
  expect(useSession.getState().pendingProfileDeletes).toEqual(new Set(['b']))
})

test('자녀별 미확정 책을 누적하고 개별 확정하거나 기존 전체 정리를 지원한다', () => {
  const first = setPendingBookDelete('a', 'one')!
  setPendingBookDelete('a', 'two')
  expect([...useSession.getState().pendingBookDeletes.get('a')!.keys()]).toEqual(['one', 'two'])
  expect(clearPendingBookDelete('a', 'one', {})).toBe(false)
  expect(clearPendingBookDelete('a', 'one', first)).toBe(true)
  expect([...useSession.getState().pendingBookDeletes.get('a')!.keys()]).toEqual(['two'])
  setPendingBookDelete('b', 'three')
  setPendingBookDelete('a', null)
  expect(useSession.getState().pendingBookDeletes.has('a')).toBe(false)
  expect(useSession.getState().pendingBookDeletes.get('b')?.has('three')).toBe(true)
})
