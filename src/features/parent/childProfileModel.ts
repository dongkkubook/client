import { create } from 'zustand'
export type ChildAgeGroup = '5' | '6' | '7'
export type ChildFilterLevel = 'respect' | 'balanced' | 'strict'
export type ChildAvatarId = 'rabbit' | 'dino'
export type ParentProfileScreen = 'W-20' | 'W-20A' | 'W-20B' | 'W-20E'
export interface ChildProfile { readonly id: string; readonly nickname: string; readonly ageGroup: ChildAgeGroup; readonly avatar: ChildAvatarId; readonly filterLevel: ChildFilterLevel }
export interface ChildProfileDraft { readonly nickname: string; readonly ageGroup: ChildAgeGroup; readonly avatar: ChildAvatarId }
export const MAX_NICKNAME_LENGTH = 10, AGE_GROUP_LABEL: Record<ChildAgeGroup, string> = { '5': '5세', '6': '6세', '7': '7세' }
export const INITIAL_CHILD_PROFILES: readonly ChildProfile[] = [
  { id: 'child-doyun', nickname: '도윤이', ageGroup: '6', avatar: 'rabbit', filterLevel: 'balanced' },
  { id: 'child-seoa', nickname: '서아', ageGroup: '5', avatar: 'dino', filterLevel: 'strict' },
]
const PROFILE_SCREENS: readonly ParentProfileScreen[] = ['W-20', 'W-20A', 'W-20B', 'W-20E']
const GRAPHEME_SEGMENTER = new Intl.Segmenter('ko', { granularity: 'grapheme' })
export const countNicknameChars = (value: string): number => [...GRAPHEME_SEGMENTER.segment(value)].length
export const useGuardianSession = create<{ verified: boolean; setVerified: (verified: boolean) => void }>((set) => ({ verified: false, setVerified: (verified) => set({ verified }) }))
export const profileAsset = (file: string) => `/assets/parent-profile/${file}`
export const defaultFilterLevelForAge = (ageGroup: ChildAgeGroup): ChildFilterLevel => (ageGroup === '5' ? 'strict' : 'balanced')
export function validateNickname(raw: string): { ok: true; value: string } | { ok: false; error: string } {
  const value = raw.trim()
  if (!value) return { ok: false, error: '애칭을 입력해 주세요.' }
  return countNicknameChars(value) > MAX_NICKNAME_LENGTH ? { ok: false, error: '애칭은 10자까지 입력할 수 있어요.' } : { ok: true, value }
}
export const createChildProfile = (draft: ChildProfileDraft): ChildProfile => ({ id: crypto.randomUUID(), nickname: draft.nickname, ageGroup: draft.ageGroup, avatar: draft.avatar, filterLevel: defaultFilterLevelForAge(draft.ageGroup) })
// 기존 자녀 수정 시 보호자가 별도로 조정한 filterLevel을 유지한다.
export const updateChildProfile = (existing: ChildProfile, draft: ChildProfileDraft): ChildProfile => ({ id: existing.id, nickname: draft.nickname, ageGroup: draft.ageGroup, avatar: draft.avatar, filterLevel: existing.filterLevel })
export const parseDevProfileScreen = (search: string, isDev = import.meta.env.DEV): ParentProfileScreen | null => (isDev ? (PROFILE_SCREENS.find((screen) => screen === new URLSearchParams(search).get('state')) ?? null) : null)
