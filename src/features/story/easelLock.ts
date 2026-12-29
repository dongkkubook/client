// 직접 그린 주인공은 아직 옛날 동화에 나오지 못해, 옛날 동화의 주인공 고르기에서는 이젤을 흐리게 하고 자물쇠를 붙인다. 누르면 알림만 뜬다. "내가 만들어요!"의 이젤은 열려 있다.
// 그리기를 이으면 이 파일과 index.ts의 lockEasels를 빼면 된다. 이젤을 고른 화면(easelPick.ts)이 다시 이어진다.
import { FRIEND_HERO } from '../../figma/ids'
import type { Flow, Reaction, ScreenDef } from '../../screen-player/types'

const EASEL = '고르기 / 이젤'
const OPEN = Object.values(FRIEND_HERO)
export const isEaselLocked = (id: string, name: string) => name === EASEL && !OPEN.includes(id)

const TELL: Reaction[] = [{ t: { type: 'ON_CLICK' }, a: [{ toast: '주인공 그리기는 아직 구현하지 않았어요' }] }]

export function lockEasels(screens: Record<string, ScreenDef>, flow: Flow) {
  for (const [id, def] of Object.entries(screens)) {
    const hot = flow.screens[id]?.hots.find((one) => one.n === EASEL)
    if (!hot || !isEaselLocked(id, EASEL)) continue
    hot.on = TELL
    screens[id] = { ...def, layers: def.layers.map((L) => (L.n === EASEL ? { ...L, k: 'xeasel-locked' } : L)) }
  }
}
