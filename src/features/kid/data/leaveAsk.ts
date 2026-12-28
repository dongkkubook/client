// 이야기 나가기 확인(SCR-10B). Figma에는 배경이 정해진 한 장뿐이라, 보던 장면 위에 어두운 층과 버튼을 얹은 화면을 장면마다 만든다.
import { SCREEN } from './figma'
import type { Action, Flow, Hot, Layer, ScreenDef } from './types'

/** Figma의 나가기 확인 화면. 홈 버튼의 연결이 이 화면을 가리키는 장면에 확인을 붙인다 */
const FIGMA_ASK = SCREEN.leaveAsk
/** 장면 id → 그 장면의 나가기 확인 화면 id */
export const leaveAskOf = (scene: string) => `${scene}-leave`

/** 보던 장면에서 숨기는 것: 위쪽 막대, 이야기 글, 질문의 두 버튼과 어두운 층 */
const covered = (L: Layer) => /위쪽 막대|고르기 버튼 줄/.test(L.p ?? '') || L.n.endsWith('내레이션') || L.n === '어두운 층'
const STAY: Layer = { n: '더 볼래!', id: 'leave-stay', k: 'pc1304b52c3', x: 236, y: 223, w: 353, h: 335, b: [240, 224, 340, 320.57] }
const LEAVE: Layer = { n: '그만 볼래!', id: 'leave-go', k: 'p34881a0da3', x: 610, y: 223, w: 353, h: 335, b: [614, 224, 340, 320.57] }
const ON_TOP: Layer[] = [
  { n: '어두운 층', id: 'leave-dim', x: 0, y: 0, w: 1194, h: 834 },
  STAY,
  LEAVE,
  { n: '나가기 확인 내레이션', id: 'leave-ask', k: 'xleave-ask', x: 219, y: 572, w: 756, h: 241, txt: '더 볼까요, / 그만 볼까요?' },
]

/** 두 버튼을 함께 누르면 이야기에 남는다. 나갔다 오면 처음부터 다시 봐야 한다 */
export const staysFirst = (layer?: string, other?: string) => layer === STAY.id && other === LEAVE.id

export const go = (id: string): Action[] => [{ go: id, tr: { type: 'SMART_ANIMATE', d: 0.3, e: 'EASE_OUT' } }]
export const button = ({ id, n, b }: Layer, to: string): Hot => ({ id, n, box: b, layer: id, on: [{ t: { type: 'ON_CLICK' }, a: go(to) }] })

/** 그 화면으로 가는 연결 */
export const linkTo = (hots: Hot[], id: string) => hots.flatMap((hot) => hot.on).find((on) => on.a.some((a) => 'go' in a && a.go === id))

export function addLeaveAsks(screens: Record<string, ScreenDef>, flow: Flow) {
  for (const [scene, { hots }] of Object.entries(flow.screens)) {
    const home = linkTo(hots, FIGMA_ASK)
    if (!home || !screens[scene]) continue
    const id = leaveAskOf(scene)
    home.a = go(id)
    screens[id] = { ...screens[scene], id, code: 'SCR-10B', name: '이야기 나가기 확인', layers: [...screens[scene].layers.filter((L) => !covered(L)), ...ON_TOP] }
    flow.screens[id] = { hots: [button(STAY, scene), button(LEAVE, SCREEN.home)] }
  }
}
