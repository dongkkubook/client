// 누가 나올까요의 이젤에서 주인공 그리기(SCR-22, 23), 오리기(SCR-24), 오려 낸 뒤(SCR-25). 친구 그리기의 화면을 그대로 쓰고, 돌아가는 곳과 "다 그렸어!"만 바꾼다. 그다음은 이름 말하기(heroName.ts)다.
// "내가 만들어요!"와 옛날 동화 세 편이 같은 도화지를 쓰므로, 어디서 그려도 그림은 하나다.
import { click, go } from '../../screen-player/actions'
import { EASEL_PICKS, HERO_PAPER, SCREEN } from '../../figma/ids'
import { FRIEND_DRAW, HERO_DRAW } from '../drawing'
import { CUT, HELLO } from './draw'
import { NOT_YET } from './heroPick'
import type { Action, Expr, Flow, ScreenDef } from '../../screen-player/types'

/** 친구 그리기의 화면 → 주인공 그리기의 화면 */
const TWINS: Record<string, string> = {
  [FRIEND_DRAW.blank]: HERO_DRAW.blank,
  [FRIEND_DRAW.drawn]: HERO_DRAW.drawn,
  [FRIEND_DRAW.confirm]: HERO_DRAW.confirm,
  [FRIEND_DRAW.wiped]: HERO_DRAW.wiped,
  [CUT]: HERO_PAPER.cut,
  [HELLO]: HERO_PAPER.hello,
}

/** 도화지를 연 누가 나올까요(EASEL_PICKS의 차례). 뒤로와 알림 글이 이것을 본다 */
const CAME_FROM = 'heroFrom'
/** 그린 주인공이 이야기에 나오는 일은 아직 없다. 어디서 그렸는지에 따라 알림 글이 다르다 */
export const NO_STORY: Action[] = [{ if: [{ c: ['EQUALS', `$${CAME_FROM}`, 0], a: NOT_YET }, { c: null, a: [{ toast: '그린 주인공의 이야기는 아직 구현하지 않았어요' }] }] }]

/** 친구 그리기(addFriendDrawing) 다음에 부른다 */
export function addHeroDrawing(screens: Record<string, ScreenDef>, flow: Flow) {
  flow.vars[CAME_FROM] = { name: '도화지를 연 누가 나올까요', type: 'FLOAT', def: 0 }
  EASEL_PICKS.forEach(([, , easel], i) => {
    const start = flow.screens[easel].hots.find((hot) => hot.n === '가자!')!
    start.on = click([{ set: CAME_FROM, v: i }, { go: HERO_DRAW.blank, tr: { type: 'SMART_ANIMATE', d: 0.5, e: 'GENTLE' } }])
  })
  const back: Action = { if: EASEL_PICKS.map(([before], i) => ({ c: i ? ['EQUALS', `$${CAME_FROM}`, i] as Expr : null, a: go(before) })).reverse() }
  for (const [from, id] of Object.entries(TWINS)) {
    const { code, name } = screens[from]
    screens[id] = { ...screens[from], id, code: `${code}H`, name: `${name} · 이젤` }
    flow.screens[id] = JSON.parse(JSON.stringify(flow.screens[from]), (key, value) => (key === 'go' ? (TWINS[value] ?? value) : value))
    for (const hot of flow.screens[id].hots) {
      // 그리던 그림이 이젤에 걸려 있어, 지울지 묻지 않는다
      if (hot.n.startsWith('뒤로')) hot.on = click([back])
      if (id !== HERO_PAPER.hello) continue
      if (hot.n.startsWith('더 그릴래!')) hot.on = click(go(HERO_DRAW.drawn))
      // 이야기의 말하기처럼 이어 두면 addTalks가 이 화면의 말하기를 만든다
      if (hot.n.startsWith('다 그렸어!')) hot.on = click(go(SCREEN.turn))
    }
  }
}
