// 구름 놀이의 단계와, 놀이가 화면에서 찾는 층의 이름
import preview from './preview.webp?inline'

/** 구름을 문지른다 → 마지막 구름을 누른다 → 구름이 걷힌다 → 뒤의 장면이 이어진다 */
export const CLOUD_STEPS = ['cloud', 'last', 'open', 'play'] as const
export type CloudStep = (typeof CLOUD_STEPS)[number]

export const CLOUD_COVER = 'cloud-cover'
/** 원본을 기다리거나 받지 못한 동안에도 같은 구름이 보이도록 작은 그림을 번들에 넣는다 */
export const CLOUD_UNDER = `#fff9ec url("${preview}") center / cover`
export const LAST_CLOUD = '마지막 구름 (누르는 곳)'
/** 마지막 구름이 다 내려올 때까지(ms) */
export const LAST_LANDS = 700
/** 아이가 구름을 걷은 만큼 채우는 막대와, 그 끝을 따라가는 별 */
export const CLOUD_BAR = '구름 놀이 채움'
export const CLOUD_STAR = '구름 놀이 별'
