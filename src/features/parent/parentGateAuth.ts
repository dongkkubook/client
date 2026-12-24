export type LoginProvider = 'kakao' | 'google' | 'naver'
export type ParentScreen = 'W-18' | 'W-18B' | 'W-18C' | 'W-19' | 'W-19B' | 'W-19C' | 'W-19D'
export interface GateProblem { readonly prompt: string; readonly answer: string }
export interface LoginSessionResult { readonly provider: LoginProvider; readonly accessToken: string }
export interface ParentLoginClient { startLogin: (provider: LoginProvider, signal: AbortSignal) => Promise<LoginSessionResult> }
export const MAX_GATE_ATTEMPTS = 3, LOCKOUT_SECONDS = 30, PREVIEW_LOCKOUT_REMAINING = 18, GATE_LOCKOUT_KEY = 'dongkkubook.parentGate.lockedUntil', GATE_ATTEMPTS_KEY = 'dongkkubook.parentGate.wrongAttempts'
export const GATE_PROBLEMS: readonly GateProblem[] = [
  { prompt: '열넷 × 여섯 = ?', answer: '84' }, { prompt: '열셋 × 일곱 = ?', answer: '91' }, { prompt: '열둘 × 여덟 = ?', answer: '96' },
  { prompt: '열여섯 × 다섯 = ?', answer: '80' }, { prompt: '열일곱 × 넷 = ?', answer: '68' }, { prompt: '열아홉 × 셋 = ?', answer: '57' },
]
const SCREENS: readonly ParentScreen[] = ['W-18', 'W-18B', 'W-18C', 'W-19', 'W-19B', 'W-19C', 'W-19D']
let fallbackLockoutUntil: number | null = null, fallbackWrongAttempts = 0
export const resetParentGateMemory = (): void => { fallbackLockoutUntil = null; fallbackWrongAttempts = 0 }
export const parentAsset = (file: string) => `/assets/parent/${file}`
export const getApiBaseUrl = (env?: { readonly VITE_API_BASE_URL?: string }) => (env?.VITE_API_BASE_URL ?? import.meta.env.VITE_API_BASE_URL ?? '').trim().replace(/\/+$/, '')
export const buildAuthHeaders = (accessToken?: string | null): Record<string, string> => { const token = (accessToken ?? '').trim(); return token ? { Authorization: `Bearer ${token}` } : {} }
export const defaultParentLoginClient: ParentLoginClient = {
  startLogin: (_provider, signal) => new Promise((_resolve, reject) => {
    const onAbort = () => reject(new Error('cancelled'))
    if (signal.aborted) { onAbort(); return }
    signal.addEventListener('abort', onAbort, { once: true })
  }),
}
export const parseParentScreen = (value: string | null): ParentScreen | undefined => SCREENS.find((screen) => screen === value)
export const resolveInitialScreen = (search: string, allowQueryState: boolean, initialScreen?: ParentScreen): ParentScreen => initialScreen ?? (allowQueryState ? parseParentScreen(new URLSearchParams(search).get('state')) : undefined) ?? 'W-18'
export const readLockoutUntil = (now = Date.now()): number | null => {
  try {
    const raw = window.sessionStorage.getItem(GATE_LOCKOUT_KEY); if (raw === null) { fallbackLockoutUntil = null; return null }
    const until = raw.trim() === '' ? NaN : Number(raw)
    if (Number.isFinite(until) && until > now) { fallbackLockoutUntil = until; return until }
    const expired = Number.isFinite(until) && until > 0; fallbackLockoutUntil = null; if (expired) fallbackWrongAttempts = 0
    window.sessionStorage.removeItem(GATE_LOCKOUT_KEY); if (expired) window.sessionStorage.removeItem(GATE_ATTEMPTS_KEY); return null
  } catch {
    if (fallbackLockoutUntil !== null && fallbackLockoutUntil > now) return fallbackLockoutUntil
    if (fallbackLockoutUntil !== null) resetParentGateMemory(); return null
  }
}
export const writeLockoutUntil = (until: number | null): void => {
  fallbackLockoutUntil = until !== null && Number.isFinite(until) && until > 0 ? until : null
  try { if (fallbackLockoutUntil === null) window.sessionStorage.removeItem(GATE_LOCKOUT_KEY); else window.sessionStorage.setItem(GATE_LOCKOUT_KEY, String(fallbackLockoutUntil)) } catch { return }
}
export const readWrongAttempts = (): number => {
  try {
    const raw = window.sessionStorage.getItem(GATE_ATTEMPTS_KEY); if (raw === null) { fallbackWrongAttempts = 0; return 0 }
    const count = /^\d+$/.test(raw) ? Number(raw) : NaN
    if (Number.isInteger(count) && count >= 1 && count < MAX_GATE_ATTEMPTS) { fallbackWrongAttempts = count; return count }
    fallbackWrongAttempts = 0; window.sessionStorage.removeItem(GATE_ATTEMPTS_KEY); return 0
  } catch { return fallbackWrongAttempts }
}
export const writeWrongAttempts = (count: number): void => {
  fallbackWrongAttempts = Number.isInteger(count) && count >= 1 && count < MAX_GATE_ATTEMPTS ? count : 0
  try { if (fallbackWrongAttempts === 0) window.sessionStorage.removeItem(GATE_ATTEMPTS_KEY); else window.sessionStorage.setItem(GATE_ATTEMPTS_KEY, String(fallbackWrongAttempts)) } catch { return }
}
export const pickRandomProblemIndex = (excludeIndex?: number, randomFn: () => number = Math.random): number => {
  const n = GATE_PROBLEMS.length, skip = excludeIndex === undefined ? -1 : ((excludeIndex % n) + n) % n
  const pool = GATE_PROBLEMS.map((_, i) => i).filter((i) => n < 2 || i !== skip)
  return pool[Math.min(pool.length - 1, Math.floor(Math.max(0, randomFn()) * pool.length))]
}
