// "내가 만들어요!"의 이젤에서 주인공 그리기(SCR-22, 23), 오리기(SCR-24), 오려 낸 뒤(SCR-25). 친구 그리기의 화면을 그대로 쓰고, 돌아가는 곳과 "다 그렸어!"만 바꾼다.
import { click, go } from '../../screen-player/actions'
import { FRIEND_HERO, HERO_PAPER } from '../../figma/ids'
import { FRIEND_DRAW, HERO_DRAW } from '../drawing'
import { CUT, HELLO } from './draw'
import { NOT_YET } from './heroPick'
import type { Flow, ScreenDef } from '../../screen-player/types'

/** 친구 그리기의 화면 → 주인공 그리기의 화면 */
const TWINS: Record<string, string> = {
  [FRIEND_DRAW.blank]: HERO_DRAW.blank,
  [FRIEND_DRAW.drawn]: HERO_DRAW.drawn,
  [FRIEND_DRAW.confirm]: HERO_DRAW.confirm,
  [FRIEND_DRAW.wiped]: HERO_DRAW.wiped,
  [CUT]: HERO_PAPER.cut,
  [HELLO]: HERO_PAPER.hello,
}

/** 친구 그리기(addFriendDrawing) 다음에 부른다 */
export function addHeroDrawing(screens: Record<string, ScreenDef>, flow: Flow) {
  for (const [from, id] of Object.entries(TWINS)) {
    const { code, name } = screens[from]
    screens[id] = { ...screens[from], id, code: `${code}H`, name: `${name} · 내가 만들어요` }
    flow.screens[id] = JSON.parse(JSON.stringify(flow.screens[from]), (key, value) => (key === 'go' ? (TWINS[value] ?? value) : value))
    for (const hot of flow.screens[id].hots) {
      // 그리던 그림이 이젤에 걸려 있어, 지울지 묻지 않는다
      if (hot.n.startsWith('뒤로')) hot.on = click(go(FRIEND_HERO.before))
      if (id !== HERO_PAPER.hello) continue
      if (hot.n.startsWith('더 그릴래!')) hot.on = click(go(HERO_DRAW.drawn))
      if (hot.n.startsWith('다 그렸어!')) hot.on = click(NOT_YET)
    }
  }
}
