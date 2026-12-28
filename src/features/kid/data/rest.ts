// 이야기 멈춤(SCR-67). 나가기 확인처럼 보던 장면 위에 커튼과 버튼을 얹은 화면을 장면마다 만든다. 그래서 "이어 볼래!"를 누르면 멈춘 장면으로 돌아간다.
import { go } from '../../../screen-player/actions'
import { SCREEN } from '../../../figma/ids'
import { button, linkTo } from './leaveAsk'
import type { Flow, Layer, ScreenDef } from '../../../screen-player/types'

/** Figma의 멈춘 화면. 멈춤 버튼의 연결이 이 화면을 가리키는 장면에 붙인다 */
const FIGMA_REST = SCREEN.rest
/** 장면 id → 그 장면의 멈춘 화면 id */
export const restOf = (scene: string) => `${scene}-rest`
/** 커튼을 그리는 층의 이름 (layers/screens/curtain.ts) */
export const CURTAIN = '쉬는 커튼'

const hidden = (L: Layer) => L.n === '진행 별' || L.n === '멈춤' || L.n.endsWith('내레이션')
/** 말과 버튼은 커튼이 맞닿은 뒤에 나온다(ms) */
const CLOSED = 930
const CLOTH: Layer = { n: CURTAIN, id: 'rest-curtain', x: 0, y: 0, w: 1194, h: 834 }
const RESUME: Layer = { n: '이어 볼래!', id: 'rest-go', k: 'rest-go', x: 423, y: 223, w: 353, h: 334, b: [427, 224, 340, 320.57], after: CLOSED }
const ASK: Layer = { n: '쉬는 내레이션', id: 'rest-ask', k: 'rest-ask', x: 219, y: 572, w: 756, h: 241, txt: '잠깐 쉬어요! / 이어 볼까요?', after: CLOSED }

/** 홈 버튼은 장면과 똑같이 나가기 확인으로 가므로 addLeaveAsks 다음에 부른다 */
export function addRests(screens: Record<string, ScreenDef>, flow: Flow) {
  for (const [scene, { hots }] of Object.entries(flow.screens)) {
    const pause = linkTo(hots, FIGMA_REST)
    if (!pause || !screens[scene]) continue
    const id = restOf(scene)
    pause.a = go(id)
    // 커튼은 장면을 다 가리고, 종이 틀과 홈·음악 버튼은 그 앞에 남는다
    const layers = screens[scene].layers.filter((L) => !hidden(L)).flatMap((L) => (L.n === '종이 틀' ? [CLOTH, L] : [L]))
    screens[id] = { ...screens[scene], id, code: 'SCR-67', name: '이야기 멈춤', layers: [...layers, ASK, RESUME] }
    flow.screens[id] = { hots: [...hots.filter((h) => h.n === '홈' || h.n === '음악'), button(RESUME, scene)] }
  }
}
