// 누가 나올까요의 이젤에서 주인공 그리기(SCR-22, 23), 오리기(SCR-24), 오려 낸 뒤(SCR-25). 친구 그리기의 화면을 그대로 쓰고, 돌아가는 곳만 바꾼다. 그다음은 이름 말하기(heroName.ts)다.
// "내가 만들어요!"와 옛날 동화 세 편이 같은 도화지를 쓰므로, 어디서 그려도 그림은 하나다.
import { click, go } from '../../screen-player/actions'
import { EASEL_PICKS, HERO_PAPER, PLAY, SCREEN } from '../../figma/ids'
import { FRIEND_DRAW, HERO_DRAW } from '../drawing'
import { CUT, HELLO } from './draw'
import { BY_DRAWN } from './heroPick'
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

/** 도화지를 연 누가 나올까요(EASEL_PICKS의 차례). 뒤로와 "좋아!"가 이것을 본다 */
const CAME_FROM = 'heroFrom'
/** "내가 만들어요!"에서 그렸으면 장소를 고르러 간다. 옛날 동화에 그린 주인공이 나오는 일은 아직 없다 */
export const AFTER_NAME: Action[] = [{ if: [{ c: ['EQUALS', `$${CAME_FROM}`, 0], a: [{ set: BY_DRAWN, v: true }, ...go(PLAY.wait(0))] }, { c: null, a: [{ toast: '그린 주인공의 이야기는 아직 구현하지 않았어요' }] }] }]

/** 친구 그리기(addFriendDrawing) 다음에 부른다 */
export function addHeroDrawing(screens: Record<string, ScreenDef>, flow: Flow) {
  flow.vars[CAME_FROM] = { name: '도화지를 연 누가 나올까요', type: 'FLOAT', def: 0 }
  EASEL_PICKS.forEach(([, , easel], i) => {
    const start = flow.screens[easel].hots.find((hot) => hot.n === '가자!')!
    start.on = click([{ set: CAME_FROM, v: i }, { go: HERO_DRAW.blank, tr: { type: 'SMART_ANIMATE', d: 0.5, e: 'GENTLE' } }])
  })
  // "내가 만들어요!"는 누구로 할지 고르지 않고 바로 도화지를 연다
  for (const home of [SCREEN.home, SCREEN.homeInvite]) for (const hot of flow.screens[home].hots) if (/이젤/.test(hot.n)) hot.on = click([{ set: CAME_FROM, v: 0 }, { go: HERO_DRAW.blank, tr: { type: 'SMART_ANIMATE', d: 0.5, e: 'GENTLE' } }])
  const back: Action = { if: EASEL_PICKS.map(([before], i) => ({ c: i ? ['EQUALS', `$${CAME_FROM}`, i] as Expr : null, a: go(i ? before : SCREEN.home) })).reverse() }
  for (const [from, id] of Object.entries(TWINS)) {
    const { code, name } = screens[from]
    screens[id] = { ...screens[from], id, code: `${code}H`, name: `${name} · 이젤` }
    flow.screens[id] = JSON.parse(JSON.stringify(flow.screens[from]), (key, value) => (key === 'go' ? (TWINS[value] ?? value) : value))
    for (const hot of flow.screens[id].hots) {
      // 그리던 그림이 이젤에 걸려 있어, 지울지 묻지 않는다
      if (hot.n.startsWith('뒤로')) hot.on = click([back])
      if (id !== HERO_PAPER.hello) continue
      if (hot.n.startsWith('더 그릴래!')) hot.on = click(go(HERO_DRAW.drawn))
    }
  }
}
