import { useSession } from '../stores/session'
import { testToken } from './testToken'

// 비밀 값은 라우터 기록, 저장소, 화면 상태에 넣지 않는다.
let access = testToken?.trim() || undefined
let provider = access ? '팀 테스트' : undefined
let revision = 0
const listeners = new Set<() => void>()

export const currentAccess = () => access
export const currentProvider = () => provider
export const sessionRevision = () => revision
export function subscribeToSessionEnd(listener: () => void) {
  listeners.add(listener)
  return () => { listeners.delete(listener) }
}

export function startSession(token: string, name: string) {
  if (!token.trim()) return false
  useSession.setState(useSession.getInitialState())
  access = token.trim()
  provider = name
  revision++
  return true
}

export function endSession(expected: number) {
  if (revision !== expected) return
  access = undefined
  provider = undefined
  useSession.setState(useSession.getInitialState())
  revision++
  for (const listener of listeners) listener()
}
