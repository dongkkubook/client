// 이젤에서 그린 주인공과 내 친구에서 그린 친구에게 말로 이름 붙이기: 말할 때(SCR-60) → 말하는 중(SCR-60B) → 이름이 붙은 뒤(SCR-61). 앞의 두 장은 "안녕!" 하는 화면(SCR-25) 위에 이야기의 마이크를 얹어 만든다.
import { OFFLINE } from '../../api/offline'
import { boxOf, click, go } from '../../screen-player/actions'
import { FRIEND_PAPER, HERO_PAPER, LAYER } from '../../figma/ids'
import { JOIN } from './draw'
import { NO_STORY } from './heroDraw'
import { callOf, PLAIN_PAPER, whileNew } from './picks'
import type { Action, Flow, Hot, ScreenDef } from '../../screen-player/types'

/** 이름을 짓는 차례: "안녕!", 말할 때, 말하는 중, 이름이 붙은 뒤 */
type Naming = Record<'hello' | 'turn' | 'talking' | 'named', string>
const NAMINGS: Naming[] = [HERO_PAPER, FRIEND_PAPER]
/** 그 화면이 든 차례 */
export const namingOf = (id: string) => NAMINGS.find(({ hello, turn, talking, named }) => [hello, turn, talking, named].includes(id))
const MADE = '살아난 그림'
const NAME = '안녕! 이름'
const ASK = '친구 이름이 뭐예요? / 말해 봐요!'
const ASK_AGAIN = '또 듣고 싶어요! / 이름이 뭐예요?'

/** 말풍선에 한 줄로 쓰는 가장 긴 이름과 "야!"의 글자 수 */
const ONE_LINE = 5
/** 이름 끝에 받침이 있으면 "이야!", 없으면 "야!". 한 줄에 넘치면 "야!"를 다음 줄로 내린다 */
export function helloOf(name: string): string[] {
  const end = `${callOf(name).slice(name.length)}야!`
  return ['안녕! 나는', ...((name + end).length > ONE_LINE ? [name, end] : [name + end])]
}

/** "안녕! 나는 …"에 지금 붙은 이름을 쓴다. again이면 한 번 못 알아들어 다시 묻는다. 말로 바꿀 수 없으면 "바꿀래!"를 뺀다 */
export function withHeroName(def: ScreenDef, name = '', again = false, canRename = true): ScreenDef {
  const at = namingOf(def.id)
  if (def.id === at?.named) return { ...def, layers: def.layers.flatMap((L) => (L.id === LAYER.rename && !canRename ? [] : L.n === NAME && name ? [{ ...L, say: { lines: helloOf(name) } }] : [L])) }
  return def.id === at?.turn && again ? { ...def, layers: def.layers.map((L) => (L.txt === ASK ? { ...L, txt: ASK_AGAIN } : L)) } : def
}

