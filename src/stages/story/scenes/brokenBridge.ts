// 이야기의 사건: 주인공이 강가로 걸어가는 동안 카메라가 다가가고, 다리가 흔들리다 무너져 강에 떠내려간다.
// 처음 모습은 이야기 첫 장면(SCR-45)과, 끝 모습은 SCR-47과 자리·크기가 같다. 좌표는 첫 장면 마을(1194×834) 기준이다.
import type { LayerPose, StageScene } from '../stage'

const BASE = '/assets/kid/layers/'
const WIDTH = 1194
const HEIGHT = 834

/** 녹화를 보고 조정할 때(초) */
const WALK = 1.1
const BREAK = 1.6
const LAND = 0.45
const SWAY = 1.6
/** 놀란 주인공이 다시 선 때. 그 뒤로 세 번 흔들리고 똑바로 멈춘다 */
const CALM = 2.4
const END = CALM + SWAY * 3

const part = (t: number, from: number, length: number) => Math.min(1, Math.max(0, (t - from) / length))
const mix = (a: number, b: number, k: number) => a + (b - a) * k
const smooth = (k: number) => k * k * (3 - 2 * k)
/** 조금 지나쳤다가 돌아온다 */
const settle = (k: number) => 1 + 2.7 * (k - 1) ** 3 + 1.7 * (k - 1) ** 2

type Piece = { x: number; y: number; pivot: [number, number]; h: number; to: [number, number]; turn: number; wait: number; floats?: boolean }
/** 다리 네 조각. x·y는 기준점의 처음 자리, to는 무너진 뒤의 자리. 양끝은 기울고 가운데 둘(floats)은 강에 빠진다 */
const PIECES: Piece[] = [
  { x: 818, y: 576, pivot: [34, 84], h: 58, to: [815, 581], turn: 22, wait: 0 },
  { x: 898, y: 560.5, pivot: [86, 59], h: 51, to: [920, 617], turn: -6, wait: 0, floats: true },
  { x: 963.5, y: 564, pivot: [57, 60], h: 50, to: [984, 638.5], turn: 20, wait: 0.1, floats: true },
  { x: 1030, y: 576, pivot: [84, 62], h: 47, to: [1031.5, 577], turn: -24, wait: 0 },
]

/** 주인공의 발. 그림자는 발에서 늘 같은 만큼 떨어져 있다 */
const heroAt = (t: number) => {
  const go = smooth(part(t, 0, WALK))
  return { x: mix(149.3, 337.6, go), y: mix(592, 590.2, go), scale: mix(1.0138, 1, go) }
}

function poseAt(t: number): Record<string, LayerPose> {
  const { x, y, scale } = heroAt(t)
  const walking = part(t, 0, WALK)
  const startled = Math.sin(part(t, BREAK + 0.05, 0.45) * Math.PI)
  const poses: Record<string, LayerPose> = {
    shadow: { position: [x + 43.6, y - 18.5], rotation: 0 },
    hero: {
      position: [x, y - 9 * Math.abs(Math.sin(walking * Math.PI * 3)) - 20 * startled],
      rotation: 3 * Math.sin(walking * Math.PI * 3) - 5 * startled + (t > CALM ? 1.3 * Math.sin(((t - CALM) / SWAY) * Math.PI) : 0),
      scale,
    },
    // 무너진 강 그림에는 부러진 양끝과 떠내려가는 조각이 함께 그려져 있다. 조각이 그 자리에 닿을 때 바꿔 낀다
    river: { position: [785, 515], rotation: 0, opacity: smooth(part(t, BREAK + LAND - 0.1, 0.25)) },
  }
  const shake = Math.sin(t * 46) * part(t, WALK - 0.1, 0.4) * (t < BREAK ? 1 : 0)
  PIECES.forEach(({ x, y, to, turn, wait, floats }, i) => {
    const k = part(t, BREAK + wait, LAND)
    const move = floats ? k * k : settle(k)
    // 떨어지기 전에 살짝 들썩인다
    const lift = floats ? 8 * Math.sin(Math.min(1, k * 2) * Math.PI) : 0
    poses[`bridge-${i + 1}`] = {
      position: [mix(x, to[0], move), mix(y, to[1], move) - lift + shake * (i % 2 ? 1.6 : -1.2)],
      rotation: turn * move + shake * (i % 2 ? 0.9 : -0.9),
      opacity: 1 - part(t, BREAK + LAND + 0.15, 0.2),
    }
  })
  return poses
}

const cameraAt = (t: number) => {
  const k = smooth(part(t, 0, WALK))
  return { center: [mix(WIDTH / 2, 702.5, k), mix(HEIGHT / 2, 502.5, k)] as [number, number], zoom: mix(1, 1.2, k) }
}

/** hero는 주인공 그림 키. over면 이미 무너진 뒤의 모습만 보여 준다 */
export function brokenBridge(hero: string, over = false): StageScene {
  const start = poseAt(0)
  return {
    width: WIDTH,
    height: HEIGHT,
    layers: [
      { url: `${BASE}story-crossing.webp`, pivotPx: [0, 0], position: [0, 0], height: HEIGHT },
      { url: `${BASE}story-broken.webp`, name: 'river', pivotPx: [0, 0], position: start.river.position, height: 335, opacity: 0 },
      ...PIECES.map(({ x, y, pivot, h }, i) => ({ url: `${BASE}story-bridge-${i + 1}.webp`, name: `bridge-${i + 1}`, pivotPx: pivot, position: [x, y] as [number, number], height: h })),
      { url: `${BASE}p4a58870627.webp`, name: 'shadow', pivotPx: [251, 84], position: start.shadow.position, height: 70 },
      // 주인공 그림은 셋 다 크기와 발 자리가 같다
      { url: `${BASE}${hero}.webp`, name: 'hero', pivotPx: [310, 472], position: start.hero.position, height: 207.5 },
    ],
    motion: over ? { duration: 0, poseAt: () => poseAt(END), cameraAt: () => cameraAt(END) } : { duration: END, poseAt, cameraAt },
  }
}
