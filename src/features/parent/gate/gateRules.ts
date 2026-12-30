// 부모 확인 문제와 잠금 기록. 로그인과 React를 모른다.
export interface GateProblem {
  readonly prompt: string
  readonly answer: string
}

export const MAX_GATE_ATTEMPTS = 3
export const LOCKOUT_SECONDS = 30
export const GATE_LOCKOUT_KEY = 'dongkkubook.parentGate.lockedUntil'
export const GATE_ATTEMPTS_KEY = 'dongkkubook.parentGate.wrongAttempts'
export const GATE_PROBLEMS: readonly GateProblem[] = [
  { prompt: '열넷 × 여섯 = ?', answer: '84' },
  { prompt: '열셋 × 일곱 = ?', answer: '91' },
  { prompt: '열둘 × 여덟 = ?', answer: '96' },
  { prompt: '열여섯 × 다섯 = ?', answer: '80' },
  { prompt: '열일곱 × 넷 = ?', answer: '68' },
  { prompt: '열아홉 × 셋 = ?', answer: '57' },
]

export const pickRandomProblemIndex = (exclude?: number, randomFn: () => number = Math.random): number => {
  const pool = GATE_PROBLEMS.map((_, i) => i).filter((i) => i !== exclude)
  return pool[Math.floor(randomFn() * pool.length)]
}

// sessionStorage가 막힌 브라우저에서도 잠금이 풀리지 않도록 같은 값을 메모리에 둔다.
const memory = new Map<string, number>()

const readNumber = (key: string): number => {
  try {
    return Number(window.sessionStorage.getItem(key) ?? memory.get(key) ?? 0)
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

export function createGateStorage(prefix: string) {
  const lock = prefix + GATE_LOCKOUT_KEY
  const attempts = prefix + GATE_ATTEMPTS_KEY
  return {
    readLockoutUntil(): number | null {
      const until = readNumber(lock)
      return until > Date.now() ? until : null
    },
    writeLockoutUntil: (until: number | null) => writeNumber(lock, until ?? 0),
    readWrongAttempts(): number {
      const count = readNumber(attempts)
      return Number.isInteger(count) && count > 0 && count < MAX_GATE_ATTEMPTS ? count : 0
    },
    writeWrongAttempts: (count: number) => writeNumber(attempts, count),
  }
}

export const gateStorage = createGateStorage('')
export const { readLockoutUntil, writeLockoutUntil, readWrongAttempts, writeWrongAttempts } = gateStorage
