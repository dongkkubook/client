import { expect, test } from 'vitest'
import { BAR_MIN, barHeight, barLevel, barMax, BARS, createVoice, follow, levelAt, type Spring } from './fakeVoice'

/** 늘 같은 순서로 나오는 마구잡이 수 */
const dice = (seed: number) => () => (seed = (seed * 16807) % 2147483647) / 2147483647
/** 막대 하나가 30초 동안 지나간 높이(최대 높이에 대한 비율) */
const path = (seed: number, index: number, dt: number) => {
  const voice = createVoice(dice(seed))
  const bar = BARS[index]
  const s: Spring = { at: levelAt(bar, bar.rest), v: 0 }
  return Array.from({ length: Math.round(30000 / dt) }, (_, i) => {
    follow(s, barLevel(voice, index, (i + 1) * dt), dt)
    return barHeight(bar, s.at) / barMax(bar)
  })
}

test('가짜 말소리는 0~1 안에 있고, 큰 소리와 짧은 쉼이 섞여 있다', () => {
  for (const seed of [1, 7, 42]) {
    const voice = createVoice(dice(seed))
    const levels = Array.from({ length: 3000 }, (_, i) => voice.level(i * 16))
    expect(Math.min(...levels)).toBe(0)
    expect(Math.max(...levels)).toBeGreaterThan(0.8)
    expect(Math.max(...levels)).toBeLessThanOrEqual(1)
    const quiet = levels.filter((v) => v < 0.05).length / levels.length
    expect(quiet).toBeGreaterThan(0.1)
    expect(quiet).toBeLessThan(0.5)
  }
})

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
  for (const seed of [1, 42]) {
    BARS.forEach((_, i) => {
      const h = path(seed, i, 1000 / 60)
      expect(Math.max(...h) - Math.min(...h)).toBeGreaterThan(0.4)
      expect(Math.max(...h.slice(1).map((v, n) => Math.abs(v - h[n])))).toBeLessThan(0.08)
    })
  }
  const fast = path(7, 1, 1000 / 60)
  expect(Math.max(...path(7, 1, 1000 / 30).map((h, i) => Math.abs(h - fast[i * 2 + 1])))).toBeLessThan(0.05)
})
