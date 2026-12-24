import type { LayerPose, StageMotion } from './stage'

type Point = [number, number]

/** 시간(초)·위치·높이·흔들림은 모두 장면에서 정한다. 장면 좌표(y 아래), 각도는 도 */
export type CrossingSpec = {
  /** 태우는 레이어(고래)와 타는 레이어(공룡)의 name */
  carrier: string
  rider: string
  appear: number
  jump: number
  settle: number
  cross: number
  dismount: number
  /** 태우는 쪽의 숨은 y와 제자리 y */
  hiddenY: number
  restY: number
  /** 건너기 전·후 기준점 x */
  x: [number, number]
  /** 태우는 쪽 기준점에서 탑승점까지의 오프셋 */
  seat: Point
  riderStart: Point
  riderEnd: Point
  jumpHeight: number
  dismountHeight: number
  /** 착지 무게로 내려가는 깊이, 건너기 중 위아래·기울기 최대치 */
  dip: number
  bob: number
  tilt: number
}

const WAVES = 3
const lerp = (a: number, b: number, t: number) => a + (b - a) * t
const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v))
const easeOut = (t: number) => 1 - (1 - t) ** 3
const smootherstep = (t: number) => t * t * t * (t * (6 * t - 15) + 10)
// 두 점을 잇는 직선에서 height만큼 솟았다 내려오는 포물선
const arc = (a: Point, b: Point, height: number, t: number): Point => [
  lerp(a[0], b[0], t),
  lerp(a[1], b[1], t) - 4 * height * t * (1 - t),
]

export function crossing(s: CrossingSpec): StageMotion {
  const jumpAt = s.appear
  const settleAt = jumpAt + s.jump
  const crossAt = settleAt + s.settle
  const dismountAt = crossAt + s.cross
  const duration = dismountAt + s.dismount

  function poseAt(seconds: number): Record<string, LayerPose> {
    const t = clamp(seconds, 0, duration)
    const progress = (from: number, length: number) => clamp((t - from) / length, 0, 1)
    // 건너기 시작과 끝에서 정확히 0이라 단계 사이가 튀지 않는다
    const wave = Math.sin(2 * Math.PI * WAVES * progress(crossAt, s.cross))
    const carrier: LayerPose = {
      position: [
        lerp(s.x[0], s.x[1], smootherstep(progress(crossAt, s.cross))),
        lerp(s.hiddenY, s.restY, easeOut(progress(0, s.appear))) +
          s.dip * Math.sin(Math.PI * progress(settleAt, s.settle)) -
          s.bob * wave,
      ],
      rotation: s.tilt * wave,
    }
    // 고래가 기울면 탑승점 오프셋도 같은 각도로 돌려 공룡이 등에 붙어 있게 한다
    const rad = (carrier.rotation * Math.PI) / 180
    const seat: Point = [
      carrier.position[0] + s.seat[0] * Math.cos(rad) - s.seat[1] * Math.sin(rad),
      carrier.position[1] + s.seat[0] * Math.sin(rad) + s.seat[1] * Math.cos(rad),
    ]
    const riding = t >= settleAt && t < dismountAt
    const rider: LayerPose = {
      position: riding
        ? seat
        : t < settleAt
          ? arc(s.riderStart, seat, s.jumpHeight, progress(jumpAt, s.jump))
          : arc(seat, s.riderEnd, s.dismountHeight, progress(dismountAt, s.dismount)),
      rotation: riding ? carrier.rotation : 0,
    }
    return { [s.carrier]: carrier, [s.rider]: rider }
  }

  return { duration, poseAt }
}
