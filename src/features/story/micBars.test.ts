import { expect, test } from 'vitest'
import { BAR_MIN, barHeight, barLevel, barMax, BARS, follow, levelAt, type Spring } from './micBars'
import type { Voice } from '../../native/microphone'

/** 몇 마디 말하고 쉬는 시험용 소리 */
const voice = (phase: number): Voice => ({
  level: (t) => {
    const u = ((t + phase) % 1400) / 950
    return u > 1 ? 0 : Math.max(0, Math.sin(u * Math.PI * 3)) ** 2 * 0.95
  },
})
/** 막대 하나가 10초 동안 지나간 높이(최대 높이에 대한 비율) */
const path = (phase: number, index: number, dt: number) => {
  const input = voice(phase)
  const bar = BARS[index]
  const s: Spring = { at: levelAt(bar, bar.rest), v: 0 }
  return Array.from({ length: Math.round(10000 / dt) }, (_, i) => {
    follow(s, barLevel(input, index, (i + 1) * dt), dt)
    return barHeight(bar, s.at) / barMax(bar)
  })
}

test('막대는 정해진 높이를 벗어나지 않고, 먼 막대가 늦게 따라온다', () => {
  for (const bar of BARS) {
    expect([barHeight(bar, -1), barHeight(bar, 0), barHeight(bar, 9)]).toEqual([BAR_MIN, BAR_MIN, barMax(bar)])
    // 멈춰 있을 때는 Figma 높이 그대로다
    expect(barHeight(bar, levelAt(bar, bar.rest))).toBeCloseTo(bar.rest)
  }
  const one = { level: (t: number) => (t >= 0 ? 1 : 0) }
  expect(BARS.map((_, i) => barLevel(one, i, 50) > 0)).toEqual([false, false, true, true, true, true, false, false])
})

test('막대는 크게 오르내리되 한 프레임에 최대 높이의 8% 넘게 튀지 않고, 화면이 느려도(초당 30번) 거의 같은 길을 간다', () => {
  for (const phase of [0, 500]) {
    BARS.forEach((_, i) => {
      const h = path(phase, i, 1000 / 60)
      expect(Math.max(...h) - Math.min(...h)).toBeGreaterThan(0.4)
      expect(Math.max(...h.slice(1).map((v, n) => Math.abs(v - h[n])))).toBeLessThan(0.08)
    })
  }
  const fast = path(200, 1, 1000 / 60)
  expect(Math.max(...path(200, 1, 1000 / 30).map((h, i) => Math.abs(h - fast[i * 2 + 1])))).toBeLessThan(0.05)
})
