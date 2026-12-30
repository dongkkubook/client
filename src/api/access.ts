import { clearLogin, readLogin, saveLogin } from '../native/savedLogin'
import { useSession } from '../stores/session'
import { testToken } from './testToken'

// 비밀 값은 라우터 기록, 화면 상태에 넣지 않는다. 갱신 토큰만 기기의 암호화된 저장소에 둔다.
let access = testToken?.trim() || undefined
let refresh: string | undefined
let provider = access ? '팀 테스트' : undefined
let revision = 0
const listeners = new Set<() => void>()

export const currentAccess = () => access
export const currentRefresh = () => refresh
export const hasLogin = () => Boolean(access || refresh)
export const currentProvider = () => provider
export const sessionRevision = () => revision
export function subscribeToSessionEnd(listener: () => void) {
  listeners.add(listener)
  return () => { listeners.delete(listener) }
}

/** 앱을 켤 때 한 번. 저장해 둔 로그인이 있으면 이어 쓰고, 첫 요청 때 새 토큰을 받는다 */
export async function loadLogin() {
  const saved = await readLogin()
  if (!saved) return
  access = undefined
  refresh = saved.refreshToken
  provider = saved.provider
}

export function startSession(token: string, name: string, refreshToken?: string) {
  if (!token.trim()) return false
  useSession.setState(useSession.getInitialState())
  access = token.trim()
  refresh = refreshToken
  provider = name
  revision++
  void (refresh ? saveLogin({ refreshToken: refresh, provider: name }) : clearLogin())
  return true
}

/** 같은 로그인의 토큰만 새것으로 바꾼다 */
export function renewSession(expected: number, token: string, refreshToken: string) {
  if (revision !== expected || !provider) return false
  access = token
  refresh = refreshToken
  void saveLogin({ refreshToken, provider })
  return true
}

export function endSession(expected: number) {
  if (revision !== expected) return
  access = undefined
  refresh = undefined
  provider = undefined
  void clearLogin()
  useSession.setState(useSession.getInitialState())
  revision++
  for (const listener of listeners) listener()
}
