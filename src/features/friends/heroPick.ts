// "내가 만들어요!"의 누가 나올까요(SCR-13·19): 빨간 모자의 주인공 고르기에서 인형을 정한 친구로 바꿔 만든다. 크기와 자리, 이젤, 조명은 빨간 모자와 같다.
import { click, go } from '../../screen-player/actions'
import { FRIEND_HERO, HERO_SCREENS, SCREEN } from '../../figma/ids'
import { HERO_BAND, HERO_DOLL } from './picks'
import { HERO_DRAW } from '../drawing'
import type { Action, Flow, ScreenDef } from '../../screen-player/types'

const isDoll = ({ n }: { n: string }) => /^고르기 \/ (?!이젤)/.test(n)
const DOLL = '고르기 / 내 친구'
const EASEL = '고르기 / 이젤'
/** 이야기로 이어 가는 일은 아직 없다 */
export const NOT_YET: Action[] = [{ toast: '"내가 만들어요!"는 아직 구현하지 않았어요' }]

/** 이젤을 고른 화면(addEaselPicks)도 여기서 만든 두 화면에서 나온다. 그래서 그 앞에 부른다 */
export function addHeroFriend(screens: Record<string, ScreenDef>, flow: Flow) {
  const { before, after } = FRIEND_HERO
  const [[small, big]] = Object.entries(HERO_SCREENS)
  for (const [from, id, code] of [[small, before, 'SCR-13'], [big, after, 'SCR-19']]) {
    const layers = screens[from].layers.map((L) => (isDoll(L) ? { ...L, n: DOLL, k: HERO_DOLL } : L.n === '안내 띠' && id === after ? { ...L, k: HERO_BAND, txt: '내 친구랑 / 갈까요?' } : L))
    screens[id] = { ...screens[from], id, code, name: `누가 나올까 · 내가 만들어요 · ${id === before ? '고르기 전' : '내 친구를 고른 뒤'}`, layers }
    flow.screens[id] = structuredClone(flow.screens[from])
    for (const hot of flow.screens[id].hots) {
      if (hot.n === '뒤로') hot.on = click(go(SCREEN.home))
      if (hot.n === '가자!') hot.on = click(NOT_YET)
      // addEaselPicks가 이 연결을 이젤을 고른 화면의 "가자!"로 옮긴다
      if (hot.n === EASEL) hot.on = click([{ go: HERO_DRAW.blank, tr: { type: 'SMART_ANIMATE', d: 0.5, e: 'GENTLE' } }])
      if (isDoll(hot)) Object.assign(hot, { n: DOLL, on: click([{ go: after, tr: { type: 'SMART_ANIMATE', d: 0.35, e: 'EASE_OUT' } }]) })
    }
  }
}
