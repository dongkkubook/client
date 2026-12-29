// 이야기 속 말하기: 내 차례(SCR-05A) → 말하는 중(SCR-05B). Figma에는 공룡 이야기의 그림 한 벌뿐이다.
// 그래서 "말할래!"가 있는 장면마다 그 장면의 배경과 주인공 위에 얹은 화면을 만든다. 뒤로를 누르면 들어온 장면으로 돌아간다.
import { go } from '../../screen-player/actions'
import { SCREEN } from '../../figma/ids'
import type { Flow, Hot, Layer, ScreenDef } from '../../screen-player/types'

/** Figma의 화면. "말할래!"의 연결이 내 차례를 가리키는 장면에 붙인다 */
const TURN = SCREEN.turn
const TALKING = SCREEN.talking
const TURN_END = '-turn'
const TALKING_END = '-talking'
/** 장면 id → 그 장면의 내 차례, 말하는 중 화면 id */
export const turnOf = (scene: string) => `${scene}${TURN_END}`
export const talkingOf = (scene: string) => `${scene}${TALKING_END}`
/** 말하는 중 화면이면 그 앞의 내 차례 화면 id */
export const turnBefore = (id: string) => (id.endsWith(TALKING_END) ? turnOf(id.slice(0, -TALKING_END.length)) : undefined)
/** 내 차례 화면이면 그다음의 말하는 중 화면 id */
export const talkingAfter = (id: string) => (id.endsWith(TURN_END) ? talkingOf(id.slice(0, -TURN_END.length)) : undefined)
/** 내 차례나 말하는 중 화면을 연 장면 */
export const talkScene = (id: string) => id.replace(/-(turn|talking)$/, '')

export const MIC = '큰 마이크'
const isScene = (L: Layer) => L.p === '배경' || L.p === '장면'

export function addTalks(screens: Record<string, ScreenDef>, flow: Flow) {
  for (const [scene, { hots }] of Object.entries(flow.screens)) {
    const say = hots.flatMap((hot) => hot.on).find((on) => on.a.some((a) => 'go' in a && a.go === TURN))
    if (!say || !screens[scene]) continue
    say.a = go(turnOf(scene))
    /** 누르는 곳의 이름 → 가는 화면. 여기에 없는 것은 Figma의 연결 그대로다 */
    const links: Record<string, string> = { 뒤로: scene, [MIC]: talkingOf(scene) }
    for (const [figma, id] of [[TURN, turnOf(scene)], [TALKING, talkingOf(scene)]]) {
      const layers = [...screens[scene].layers.filter(isScene), ...screens[figma].layers.filter((L) => !isScene(L))]
      screens[id] = { ...screens[figma], id, layers }
      // 화면 자체에 걸린 연결(한동안 조용할 때, 되묻기)은 진짜 마이크를 붙일 때 넣는다
      const spots = flow.screens[figma].hots.filter((hot) => !hot.self)
      flow.screens[id] = { hots: spots.map((hot): Hot => (links[hot.n] ? { ...hot, on: [{ t: { type: 'ON_CLICK' }, a: go(links[hot.n]) }] } : hot)) }
    }
  }
  // 공룡이 서 있는 Figma의 두 장은 쓰지 않는다
  for (const figma of [TURN, TALKING]) {
    delete screens[figma]
    delete flow.screens[figma]
  }
}
