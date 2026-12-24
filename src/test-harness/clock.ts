import { act } from 'react'
import { vi } from 'vitest'

export const PROTOTYPE_TIMERS = {
  parentGateLockMs: 30_000,
  loginPendingMs: 2_500,
  relayPreviewMs: 8_000,
  cloudClearMs: 1_800,
  mathRetryMs: 1_500,
} as const

export interface FakeClock {
  advance: (ms: number) => void
  restore: () => void
}

export function createFakeClock(): FakeClock {
  vi.useFakeTimers()
  return {
    // 블록 본문으로 void를 반환해 React 19 동기 act 오버로드를 선택한다.
    advance: (ms) => { act(() => { vi.advanceTimersByTime(ms) }) },
    restore: () => { vi.useRealTimers() },
  }
}
