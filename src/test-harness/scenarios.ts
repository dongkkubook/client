import type { SessionSeed } from './render'

export type SafetyLevel = 'respect-imagination' | 'balanced-protection' | 'active-protection'
export type AgeGroup = '5' | '6-7'
export type AuthStatus = 'authenticated' | 'failed' | 'canceled'
export type PermissionState = 'granted' | 'denied' | 'unavailable'
export type NetworkState = 'online' | 'offline'
export type AiGenerationState = 'idle' | 'generating' | 'ready'

export type ScenarioPresetKey =
  | 'kid5Default' | 'kid67Default' | 'loginFailed' | 'loginCanceled'
  | 'photoDenied' | 'micUnavailable' | 'emptyLearning' | 'emptyBookshelf'
  | 'offlineWaiting' | 'aiGenerating' | 'aiReady'

export interface ScenarioPreset {
  readonly id: ScenarioPresetKey
  readonly ageGroup: AgeGroup
  readonly safetyLevel: SafetyLevel
  readonly authStatus: AuthStatus
  readonly photoPermission: PermissionState
  readonly micPermission: PermissionState
  readonly network: NetworkState
  readonly aiStatus: AiGenerationState
  readonly learningCount: number
  readonly bookshelfCount: number
  readonly session: SessionSeed
}

export function getDefaultSafetyLevel(ageGroup: AgeGroup): SafetyLevel {
  return ageGroup === '5' ? 'active-protection' : 'balanced-protection'
}

export function resolveSafetyLevel(ageGroup: AgeGroup, savedByParent?: SafetyLevel | null): SafetyLevel {
  return savedByParent ?? getDefaultSafetyLevel(ageGroup)
}

const SIGNED_OUT: SessionSeed = { profile: null, voiceId: null, safetyMode: null }

function createPreset(id: ScenarioPresetKey, overrides: Partial<Omit<ScenarioPreset, 'id'>> = {}): ScenarioPreset {
  const ageGroup = overrides.ageGroup ?? '5'
  const safetyLevel = overrides.safetyLevel ?? getDefaultSafetyLevel(ageGroup)
  return {
    id,
    ageGroup,
    safetyLevel,
    authStatus: 'authenticated',
    photoPermission: 'granted',
    micPermission: 'granted',
    network: 'online',
    aiStatus: 'idle',
    learningCount: 3,
    bookshelfCount: 2,
    session: { profile: { name: '다온', ageGroup }, voiceId: 'voice-parent-1', safetyMode: safetyLevel },
    ...overrides,
  }
}

export const SCENARIO_PRESETS: Readonly<Record<ScenarioPresetKey, ScenarioPreset>> = {
  kid5Default: createPreset('kid5Default', { ageGroup: '5' }),
  kid67Default: createPreset('kid67Default', { ageGroup: '6-7' }),
  loginFailed: createPreset('loginFailed', { authStatus: 'failed', session: SIGNED_OUT }),
  loginCanceled: createPreset('loginCanceled', { authStatus: 'canceled', session: SIGNED_OUT }),
  photoDenied: createPreset('photoDenied', { photoPermission: 'denied' }),
  micUnavailable: createPreset('micUnavailable', { micPermission: 'unavailable' }),
  emptyLearning: createPreset('emptyLearning', { learningCount: 0 }),
  emptyBookshelf: createPreset('emptyBookshelf', { bookshelfCount: 0 }),
  offlineWaiting: createPreset('offlineWaiting', { network: 'offline' }),
  aiGenerating: createPreset('aiGenerating', { aiStatus: 'generating' }),
  aiReady: createPreset('aiReady', { aiStatus: 'ready' }),
}
