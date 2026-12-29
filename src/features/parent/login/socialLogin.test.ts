import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { listenForLogin } from '../../../native/loginWindow'
import { LoginCancelled } from './loginClient'
import { socialLogin } from './socialLogin'

type Handler = (event: { url: string }) => void
const native = vi.hoisted(() => ({
  on: true, handlers: new Map<string, (event: { url: string }) => void>(), open: vi.fn(), removed: 0,
}))
const listen = vi.hoisted(() => (name: string, handler: (event: { url: string }) => void) => {
  native.handlers.set(name, handler)
  return Promise.resolve({ remove: () => { native.removed++ } })
})
vi.mock('@capacitor/core', () => ({ Capacitor: { isNativePlatform: () => native.on } }))
vi.mock('@capacitor/app', () => ({ App: { addListener: listen } }))
vi.mock('@capacitor/browser', () => ({ Browser: { addListener: listen, open: native.open } }))
vi.mock('@aparajita/capacitor-secure-storage', () => ({ SecureStorage: {} }))

const send = vi.fn<typeof fetch>()
const start = (signal = new AbortController().signal) => socialLogin.startLogin('kakao', signal)
const opened = async () => {
  await vi.waitFor(() => expect(native.open).toHaveBeenCalled())
  return new URL(native.open.mock.calls[0][0].url)
}
const comeBack = (query: string) => (native.handlers.get('appUrlOpen') as Handler)({ url: `com.dongkkubook.app://login?${query}` })

beforeEach(() => {
  native.on = true
  listenForLogin()
  native.removed = 0
  native.open.mockReset().mockResolvedValue(undefined)
  send.mockReset().mockResolvedValue(Response.json({ access_token: 'a', refresh_token: 'r', expires_in: 3600 }))
  vi.stubEnv('VITE_API_BASE_URL', 'http://localhost:8000')
  vi.stubGlobal('fetch', send)
})
afterEach(() => {
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
})

test('소셜 창을 열고, 돌아온 코드와 처음 만든 verifier로 토큰을 받는다', async () => {
  const login = start()
  const url = await opened()
  expect(url.pathname).toBe('/v1/auth/kakao/start')
  expect(url.searchParams.get('return_to')).toBe('com.dongkkubook.app://login')
  comeBack('code=ticket')
  expect(await login).toEqual({ provider: 'kakao', accessToken: 'a', refreshToken: 'r' })

  const [sentTo, init] = send.mock.calls[0]
  expect(String(sentTo)).toBe('http://localhost:8000/v1/auth/login')
  const { code, verifier } = JSON.parse(String(init?.body))
  expect(code).toBe('ticket')
  expect(verifier).toMatch(/^[\w-]{43}$/)
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier))
  expect(url.searchParams.get('challenge')).toBe(Buffer.from(hash).toString('base64url'))
  await vi.waitFor(() => expect(native.removed).toBe(1))
})

test('취소와 실패를 구분한다', async () => {
  const cancelled = start()
  await opened()
  comeBack('error=LOGIN_CANCELLED')
  await expect(cancelled).rejects.toBeInstanceOf(LoginCancelled)

  native.open.mockClear()
  const failed = start()
  await opened()
  comeBack('error=SOCIAL_LOGIN_UNAVAILABLE')
  await expect(failed).rejects.not.toBeInstanceOf(LoginCancelled)
  expect(send).not.toHaveBeenCalled()
})

test('창을 그냥 닫으면 취소이고, 닫힘 알림 뒤에 주소가 와도 로그인된다', async () => {
  const closed = start()
  await opened()
  native.handlers.get('browserFinished')!({ url: '' })
  await expect(closed).rejects.toBeInstanceOf(LoginCancelled)

  native.open.mockClear()
  const late = start()
  await opened()
  native.handlers.get('browserFinished')!({ url: '' })
  comeBack('code=ticket')
  await expect(late).resolves.toMatchObject({ accessToken: 'a' })
})

test('로그인 화면에서 취소하면 늦게 돌아온 코드를 쓰지 않는다', async () => {
  const stop = new AbortController()
  const login = start(stop.signal)
  await opened()
  stop.abort()
  await expect(login).rejects.toMatchObject({ name: 'AbortError' })
  comeBack('code=old')
  expect(send).not.toHaveBeenCalled()

  // 늦게 온 옛 코드가 다음 로그인에 섞이지 않는다
  native.open.mockClear()
  const next = start()
  await opened()
  comeBack('code=new')
  await expect(next).resolves.toMatchObject({ accessToken: 'a' })
  expect(send).toHaveBeenCalledOnce()
  expect(JSON.parse(String(send.mock.calls[0][1]?.body)).code).toBe('new')
})

test('브라우저에서는 새 창이 돌려준 값을 받고, 창이 막히면 실패한다', async () => {
  native.on = false
  const popup = vi.spyOn(window, 'open').mockReturnValue(window)
  const login = start()
  await vi.waitFor(() => expect(popup).toHaveBeenCalled())
  expect(new URL(String(popup.mock.calls[0][0])).searchParams.get('return_to')).toBe(`${location.origin}/login`)
  const channel = new BroadcastChannel('dongkkubook.login')
  channel.postMessage('?code=ticket')
  await expect(login).resolves.toMatchObject({ refreshToken: 'r' })
  channel.close()

  popup.mockReturnValue(null)
  await expect(start()).rejects.toThrow('막혔습니다')
  popup.mockRestore()
})
