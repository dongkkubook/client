export type LoginProvider = 'kakao' | 'google' | 'naver'
export type ParentScreen = 'W-18' | 'W-18B' | 'W-18C' | 'W-19' | 'W-19B' | 'W-19C' | 'W-19D'
export interface GateProblem { readonly prompt: string; readonly answer: string }
export interface LoginSessionResult { readonly provider: LoginProvider; readonly accessToken: string }
export interface ParentLoginClient { startLogin: (provider: LoginProvider, signal: AbortSignal) => Promise<LoginSessionResult> }
export const MAX_GATE_ATTEMPTS = 3, LOCKOUT_SECONDS = 30, PREVIEW_LOCKOUT_REMAINING = 18
export const GATE_PROBLEMS: readonly GateProblem[] = [
  { prompt: '열넷 × 여섯 = ?', answer: '84' }, { prompt: '열셋 × 일곱 = ?', answer: '91' },
  { prompt: '열둘 × 여덟 = ?', answer: '96' }, { prompt: '열여섯 × 다섯 = ?', answer: '80' },
  { prompt: '열일곱 × 넷 = ?', answer: '68' }, { prompt: '열아홉 × 셋 = ?', answer: '57' },
]
const SCREENS: readonly ParentScreen[] = ['W-18', 'W-18B', 'W-18C', 'W-19', 'W-19B', 'W-19C', 'W-19D']
export const parentAsset = (file: string) => `/assets/parent/${file}`
export const getApiBaseUrl = (env?: { readonly VITE_API_BASE_URL?: string }) =>
  (env?.VITE_API_BASE_URL ?? import.meta.env.VITE_API_BASE_URL ?? '').trim().replace(/\/+$/, '')
export const buildAuthHeaders = (accessToken?: string | null): Record<string, string> => {
  const token = (accessToken ?? '').trim()
  return token ? { Authorization: `Bearer ${token}` } : {}
}
export const defaultParentLoginClient: ParentLoginClient = {
  startLogin: (_provider, signal) => new Promise((_resolve, reject) => {
    const onAbort = () => reject(new Error('cancelled'))
    if (signal.aborted) { onAbort(); return }
    signal.addEventListener('abort', onAbort, { once: true })
  }),
}
export const parseInitialParentScreen = (search: string): ParentScreen => {
  const value = new URLSearchParams(search).get('state')
  return SCREENS.find((screen) => screen === value) ?? 'W-18'
}
