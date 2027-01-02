import type { components } from './schema'
import { currentAccess, currentRefresh, endSession, renewSession, sessionRevision } from './access'

// OpenAPI 타입은 실행 시 사라지므로 실제로 처리할 수 있는 코드만 허용한다.
const serverCodes = new Set<string>([
  'LOGIN_REQUIRED',
  'REFRESH_INVALID',
  'SOCIAL_LOGIN_FAILED',
  'SOCIAL_LOGIN_UNAVAILABLE',
  'CONSENT_REQUIRED',
  'NO_MASCOT',
  'SCENE_NOT_WAITING',
  'SCENE_NOT_READY',
  'STORY_NOT_COMPLETED',
  'FILE_TOO_LARGE',
  'UNSUPPORTED_FILE',
  'EMPTY_ANSWER',
  'NO_SPEECH',
  'STT_UNAVAILABLE',
  'SAFETY_CHECK_UNAVAILABLE',
  'VOICE_NOT_READY',
  'VOICE_SAMPLE_UNUSABLE',
  'VOICE_SERVICE_UNAVAILABLE',
  'NOT_FOUND',
  'ID_CONFLICT',
  'INVALID_REQUEST',
  'TOO_MANY_REQUESTS',
  'INTERNAL_ERROR',
] satisfies components['schemas']['ErrorResponse']['code'][])

type Options = { signal?: AbortSignal } & (
  | { method?: 'GET'; body?: never }
  | { method: 'POST' | 'PATCH' | 'PUT' | 'DELETE'; body?: object }
)

export class ApiError extends Error {
  readonly status: number
  readonly code: string

  constructor(code: string, status = 0) {
    super(code)
    this.code = code
    this.status = status
  }
}

export function apiUrl(path: `/v1/${string}`) {
  const base = import.meta.env.VITE_API_BASE_URL?.trim()
  if (!base || !URL.canParse(base)) throw new ApiError('INVALID_API_URL')
  const url = new URL(base)
  const local = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)
  if (url.protocol !== 'https:' && !(local && url.protocol === 'http:')) {
    throw new ApiError('INVALID_API_URL')
  }
  if (url.username || url.password || url.href !== url.origin + '/') throw new ApiError('INVALID_API_URL')
  const target = new URL(path, url)
  if (target.origin !== url.origin || !target.pathname.startsWith('/v1/')) throw new ApiError('INVALID_API_URL')
  return target
}

// 서버의 message와 오류 본문은 화면이나 로그로 전달하지 않는다.
async function readResponse(response: Response): Promise<unknown> {
  if (response.status === 204) return
  const data = await response.json().catch(() => { throw new ApiError('NETWORK_ERROR', response.status) })
  if (response.ok) return data
  const code = serverCodes.has(data?.code) ? data.code : 'INTERNAL_ERROR'
  throw new ApiError(code, response.status)
}

/** 9초 안에 끝내고, 실패는 모두 ApiError로 바꾼다. 부른 쪽이 취소한 것은 그대로 던진다 */
async function limited<T>(outer: AbortSignal | undefined, work: (signal: AbortSignal) => Promise<T>): Promise<T> {
  const timeout = new AbortController()
  const signal = outer ? AbortSignal.any([outer, timeout.signal]) : timeout.signal
  const timer = setTimeout(() => timeout.abort(), 9000)
  try {
    signal.throwIfAborted()
    const result = await work(signal)
    signal.throwIfAborted()
    return result
  } catch (error) {
    outer?.throwIfAborted()
    if (timeout.signal.aborted) throw new ApiError('TIMEOUT')
    if (error instanceof ApiError) throw error
    throw new ApiError('NETWORK_ERROR')
  } finally {
    clearTimeout(timer)
  }
}

function send(url: URL, { method, body }: Options, signal: AbortSignal, token?: string) {
  const headers = new Headers(token ? { Authorization: `Bearer ${token}` } : undefined)
  let sent
  if (body instanceof FormData) {
    sent = body
  } else if (body !== undefined) {
    headers.set('Content-Type', 'application/json')
    sent = JSON.stringify(body)
  }
  return fetch(url, { method, body: sent, headers, signal, redirect: 'error', credentials: 'omit' })
}

