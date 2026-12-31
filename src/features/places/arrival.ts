// 도착: 장소 고르기에서 "가자!"를 누르면 그 장소의 무대에 고른 주인공이 선다. 화면은 한 장이고, 어느 무대인지는 누른 때의 장소로 정한다(part.ts). 숲은 여기서 이야기가 이어지고(features/story/forest.ts), 다른 곳의 이야기는 아직 없다.
import { isForest, PLACE_ARRIVE } from '../../figma/ids'
import type { Layer, ScreenDef } from '../../screen-player/types'
import { isPlace, shadeAt, type Place } from './places'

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
export const [SHADE, HERO, SAY] = ['arrive-shade', 'arrive-hero', '안내 친구 내레이션']

/** 고른 주인공이 나오고 말하는 화면인지 */
export const hasHero = (id: string) => isPlace(id) || id === PLACE_ARRIVE || isForest(id)

export function withArrival(def: ScreenDef, place: Place): ScreenDef {
  if (def.id !== PLACE_ARRIVE) return def
  const { k, foot: [x, y] = FOOT } = STAGES[place.key]
  const put = (L: Layer): Layer => {
    if (L.id === SHADE) return shadeAt(SHADE, x, y)
    if (L.id === HERO) return { ...L, x: x - L.w / 2, y: y - L.h }
    return L.n === SAY ? { ...L, txt: `우리는 ${place.name}에 / 도착했어요!` } : L
  }
  return { ...def, layers: [{ ...def.layers[0], k }, ...def.layers.slice(1).map(put)] }
}
