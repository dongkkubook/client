import type { SafetyLevel } from '../stores/session'
import { ApiError, apiRequest } from './request'
import type { paths } from './schema'

type ChildList = paths['/v1/children']['get']['responses'][200]['content']['application/json']

type CreateBody = paths['/v1/children']['post']['requestBody']['content']['application/json']
type UpdateBody = paths['/v1/children/{child_id}']['patch']['requestBody']['content']['application/json']
type SafetySummary = paths['/v1/children/{child_id}/safety-summary']['get']['responses'][200]['content']['application/json']
/** 화면에 보여 주는 숫자 2개. 이유별 횟수(reasons)는 아직 안 씀 */
export type Summary = Pick<SafetySummary, 'softened' | 'blocked'>

/** 화면 모델. API 연동 시 filter_level을 filterLevel로 매핑하고, 아바타가 없으면 기본 토끼를 표시한다. */
export interface ChildProfile {
  readonly id: string
  readonly nickname: string
  readonly age: 5 | 6 | 7
  readonly avatar?: 'rabbit' | 'dino'
  readonly filterLevel: SafetyLevel
}
export type Fields = Pick<ChildProfile, 'nickname' | 'age'>
export interface ProfileClient {
  list(signal: AbortSignal): Promise<readonly ChildProfile[]>
  create(input: Fields & { id: string }, signal: AbortSignal): Promise<ChildProfile>
  update(id: string, input: Fields & { applyAgeDefault?: true }, signal: AbortSignal): Promise<ChildProfile>
  /** 전송 전 오류와 명확한 거절은 failed로 반환하고, 처리 결과가 불확실하면 예외를 던진다. */
  remove(id: string, signal: AbortSignal): Promise<'deleted' | 'failed'>
}

export interface SafetyClient {
  /** 명확한 거절만 failed로 반환한다. 응답 유실 시에는 예외를 던져 저장 여부를 다시 확인한다. */
  saveLevel(id: string, level: ChildProfile['filterLevel'], signal: AbortSignal): Promise<void | 'failed'>
  summary(id: string, signal: AbortSignal): Promise<Summary>
}

export const uuid = /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i

export function childPath(id: string): `/v1/children/${string}` {
  if (!uuid.test(id)) throw new ApiError('INVALID_REQUEST')
  return `/v1/children/${id}`
}

function toProfile(child: ChildList['children'][number]): ChildProfile {
  if (!child) throw new ApiError('INVALID_RESPONSE')
  const { id, nickname, age, filter_level: filterLevel } = child
  if (
    typeof id !== 'string' || !uuid.test(id) ||
    typeof nickname !== 'string' || !nickname.trim() ||
    (age !== 5 && age !== 6 && age !== 7) ||
    (filterLevel !== 'active_protection' && filterLevel !== 'balanced_protection' && filterLevel !== 'respect_imagination')
  ) throw new ApiError('INVALID_RESPONSE')
  return { id, nickname, age, filterLevel }
}

function savedProfile(data: unknown, id: string) {
  const profile = toProfile(data as ChildList['children'][number])
  if (profile.id !== id) throw new ApiError('INVALID_RESPONSE')
  return profile
}

async function patchChild(id: string, body: UpdateBody, signal: AbortSignal) {
  return savedProfile(await apiRequest(childPath(id), { method: 'PATCH', body, signal }), id)
}

export const profileClient: ProfileClient = {
  async list(signal) {
    const data = await apiRequest('/v1/children', { signal }) as ChildList
    // 조회 실패를 첫 자녀 등록으로 잘못 분기하지 않는다.
    if (!Array.isArray(data?.children)) throw new ApiError('INVALID_RESPONSE')
    const profiles = data.children.map(toProfile)
    if (new Set(profiles.map(p => p.id)).size !== profiles.length) throw new ApiError('INVALID_RESPONSE')
    return profiles
  },

  async create({ id, nickname, age }, signal) {
    const body: CreateBody = { id, nickname, age }
    return savedProfile(await apiRequest('/v1/children', { method: 'POST', body, signal }), id)
  },

  async update(id, { nickname, age, applyAgeDefault }, signal) {
    // POST만 나이별 기본값을 정한다. 등록 복구 중 나이를 바꾼 경우에만 같은 PATCH로 보정한다.
    const body: UpdateBody = { nickname, age }
    if (applyAgeDefault) body.filter_level = age === 5 ? 'active_protection' : 'balanced_protection'
    const saved = await patchChild(id, body, signal)
    if (applyAgeDefault && (saved.age !== age || saved.filterLevel !== body.filter_level)) {
      throw new ApiError('INVALID_RESPONSE')
    }
    return saved
  },

  async remove(id, signal) {
    try {
      const result = await apiRequest(childPath(id), { method: 'DELETE', signal })
      if (result !== undefined) throw new ApiError('INVALID_RESPONSE')
      return 'deleted'
    } catch (error) {
      if (error instanceof ApiError) {
        if ([400, 401, 403, 404, 422, 429].includes(error.status)) return 'failed'
        if (error.status === 0 && ['INVALID_REQUEST', 'INVALID_API_URL', 'LOGIN_REQUIRED'].includes(error.code)) return 'failed'
      }
      throw error
    }
  },
}

export const safetyClient: SafetyClient = {
  async saveLevel(id, level, signal) {
    try {
      const saved = await patchChild(id, { filter_level: level }, signal)
      if (saved.filterLevel !== level) throw new ApiError('INVALID_RESPONSE')
    } catch (error) {
      if (error instanceof ApiError && [400, 401, 403, 404, 422, 429].includes(error.status)) return 'failed'
      throw error
    }
  },

  async summary(id, signal) {
    const data = await apiRequest(`${childPath(id)}/safety-summary`, { signal }) as Summary
    if (!Number.isSafeInteger(data?.softened) || data.softened < 0 ||
        !Number.isSafeInteger(data?.blocked) || data.blocked < 0) {
      throw new ApiError('INVALID_RESPONSE')
    }
    return { softened: data.softened, blocked: data.blocked }
  },
}
