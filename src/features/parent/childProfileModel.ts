import { create } from 'zustand'
export type ChildAgeGroup = '5' | '6-7'
export type ChildFilterLevel = 'respect' | 'balanced' | 'strict'
export type ChildAvatarId = 'rabbit' | 'dino'
export type ParentProfileScreen = 'W-20' | 'W-20A' | 'W-20B' | 'W-20E'
export interface ChildProfile { readonly id: string; readonly nickname: string; readonly ageGroup: ChildAgeGroup; readonly avatar: ChildAvatarId; readonly filterLevel: ChildFilterLevel }
export interface ChildProfileDraft { readonly nickname: string; readonly ageGroup: ChildAgeGroup; readonly avatar: ChildAvatarId }
export interface ChildProfileRepository { list: () => Promise<readonly ChildProfile[]>; create: (draft: ChildProfileDraft) => Promise<ChildProfile>; update: (id: string, draft: ChildProfileDraft) => Promise<ChildProfile>; remove: (id: string) => Promise<void> }
export const MAX_NICKNAME_LENGTH = 10, AGE_GROUP_LABEL: Record<ChildAgeGroup, string> = { '5': '5세', '6-7': '6~7세' }
export const INITIAL_CHILD_PROFILES: readonly ChildProfile[] = [
  { id: 'child-doyun', nickname: '도윤이', ageGroup: '6-7', avatar: 'rabbit', filterLevel: 'balanced' },
  { id: 'child-seoa', nickname: '서아', ageGroup: '5', avatar: 'dino', filterLevel: 'strict' },
]
const PROFILE_SCREENS: readonly ParentProfileScreen[] = ['W-20', 'W-20A', 'W-20B', 'W-20E']
export const useGuardianSession = create<{ verified: boolean; setVerified: (verified: boolean) => void }>((set) => ({ verified: false, setVerified: (verified) => set({ verified }) }))
export const profileAsset = (file: string) => `/assets/parent-profile/${file}`
export const defaultFilterLevelForAge = (ageGroup: ChildAgeGroup): ChildFilterLevel => (ageGroup === '5' ? 'strict' : 'balanced')
export function validateNickname(raw: string): { ok: true; value: string } | { ok: false; error: string } {
  const value = raw.trim()
  if (!value) return { ok: false, error: '애칭을 입력해 주세요.' }
  return value.length > MAX_NICKNAME_LENGTH ? { ok: false, error: '애칭은 10자까지 입력할 수 있어요.' } : { ok: true, value }
}
export function nextChildProfileId(existing: readonly Pick<ChildProfile, 'id'>[]): string {
  const ids = new Set(existing.map((item) => item.id))
  let seq = existing.reduce((max, item) => { const m = /^child-(\d+)$/.exec(item.id); if (!m) return max; const n = BigInt(m[1]); return n > max ? n : max }, 0n) + 1n
  while (ids.has(`child-${seq}`)) seq += 1n
  return `child-${seq}`
}
export const createChildProfile = (draft: ChildProfileDraft, existing: readonly Pick<ChildProfile, 'id'>[] = []): ChildProfile => ({ id: nextChildProfileId(existing), nickname: draft.nickname, ageGroup: draft.ageGroup, avatar: draft.avatar, filterLevel: defaultFilterLevelForAge(draft.ageGroup) })
// 기존 자녀 수정 시 보호자가 별도로 조정한 filterLevel을 유지한다.
export const updateChildProfile = (existing: ChildProfile, draft: ChildProfileDraft): ChildProfile => ({ id: existing.id, nickname: draft.nickname, ageGroup: draft.ageGroup, avatar: draft.avatar, filterLevel: existing.filterLevel })
export function createLocalChildProfileRepository(initial: readonly ChildProfile[] = INITIAL_CHILD_PROFILES): ChildProfileRepository {
  let items: readonly ChildProfile[] = [...initial]
  return {
    list: async () => [...items],
    create: async (draft) => { const next = createChildProfile(draft, items); items = [...items, next]; return next },
    update: async (id, draft) => {
      const current = items.find((item) => item.id === id)
      if (!current) throw new Error('자녀 프로필을 찾을 수 없어요.')
      const updated = updateChildProfile(current, draft)
      items = items.map((item) => (item.id === id ? updated : item))
      return updated
    },
    remove: async (id) => { items = items.filter((item) => item.id !== id) },
  }
}
export const getApiBaseUrl = (env?: { readonly VITE_API_BASE_URL?: string }) => (env?.VITE_API_BASE_URL ?? import.meta.env.VITE_API_BASE_URL ?? '').trim().replace(/\/+$/, '')
export const buildAuthHeaders = (accessToken?: string | null): Record<string, string> => ((accessToken ?? '').trim() ? { Authorization: `Bearer ${(accessToken ?? '').trim()}` } : {})
export const parseDevProfileScreen = (search: string, isDev = import.meta.env.DEV): ParentProfileScreen | null => (isDev ? (PROFILE_SCREENS.find((screen) => screen === new URLSearchParams(search).get('state')) ?? null) : null)
