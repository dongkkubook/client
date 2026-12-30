// 도착: 장소 고르기에서 "가자!"를 누르면 그 장소의 무대에 고른 주인공이 선다. 화면은 한 장이고, 어느 무대인지는 누른 때의 장소로 정한다(part.ts). 뒤의 사건과 질문은 아직 없다.
import { PLACE_ARRIVE } from '../../figma/ids'
import type { Layer, ScreenDef } from '../../screen-player/types'
import { isPlace, type Place } from './places'

/** 장소 → 무대와 주인공의 발끝. 무대는 "바탕 그림~무대 이름"이고 조각은 이야기의 종이 무대가 세운다 (features/story/popup.ts) */
const FOOT = [395, 579]
const STAGES: Record<string, { k: string; foot?: number[] }> = {
  forest: { k: 'stage-forest~forest' },
  flower: { k: 'stage-flower~flower_field' },
  // 가운데에는 표지판이 있어 옛날 동화의 주인공이 서던 자리에 선다
  village: { k: 'story-v-sky~place_village', foot: [149, 591] },
  beach: { k: 'stage-beach~place_beach' },
  snow: { k: 'stage-snow~place_snow' },
  space: { k: 'stage-space~place_space' },
}
const [W, H] = [160.4, 189]
export const [SHADE, HERO, SAY] = ['arrive-shade', 'arrive-hero', '안내 친구 내레이션']

/** 고른 주인공이 나오는 화면인지 */
export const hasHero = (id: string) => isPlace(id) || id === PLACE_ARRIVE

export function withArrival(def: ScreenDef, place: Place): ScreenDef {
  if (def.id !== PLACE_ARRIVE) return def
  const { k, foot: [x, y] = FOOT } = STAGES[place.key]
  const scene: Layer[] = [
    { ...def.layers[0], k },
    { n: '주인공 그늘', id: SHADE, p: '배경', under: 'radial-gradient(closest-side, rgb(62 44 28 / .45), transparent)', x: x - 62, y: y - 16, w: 144, h: 22 },
    { n: '주인공 / 도착한 친구', id: HERO, p: '장면', k: 'pebdf4a0a86', x: x - W / 2, y: y - H, w: W, h: H },
  ]
  return { ...def, layers: [...scene, ...def.layers.slice(1).map((L) => (L.n === SAY ? { ...L, txt: `우리는 ${place.name}에 / 도착했어요!` } : L))] }
}
