// 이야기 속 그리기와 말하기를 오간다. 그리다가 말하기에 갔으면 뒤로를 눌러 그리던 화면으로 온다.
import { go } from '../../screen-player/actions'
import { FOREST_ASKS, PLAY_ASKS, TALE_SCREEN, VARIABLE } from '../../figma/ids'
import { DRAW, STORY_DRAWS } from '../drawing'
import { linkTo } from './leaveAsk'
import { askOf } from './live'
import { heardOf } from './heardSign'
import { photosOf, pickedOf } from './photoPick'
import { talkingOf, turnOf } from './talk'
import type { Action, Expr, Flow } from '../../screen-player/types'

/** 고른 동화의 질문. 맨 앞은 빨간 모자이고, 동화를 고르지 않고 주소로 바로 열었을 때도 쓴다 */
const QUESTIONS = Object.values(TALE_SCREEN).map(({ question }) => question)
/** 강가와 마을의 질문 화면과, 숲 이야기에서 묻는 화면 */
export const ASKS = [...QUESTIONS, ...QUESTIONS.map(askOf), ...FOREST_ASKS, ...PLAY_ASKS]
/** 말하기에 다녀오는 동안에는 그리던 그림을 버리지 않는다 */
export const TALK_IDS = ASKS.flatMap((id) => [turnOf(id), talkingOf(id), heardOf(id), photosOf(id), pickedOf(id)])
/** "말할래!"를 누른 그리기 화면(1부터). 질문에서 바로 갔으면 0이다. 말하기의 뒤로가 이것을 보고 돌아갈 곳을 정한다 */
export const CAME_FROM = 'drawTalk'

/** 말하기는 고른 동화의 장면에서 한다 */
const toTalk: Action = { if: QUESTIONS.map((id, i) => ({ c: i ? ['EQUALS', `$${VARIABLE.tale}`, i + 1] as Expr : null, a: go(turnOf(id)) })).reverse() }
/** "말할래!"를 누르면 하는 일. index는 몇 번째 그리기 화면인지 */
export const talkFrom = (index: number): Action[] => [{ set: CAME_FROM, v: index + 1 }, toTalk]

/** 마이크를 못 쓸 때 갈 그리기 화면. 그리다가 왔으면 그리던 화면, 아니면 빈 도화지 */
export const previousDrawing = (vars: Record<string, unknown>): string | undefined => STORY_DRAWS[Number(vars[CAME_FROM]) - 1]
export const drawAfterTalk = (vars: Record<string, unknown>) => previousDrawing(vars) ?? DRAW.blank

/** 그리다가 말하기에 갔으면 뒤로를 눌러 그리던 화면으로 온다. 말하기의 뒤로를 고치므로 addTalks 다음에 부른다 */
export function linkTalks(flow: Flow) {
  flow.vars[CAME_FROM] = { name: '말하기를 연 그리기 화면', type: 'FLOAT', def: 0 }
  const back = STORY_DRAWS.map((id, i) => ({ c: ['EQUALS', `$${CAME_FROM}`, i + 1] as Expr, a: go(id) }))
  for (const question of ASKS) {
    linkTo(flow.screens[question].hots, turnOf(question))!.a.unshift({ set: CAME_FROM, v: 0 })
    for (const id of [turnOf(question), talkingOf(question)]) linkTo(flow.screens[id].hots, question)!.a = [{ if: [...back, { c: null, a: go(question) }] }]
  }
}