/** 말풍선에 들어가는 가장 긴 이름의 글자 수 */
const LONGEST = 8
/** 알아들은 말에서 이름만 남긴다. 길면 마지막 낱말만 쓰고, 그것도 길면 못 알아들은 것으로 본다 */
export function nameIn(heard: string): string | undefined {
  const words = heard.replace(/[.,!?~"']/g, ' ').trim().split(/\s+/)
  return [words.join(' '), words.at(-1)!].find((name) => name && name.length <= LONGEST)
}

/** 마이크를 켠 뒤로 아이의 목소리가 들렸는지 (story/microphone.ts) */
export const SPOKE = 'spoke'
/** 이름을 물을 수 있는지. 아이를 고르지 않았거나(로그인과 AI 동의 전) 인터넷이 끊겼으면 묻지 않고 바로 이름을 보여 준다 */
export const CAN_NAME = 'canName'

/** 말을 듣는 기준. 이야기의 말하기도 voice, settle, start를 함께 쓴다. 태블릿에서 다듬는다. voice는 말로 세는 소리 크기(0~1), 나머지는 초 */
export const HEARING = {
  voice: 0.35,
  /** 말할 때 화면에서 마이크가 켜진 뒤 이만큼은 말로 세지 않는다 */
  settle: 0.5,
  /** 이만큼 이어져야 말을 시작한 것이다 */
  start: 0.2,
  /** 말한 뒤 이만큼 조용하면 "다 했어요!"를 누르지 않아도 넘어간다 */
  done: 2,
  /** 마이크를 켜고 한마디도 없이 이만큼 지나면 말하지 않은 것이다 */
  quiet: 6,
  /** 이만큼 말하면 "다 했어요!"를 누른 것으로 본다. 녹음은 앞의 소리까지 30초라, 저절로 시작했으면 조금 먼저 넘어간다 */
  long: 28,
}

/** 말하기 화면을 만든(addTalks) 다음에 부른다 */
export function addHeroName(screens: Record<string, ScreenDef>, flow: Flow) {
  flow.vars[CAN_NAME] = { name: '이름을 물을 수 있는지', type: 'BOOLEAN', def: true }
  flow.vars[SPOKE] = { name: '목소리가 들렸는지', type: 'BOOLEAN', def: false }
  screens[FRIEND_PAPER.named] = { ...screens[HERO_PAPER.named], id: FRIEND_PAPER.named }
  addNaming(screens, flow, HERO_PAPER, NO_STORY)
  addNaming(screens, flow, FRIEND_PAPER, JOIN, whileNew)
}

/** once는 이름이 붙은 뒤의 버튼을 한 번만 듣게 한다 */
function addNaming(screens: Record<string, ScreenDef>, flow: Flow, { hello, turn, talking, named }: Naming, ok: Action[], once = (a: Action[]) => a) {
  const scene = screens[hello].layers.filter((L) => /^(상자 바탕|종이 빛줄기|둥근 종이 빛|오리고 남은 종잇조각|살아난 그림)$/.test(L.n))
  for (const [id, code, name] of [[turn, 'SCR-60', '말할 때'], [talking, 'SCR-60B', '말하는 중']]) {
    const over = screens[id].layers.filter((L) => /^(어두운 층|뒤로|음악|큰 마이크|안내 친구 내레이션|다 했어요!)$/.test(L.n))
    screens[id] = { ...screens[id], code, name: `이름 말하기 · ${name}`, bg: screens[hello].bg, layers: [...scene, ...over.map((L) => (L.n === '안내 친구 내레이션' ? { ...L, k: PLAIN_PAPER, txt: ASK } : L))] }
  }
  screens[named] = { ...screens[named], layers: screens[named].layers.map((L) => (L.n.startsWith(MADE) ? { ...L, n: MADE, k: undefined } : L.n === '친구 이름 말풍선' ? { ...L, n: NAME } : L)) }

  const link = (id: string, actions: Record<string, Action[]>) => {
    const hots = Object.entries({ ...actions, 음악: [{ toggle: 'music' }] as Action[] }).map(([n, a]): Hot => {
      const L = screens[id].layers.find((one) => one.n === n)!
      return { id: L.id, n, layer: L.id, box: boxOf(L), on: click(a) }
    })
    flow.screens[id] = { hots }
  }
  // 뒤로는 셋 다 "안녕!"으로 간다. 말할 때 화면으로 가면 마이크가 또 켜져 제자리로 돌아온다
  link(turn, { 뒤로: go(hello), '큰 마이크': go(talking) })
  link(talking, { 뒤로: go(hello), '다 했어요!': go(named) })
  const orElse = (no: Action[]): Action[] => [{ if: [{ c: ['EQUALS', `$${CAN_NAME}`, true], a: go(turn) }, { c: null, a: no }] }]
  const after = (delay: number, a: Action[]) => ({ t: { type: 'AFTER_DELAY', delay }, a })
  flow.screens[talking].hots.push({ id: talking, n: '(화면)', self: true, on: [after(HEARING.quiet, [{ if: [{ c: ['EQUALS', `$${SPOKE}`, false], a: go(named) }] }]), after(HEARING.long, go(named))] })
  link(named, { 뒤로: once(go(hello)), '바꿀래!': once(orElse([{ toast: OFFLINE }])), '좋아!': once(ok) })
  for (const hot of flow.screens[hello].hots) if (hot.n.startsWith('다 그렸어!')) hot.on = click(orElse(go(named)))
}
