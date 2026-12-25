// 주인공이나 이젤을 고른 순간: 고른 것이 통통 튀어나오고 → 조명이 위에서 켜지고 → 안내 띠 → 반짝이 → 가자! 차례로 나온다.
import type { Layer } from '../../data/types'

/** 차례마다 시작하는 때(ms). 가자!는 마지막 반짝이 다음이다 */
export const CUE = { hop: 0, light: 250, title: 420, stars: 600, starGap: 70, go: 900 }
export const HOP = 600
export const LIGHT = 280

/** 고른 것(인형이나 이젤)인지: 고르기 층이 더 커지면 고른 것이다 */
export const isPicked = (was: Layer, L: Layer) => L.n.startsWith('고르기 / ') && L.w > was.w

/** 발판 바닥의 높이. 인형은 여기를 딛고 커진다 */
const FOOT = 0.97
export const HOP_ORIGIN = `50% ${FOOT * 100}%`

/** 작은 자리에서 웅크렸다가 뛰어올라 앞자리에 내려앉는다. 발판도 함께 뛰어 확대가 아니라 앞으로 나온 것처럼 보인다 */
export function hopFrames(was: Layer, L: Layer): Keyframe[] {
  const s = was.w / L.w
  const x = was.x + was.w / 2 - (L.x + L.w / 2)
  const y = was.y + was.h * FOOT - (L.y + L.h * FOOT)
  /** 작은 자리에서 얼마나 왔는지(0~1), 뛴 높이(px), 납작함(1보다 작으면 웅크림) */
  const at = (part: number, up: number, squash: number) => {
    const size = s + (1 - s) * part
    return { transform: `translate(${x * (1 - part)}px, ${y * (1 - part) - up}px) scale(${size * (2 - squash)}, ${size * squash})` }
  }
  return [
    { ...at(0, 0, 1), easing: 'ease-out' },
    { ...at(0, 0, 0.92), offset: 0.15, easing: 'cubic-bezier(.2,.6,.4,1)' },
    { ...at(0.65, 34, 1.04), offset: 0.42, easing: 'cubic-bezier(.6,0,.8,.5)' },
    { ...at(1, 0, 0.94), offset: 0.64, easing: 'ease-out' },
    { ...at(1, 7, 1.02), offset: 0.8, easing: 'ease-in-out' },
    { ...at(1, 0, 0.99), offset: 0.92, easing: 'ease-in-out' },
    at(1, 0, 1),
  ]
}

/** 별 네 개의 배치. 때가 되면 배치가 통째로 바뀐다. 값은 원래 자리에서 떨어진 px이고, 고른 것과 안내 띠, 가자!를 가리지 않는다 */
const STAR_SETS: Record<string, [number, number]>[] = [
  { '반짝이 1': [0, 0], '반짝이 2': [0, 0], '반짝이 3': [0, 0], '반짝이 4': [0, 0], '이젤 반짝이 1': [0, 0], '이젤 반짝이 2': [0, 0], '이젤 반짝이 3': [0, 0], '이젤 반짝이 4': [0, 0] },
  { '반짝이 1': [-34, 52], '반짝이 2': [-20, -68], '반짝이 3': [4, 58], '반짝이 4': [-21, 50], '이젤 반짝이 1': [-26, 60], '이젤 반짝이 2': [-16, -68], '이젤 반짝이 3': [-4, 58], '이젤 반짝이 4': [-6, 60] },
  { '반짝이 1': [2, -86], '반짝이 2': [16, 54], '반짝이 3': [6, -20], '반짝이 4': [19, -40], '이젤 반짝이 1': [10, -50], '이젤 반짝이 2': [32, 50], '이젤 반짝이 3': [6, -26], '이젤 반짝이 4': [12, -40] },
  { '반짝이 1': [-26, -32], '반짝이 2': [14, -34], '반짝이 3': [-4, 108], '반짝이 4': [-5, 90], '이젤 반짝이 1': [-18, 30], '이젤 반짝이 2': [12, -35], '이젤 반짝이 3': [8, 80], '이젤 반짝이 4': [2, 105] },
]
/** 배치 하나가 머무는 시간(ms). 사라지고 피어나는 시간도 들어 있다 */
export const STAR_HOLD = 2600
/** 이 별이 배치마다 있을 자리. 배치에 없는 별이면 빈 목록이다 */
export const spotsOf = (L: Layer) => STAR_SETS.flatMap((set) => (set[L.n] ? [set[L.n]] : []))
