// @vitest-environment node
import { beforeEach, expect, it, vi } from 'vitest'

const saved = vi.hoisted(() => ({ readLogin: vi.fn(), saveLogin: vi.fn(), clearLogin: vi.fn() }))
vi.mock('../native/savedLogin', () => saved)
vi.mock('./testToken', () => ({ testToken: undefined }))

const send = vi.fn<typeof fetch>()
const pair = (n: number) => ({ access_token: `access-${n}`, refresh_token: `refresh-${n}`, expires_in: 3600 })
const expired = () => Response.json({ code: 'LOGIN_REQUIRED' }, { status: 401 })
/** 보낸 순서대로 '주소 토큰' */
const calls = () => send.mock.calls.map(([url, init]) =>
  `${new URL(String(url)).pathname} ${new Headers(init?.headers).get('Authorization') ?? '-'}`)
const bodyOf = (n: number) => JSON.parse(String(send.mock.calls[n][1]?.body))

async function open(login = true) {
  vi.resetModules()
  const access = await import('./access')
  const { apiRequest } = await import('./request')
  const { logout } = await import('./authClient')
  if (login) access.startSession('access-1', '카카오', 'refresh-1')
  return { access, apiRequest, logout }
}

beforeEach(() => {
  vi.resetAllMocks()
  vi.stubEnv('VITE_API_BASE_URL', 'http://localhost:8000')
  vi.stubGlobal('fetch', send)
})

it('만료되면 토큰을 갱신하고 하던 요청을 다시 보낸다', async () => {
  const { access, apiRequest } = await open()
  const revision = access.sessionRevision()
  send.mockResolvedValueOnce(expired()).mockResolvedValueOnce(Response.json(pair(2))).mockResolvedValueOnce(Response.json({ ok: 1 }))

  expect(await apiRequest('/v1/children', { method: 'POST', body: { a: 1 } })).toEqual({ ok: 1 })
  expect(calls()).toEqual(['/v1/children Bearer access-1', '/v1/auth/refresh -', '/v1/children Bearer access-2'])
  expect(bodyOf(1)).toEqual({ refresh_token: 'refresh-1' })
  expect(bodyOf(2)).toEqual({ a: 1 })
  expect(saved.saveLogin).toHaveBeenLastCalledWith({ refreshToken: 'refresh-2', provider: '카카오' })
  // 갱신은 로그아웃이 아니므로 화면이 처음으로 돌아가지 않는다
  expect(access.sessionRevision()).toBe(revision)
})

it('여러 요청이 함께 만료돼도 갱신은 한 번만 한다', async () => {
  const { apiRequest } = await open()
  send.mockImplementation(async (url, init) => {
    if (String(url).endsWith('/refresh')) return Response.json(pair(2))
    return new Headers(init?.headers).get('Authorization') === 'Bearer access-2' ? Response.json({}) : expired()
  })
  await Promise.all([1, 2, 3].map(() => apiRequest('/v1/children')))
  expect(calls().filter((call) => call.includes('/refresh'))).toHaveLength(1)
})

it('한 요청을 그만둬도 함께 쓰는 갱신은 끝까지 한다', async () => {
  const { access, apiRequest } = await open()
  let finish!: (response: Response) => void
  send.mockResolvedValueOnce(expired()).mockReturnValueOnce(new Promise((resolve) => { finish = resolve }))
  const stop = new AbortController()
  const request = apiRequest('/v1/children', { signal: stop.signal })
  await vi.waitFor(() => expect(send).toHaveBeenCalledTimes(2))
  stop.abort()
  await expect(request).rejects.toMatchObject({ name: 'AbortError' })
  finish(Response.json(pair(2)))
  await vi.waitFor(() => expect(access.currentAccess()).toBe('access-2'))
})

it('갱신 토큰도 못 쓰면 로그아웃된다', async () => {
  const { access, apiRequest } = await open()
  const ended = vi.fn()
  access.subscribeToSessionEnd(ended)
  send.mockResolvedValueOnce(expired()).mockResolvedValueOnce(Response.json({ code: 'REFRESH_INVALID' }, { status: 401 }))
  await expect(apiRequest('/v1/children')).rejects.toMatchObject({ code: 'LOGIN_REQUIRED', status: 401 })
  expect(ended).toHaveBeenCalledOnce()
  expect(access.hasLogin()).toBe(false)
  expect(saved.clearLogin).toHaveBeenCalled()
})

it.each([
  [() => Promise.reject(new TypeError('offline')), 'NETWORK_ERROR'],
  [async () => Response.json({ code: 'INTERNAL_ERROR' }, { status: 500 }), 'INTERNAL_ERROR'],
  [async () => Response.json({}), 'INVALID_RESPONSE'],
])('갱신하다 연결이 끊기면 로그인은 남겨 둔다 %#', async (answer, code) => {
  const { access, apiRequest } = await open()
  send.mockResolvedValueOnce(expired()).mockImplementationOnce(answer)
  await expect(apiRequest('/v1/children')).rejects.toMatchObject({ code })
  expect(access.currentRefresh()).toBe('refresh-1')
  expect(saved.clearLogin).not.toHaveBeenCalled()
})

it('갱신하는 사이 로그아웃하면 새 토큰을 저장하지 않는다', async () => {
  const { access, apiRequest } = await open()
  send.mockResolvedValueOnce(expired()).mockImplementationOnce(async () => {
    access.endSession(access.sessionRevision())
    return Response.json(pair(2))
  })
  await expect(apiRequest('/v1/children')).rejects.toMatchObject({ code: 'LOGIN_REQUIRED' })
  expect(access.hasLogin()).toBe(false)
  expect(saved.saveLogin).toHaveBeenCalledTimes(1)
})

it('앱을 다시 켜면 저장한 로그인으로 새 토큰부터 받는다', async () => {
  const { access, apiRequest } = await open(false)
  expect(access.hasLogin()).toBe(false)
  saved.readLogin.mockResolvedValue({ refreshToken: 'refresh-1', provider: '네이버' })
  await access.loadLogin()
  expect([access.hasLogin(), access.currentProvider()]).toEqual([true, '네이버'])

  send.mockResolvedValueOnce(Response.json(pair(2))).mockResolvedValueOnce(Response.json({}))
  await apiRequest('/v1/children')
  expect(calls()).toEqual(['/v1/auth/refresh -', '/v1/children Bearer access-2'])
})

it('로그아웃하면 서버의 갱신 토큰을 끊고, 만료됐으면 갱신한 새 토큰을 끊는다', async () => {
  const { logout } = await open()
  const done = () => new Response(null, { status: 204 })
  send.mockResolvedValueOnce(expired()).mockResolvedValueOnce(Response.json(pair(2)))
    .mockImplementation(async () => done())
  await logout()
  expect(bodyOf(send.mock.calls.length - 1)).toEqual({ refresh_token: 'refresh-2' })
})

it('오프라인이어도 로그아웃은 실패하지 않고, 테스트 토큰이면 서버를 부르지 않는다', async () => {
  const { access, logout } = await open()
  send.mockRejectedValue(new TypeError('offline'))
  await expect(logout()).resolves.toBeUndefined()
  send.mockClear()
  access.startSession('test', '팀 테스트')
  await logout()
  expect(send).not.toHaveBeenCalled()
})
