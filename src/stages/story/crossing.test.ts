import { describe, expect, it } from 'vitest'
import { sampleScene } from './scenes/sample'

const { motion } = sampleScene
if (!motion) throw new Error('샘플 장면에 motion이 없다')
const { duration, poseAt } = motion

const STEP = 1 / 120
const SEAT = [128.4, -166.6]
const frames = Array.from({ length: Math.ceil(duration / STEP) + 1 }, (_, i) => {
  const { whale, dinosaur } = poseAt(i * STEP)
  return { t: i * STEP, whale, dinosaur }
})

describe('강 건너기 동작', () => {
  it('시작 자세가 layers의 position과 같고 음수 시각도 같다', () => {
    for (const { name, position } of sampleScene.layers.filter((layer) => layer.name)) {
      expect(poseAt(0)[name!]).toEqual({ position, rotation: 0 })
    }
    expect(poseAt(-1)).toEqual(poseAt(0))
  })

  it('끝 자세는 착지 위치이고 duration을 넘겨도 같다', () => {
    const end = poseAt(duration)
    expect(end.dinosaur.position[0]).toBeCloseTo(895)
    expect(end.dinosaur.position[1]).toBeCloseTo(470)
    expect(end.whale.position[0]).toBeCloseTo(605)
    expect(end.whale.position[1]).toBeCloseTo(626.8)
    expect(poseAt(duration + 10)).toEqual(end)
  })

  it('1/120초마다 위치 8px, 각도 0.3도 넘게 튀지 않는다', () => {
    for (let i = 1; i < frames.length; i++) {
      for (const name of ['whale', 'dinosaur'] as const) {
        const [a, b] = [frames[i - 1][name], frames[i][name]]
        expect(Math.hypot(b.position[0] - a.position[0], b.position[1] - a.position[1])).toBeLessThan(8)
        expect(Math.abs(b.rotation - a.rotation)).toBeLessThan(0.3)
      }
    }
  })

  it('숨 고르기부터 건너기까지 공룡이 탑승점에 붙어 있다', () => {
    for (const { t, whale, dinosaur } of frames.filter(({ t }) => t >= 1.7 && t < 4.8)) {
      const rad = (whale.rotation * Math.PI) / 180
      expect(dinosaur.rotation, `t=${t}`).toBeCloseTo(whale.rotation)
      expect(dinosaur.position[0], `t=${t}`).toBeCloseTo(whale.position[0] + SEAT[0] * Math.cos(rad) - SEAT[1] * Math.sin(rad))
      expect(dinosaur.position[1], `t=${t}`).toBeCloseTo(whale.position[1] + SEAT[0] * Math.sin(rad) + SEAT[1] * Math.cos(rad))
    }
  })

  it('흔들림이 위아래 15px, 기울기 4도를 넘지 않는다', () => {
    for (const { whale } of frames.filter(({ t }) => t >= 0.8)) {
      expect(Math.abs(whale.position[1] - 626.8)).toBeLessThanOrEqual(15 + 1e-9)
      expect(Math.abs(whale.rotation)).toBeLessThanOrEqual(4 + 1e-9)
    }
  })

  it('고래 몸통(너비 376, 기준점이 가운데)이 강 x 150~793을 벗어나지 않는다', () => {
    for (const { whale } of frames) {
      expect(whale.position[0] - 188).toBeGreaterThanOrEqual(150 - 1e-9)
      expect(whale.position[0] + 188).toBeLessThanOrEqual(793 + 1e-9)
    }
  })
})
