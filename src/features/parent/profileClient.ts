import { ApiError, apiRequest } from '../../api/request'
import type { paths } from '../../api/schema'
import type { ChildProfile, ProfileClient } from './ChildProfiles'
import type { SafetyClient } from './ParentPanels'

type ChildList = paths['/v1/children']['get']['responses'][200]['content']['application/json']

type CreateBody = paths['/v1/children']['post']['requestBody']['content']['application/json']
type UpdateBody = paths['/v1/children/{child_id}']['patch']['requestBody']['content']['application/json']
type Summary = paths['/v1/children/{child_id}/safety-summary']['get']['responses'][200]['content']['application/json']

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
    return data.children.map(toProfile)
  },

  async create({ id, nickname, age }, signal) {
    const body: CreateBody = { id, nickname, age }
    return savedProfile(await apiRequest('/v1/children', { method: 'POST', body, signal }), id)
  },

  async update(id, { nickname, age }, signal) {
    // 안전 단계 변경은 W-23에서만 처리한다.
    return patchChild(id, { nickname, age }, signal)
  },

  async remove(id, signal) {
    await apiRequest(childPath(id), { method: 'DELETE', signal })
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
