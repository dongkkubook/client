// "내가 만들어요!"의 누가 나올까요(SCR-13·19): 빨간 모자의 주인공 고르기에서 인형을 정한 친구로 바꿔 만든다. 크기와 자리, 이젤, 조명은 빨간 모자와 같다.
import { click, go } from '../../screen-player/actions'
import { FRIEND_HERO, HERO_SCREENS, PLACE_SCREENS, SCREEN } from '../../figma/ids'
import { HERO_BAND, HERO_DOLL } from './picks'
import type { Action, Flow, ScreenDef } from '../../screen-player/types'

const isDoll = ({ n }: { n: string }) => /^고르기 \/ (?!이젤)/.test(n)
const DOLL = '고르기 / 내 친구'
/** 장소를 고른 뒤의 일은 아직 없다 */
export const NOT_YET: Action[] = [{ toast: '"내가 만들어요!"는 아직 구현하지 않았어요' }]
/** 장소를 함께 고를 주인공이 이젤에서 그린 주인공인지. 아니면 내 친구다 */
export const BY_DRAWN = 'heroDrawn'
export const toPlaces = (drawn: boolean): Action[] => [{ set: BY_DRAWN, v: drawn }, ...go(PLACE_SCREENS[0])]

/** 이젤을 고른 화면(addEaselPicks)도 여기서 만든 두 화면에서 나온다. 그래서 그 앞에 부른다 */
export function addHeroFriend(screens: Record<string, ScreenDef>, flow: Flow) {
  const { before, after } = FRIEND_HERO
  flow.vars[BY_DRAWN] = { name: '그린 주인공과 장소를 고르는지', type: 'BOOLEAN', def: false }
  const [[small, big]] = Object.entries(HERO_SCREENS)
  for (const [from, id, code] of [[small, before, 'SCR-13'], [big, after, 'SCR-19']]) {
    const layers = screens[from].layers.map((L) => (isDoll(L) ? { ...L, n: DOLL, k: HERO_DOLL } : L.n === '안내 띠' && id === after ? { ...L, k: HERO_BAND, txt: '내 친구랑 / 갈까요?' } : L))
    screens[id] = { ...screens[from], id, code, name: `누가 나올까 · 내가 만들어요 · ${id === before ? '고르기 전' : '내 친구를 고른 뒤'}`, layers }
    flow.screens[id] = structuredClone(flow.screens[from])
    for (const hot of flow.screens[id].hots) {
      if (hot.n === '뒤로') hot.on = click(go(SCREEN.home))
      if (hot.n === '가자!') hot.on = click(toPlaces(false))
      if (isDoll(hot)) Object.assign(hot, { n: DOLL, on: click([{ go: after, tr: { type: 'SMART_ANIMATE', d: 0.35, e: 'EASE_OUT' } }]) })
    }
  }
}
