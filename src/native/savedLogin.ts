import { SecureStorage } from '@aparajita/capacitor-secure-storage'
import { Capacitor } from '@capacitor/core'

export interface SavedLogin { refreshToken: string; provider: string }

const KEY = 'login'
// 브라우저에는 암호화해 둘 곳이 없어서 남기지 않는다. 새로고침하면 다시 로그인한다
const usable = () => Capacitor.isNativePlatform()

// 저장과 지우기가 겹쳐도 부른 순서대로 끝나게 한다
let last: Promise<unknown> = Promise.resolve()
const inOrder = (work: () => Promise<unknown>) => {
  last = last.then(work).catch(() => {})
  return last
}

/** 기기에 암호화해 둔 로그인. 못 읽으면 없는 것으로 본다 */
export async function readLogin(): Promise<SavedLogin | undefined> {
  if (!usable()) return
  try {
    const saved = JSON.parse(String(await SecureStorage.get(KEY)))
    if (typeof saved?.refreshToken === 'string' && typeof saved.provider === 'string') return saved
  } catch {
    // 저장한 것이 없거나 깨졌으면 다시 로그인한다
  }
}

export const saveLogin = (login: SavedLogin) =>
  usable() ? inOrder(() => SecureStorage.set(KEY, JSON.stringify(login))) : Promise.resolve()

export const clearLogin = () => usable() ? inOrder(() => SecureStorage.remove(KEY)) : Promise.resolve()
