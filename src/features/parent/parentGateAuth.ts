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
export const parentAsset = (file: string) => `/assets/parent/${file}`
export const defaultParentLoginClient: ParentLoginClient = {
  startLogin: (_provider, signal) => new Promise((_resolve, reject) => {
    const onAbort = () => reject(new Error('cancelled'))
    if (signal.aborted) { onAbort(); return }
    signal.addEventListener('abort', onAbort, { once: true })
  }),
}
export const parseParentScreen = (value: string | null): ParentScreen | undefined => SCREENS.find((screen) => screen === value)
export const resolveInitialScreen = (search: string, allowQueryState: boolean, initialScreen?: ParentScreen): ParentScreen => initialScreen ?? (allowQueryState ? parseParentScreen(new URLSearchParams(search).get('state')) : undefined) ?? 'W-18'
// sessionStorage가 막힌 브라우저에서도 잠금이 풀리지 않도록 같은 값을 메모리에 둔다.
const memory = new Map<string, number>()
const readNumber = (key: string): number => {
  try {
    return Number(window.sessionStorage.getItem(key))
  } catch {
    return memory.get(key) ?? 0
  }
}
const writeNumber = (key: string, value: number): void => {
  memory.set(key, value)
  try {
    if (value) window.sessionStorage.setItem(key, String(value))
    else window.sessionStorage.removeItem(key)
  } catch {
    // 저장소가 막히면 memory만 쓴다.
  }
}
export const readLockoutUntil = (): number | null => {
  const until = readNumber(GATE_LOCKOUT_KEY)
  return until > Date.now() ? until : null
}
export const writeLockoutUntil = (until: number | null): void => writeNumber(GATE_LOCKOUT_KEY, until ?? 0)
export const readWrongAttempts = (): number => {
  const count = readNumber(GATE_ATTEMPTS_KEY)
  return Number.isInteger(count) && count > 0 && count < MAX_GATE_ATTEMPTS ? count : 0
}
export const writeWrongAttempts = (count: number): void => writeNumber(GATE_ATTEMPTS_KEY, count)
export const pickRandomProblemIndex = (excludeIndex?: number, randomFn: () => number = Math.random): number => {
  const n = GATE_PROBLEMS.length, skip = excludeIndex === undefined ? -1 : ((excludeIndex % n) + n) % n
  const pool = GATE_PROBLEMS.map((_, i) => i).filter((i) => n < 2 || i !== skip)
  return pool[Math.min(pool.length - 1, Math.floor(Math.max(0, randomFn()) * pool.length))]
}
