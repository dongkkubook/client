import { ApiError, apiRequest } from '../../api/request'
import type { paths } from '../../api/schema'
import type { ChildProfile, ProfileClient } from './ChildProfiles'

type ChildList = paths['/v1/children']['get']['responses'][200]['content']['application/json']

type CreateBody = paths['/v1/children']['post']['requestBody']['content']['application/json']
type UpdateBody = paths['/v1/children/{child_id}']['patch']['requestBody']['content']['application/json']

const uuid = /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i

function childPath(id: string): `/v1/children/${string}` {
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
    const body: UpdateBody = { nickname, age }
    return savedProfile(await apiRequest(childPath(id), { method: 'PATCH', body, signal }), id)
  },

  async remove(id, signal) {
    await apiRequest(childPath(id), { method: 'DELETE', signal })
  },
}