/** 로그인하기 전에 부르는 요청 */
export function publicRequest(path: `/v1/auth/${string}`, body: object, signal?: AbortSignal): Promise<unknown> {
  const url = apiUrl(path)
  return limited(signal, async (signal) => readResponse(await send(url, { method: 'POST', body }, signal)))
}

export function readTokens(data: unknown) {
  const pair = data as Partial<components['schemas']['TokenPair']> | undefined
  if (typeof pair?.access_token !== 'string' || typeof pair.refresh_token !== 'string') throw new ApiError('INVALID_RESPONSE')
  return { accessToken: pair.access_token, refreshToken: pair.refresh_token }
}

let renewing: { revision: number; token: Promise<string> } | undefined
/** 갱신 토큰은 한 번만 쓸 수 있어서, 여러 요청이 함께 만료돼도 한 번만 부른다 */
function renewAccess(revision: number): Promise<string> {
  if (renewing?.revision === revision) return renewing.token
  const renew = async () => {
    try {
      const pair = readTokens(await publicRequest('/v1/auth/refresh', { refresh_token: currentRefresh() }))
      if (!renewSession(revision, pair.accessToken, pair.refreshToken)) throw new ApiError('LOGIN_REQUIRED', 401)
      return pair.accessToken
    } catch (error) {
      if (!(error instanceof ApiError) || error.code !== 'REFRESH_INVALID') throw error
      endSession(revision)
      throw new ApiError('LOGIN_REQUIRED', 401)
    } finally {
      if (renewing?.revision === revision) renewing = undefined
    }
  }
  renewing = { revision, token: renew() }
  return renewing.token
}

/** 다른 요청과 함께 쓰는 일은 멈추지 않고, 기다리기만 그만둔다 */
const untilAborted = <T>(work: Promise<T>, signal: AbortSignal) => new Promise<T>((resolve, reject) => {
  signal.addEventListener('abort', () => reject(signal.reason), { once: true })
  work.then(resolve, reject)
})

/** 로그인 토큰을 담아 보낸다. 토큰이 만료됐으면 갱신해서 한 번 더 보낸다 */
function signed<T>(path: `/v1/${string}`, options: Options, read: (response: Response) => Promise<T>): Promise<T> {
  const url = apiUrl(path)
  const revision = sessionRevision()
  if (!currentAccess() && !currentRefresh()) throw new ApiError('LOGIN_REQUIRED')
  return limited(options.signal, async (signal) => {
    const token = currentAccess() ?? await untilAborted(renewAccess(revision), signal)
    let response = await send(url, options, signal, token)
    if (response.status === 401 && currentRefresh() && sessionRevision() === revision) {
      // 기다리는 사이 다른 요청이 이미 갱신했으면 그 토큰을 쓴다
      const latest = currentAccess()
      const next = latest && latest !== token ? latest : await untilAborted(renewAccess(revision), signal)
      response = await send(url, options, signal, next)
    }
    signal.throwIfAborted()
    if (response.status === 401) endSession(revision)
    const result = await read(response)
    signal.throwIfAborted()
    if (sessionRevision() !== revision) throw new ApiError('LOGIN_REQUIRED', 401)
    return result
  })
}

export async function apiRequest(path: `/v1/${string}`, options: Options = {}): Promise<unknown> {
  return signed(path, options, readResponse)
}

/** 끝나지 않는 응답(알림)을 연다. 9초는 연결될 때까지만 센다 */
export async function apiStream(path: `/v1/${string}`, signal: AbortSignal): Promise<ReadableStream<Uint8Array>> {
  return signed(path, { signal }, async (response) => {
    if (response.ok && response.body) return response.body
    await readResponse(response)
    throw new ApiError('INVALID_RESPONSE', response.status)
  })
}
