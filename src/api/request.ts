import type { components } from './schema'
import { currentAccess, endSession, sessionRevision } from './access'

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

function endpoint(path: string) {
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
  const data = await response.json()
  if (response.ok) return data
  const code = serverCodes.has(data?.code) ? data.code : 'INTERNAL_ERROR'
  throw new ApiError(code, response.status)
}

export async function apiRequest(path: `/v1/${string}`, options: Options = {}): Promise<unknown> {
  const url = endpoint(path)
  const token = currentAccess()
  const revision = sessionRevision()
  if (!token) throw new ApiError('LOGIN_REQUIRED')
  const headers = new Headers({ Authorization: `Bearer ${token}` })
  let body
  if (options.body instanceof FormData) {
    body = options.body
  } else if (options.body !== undefined) {
    headers.set('Content-Type', 'application/json')
    body = JSON.stringify(options.body)
  }

  const timeout = new AbortController()
  const signal = options.signal ? AbortSignal.any([options.signal, timeout.signal]) : timeout.signal
  const timer = setTimeout(() => timeout.abort(), 9000)
  let response: Response | undefined
  try {
    signal.throwIfAborted()
    response = await fetch(url, {
      method: options.method, body, headers, signal, redirect: 'error', credentials: 'omit',
    })
    signal.throwIfAborted()
    if (response.status === 401) endSession(revision)
    const result = await readResponse(response)
    signal.throwIfAborted()
    if (sessionRevision() !== revision) throw new ApiError('LOGIN_REQUIRED', 401)
    return result
  } catch (error) {
    options.signal?.throwIfAborted()
    if (timeout.signal.aborted) throw new ApiError('TIMEOUT')
    if (error instanceof ApiError) throw error
    throw new ApiError('NETWORK_ERROR', response?.status)
  } finally {
    clearTimeout(timer)
  }
}
