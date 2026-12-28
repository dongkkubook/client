// 친구 바꾸기: 친구가 셋일 때 넷째를 그리면 누구랑 바꿀지 고른다(SCR-66E, F). 뒤로를 누르면 그대로 둘지 묻는다(SCR-66G). 액자와 이름표는 내 친구(SCR-66)의 것을 줄여 쓴다.
import { click, go } from '../../../screen-player/actions'
import { isFriend } from '../../../screen-player/kind'
import type { Vars } from '../../../screen-player/expr'
import { FACE, FRIEND_AT, FRIEND_PICK, firstFriends, friendOf, friendScreen, friendsLink, friendVars, HAND_ON_OK, homeFriend, isBubble, isDrawn, isFrame, NEW_FRIEND, OK, owner, slotOf, SLOTS, whileNew, withFaces } from './friendPicks'
import { SCREEN } from '../../../figma/ids'
import type { Flow, Hot, Layer, ScreenDef } from '../../../screen-player/types'

export const SWAP = SCREEN.friendSwap
export const KEEP = SCREEN.friendKeep
/** 그 자리의 친구와 바꾸려고 고른 화면 */
export const swapWith = (slot: number) => `${SCREEN.friendSwapOne}-${slot}`
const EACH = [0, 1, 2]
/** 액자 왼쪽 위와 크기: 고르기 전의 판 위, "그대로 둘래!" 카드 안 */
const ROW = { at: [[200, 178], [474, 178], [749, 178]], size: 0.684 }
const CARD = { at: [[184, 28], [100, 190], [268, 190]], size: 0.4286 }
/** "바꿀래!" 카드 안의 액자 */
const BIG = { x: 109.5, y: 33.5, size: 0.849 }

/** 위쪽 말풍선. 글자는 그림이 아니라 텍스트다 (screen-player/say.ts) */
const say = (vars: Vars, first: string, strong: string, wide = true): Layer => {
  const board = wide ? { n: '넓은 말풍선', k: 'swap-say-wide', x: 243, w: 724 } : { n: '말풍선', k: 'swap-say', x: 345, w: 490 }
  return { ...board, id: 'swap-say', p: '화면 요소/위쪽 막대/말풍선 칸/말풍선', y: 33, h: 117, say: { name: homeFriend(vars).name, lines: [first, strong], at: 641.5 - board.x } }
}
/** 친구가 누구든 그대로인 것: 바탕, 판, 버튼, 카드 */
const isBoard = (L: Layer) => /^(상자 바탕|크림 오림 테두리|색종이 앞면|골판지 골|종이\/그림\/자리 바꾸기|뒤로|음악|손가락 안내|그대로 둘래!|바꿀래!)$/.test(L.n)
const shrink = (L: Layer, [x, y]: number[], size: number): Layer => ({ ...L, x: x + (L.x - SLOTS[slotOf(L)]) * size, y: y + (L.y - 207) * size, w: L.w * size, h: L.h * size, b: undefined })
/** 새 친구의 그림. 아직 그리지 않았으면 비운다 */
const newcomer = (vars: Vars, x: number, y: number, size: number): Layer[] => {
  const id = String(vars[NEW_FRIEND] ?? '')
  return id ? [{ n: `친구 그림 / ${id}`, id: 'swap-new', k: id.replace('mine', FACE), x: x - size / 2, y: y - size / 2, w: size, h: size }] : []
}

/** 지금 아이의 친구와 새 친구로 화면을 채운다. 바꾸기 화면이 아니면 액자의 친구만 바꾼다 */
export function withFriends(screens: Record<string, ScreenDef>, def: ScreenDef, vars: Vars): ScreenDef {
  const slot = EACH.find((one) => def.id === swapWith(one))
  if (slot !== undefined) {
    const id = String(vars[FRIEND_AT[slot]])
    const layers = withFaces(screens[friendScreen(3, slot)], { ...vars, [FRIEND_AT[slot]]: vars[NEW_FRIEND] || id }).layers.filter((L) => !isBubble(L) && !/^(친구 그릴래!|손가락 안내)/.test(L.n))
    const hand = screens[friendScreen(3)].layers.find((L) => L.n === '손가락 안내')!
    return { ...def, layers: [...layers, say(vars, isDrawn(id) ? '이 친구랑' : `${friendOf(id).name}랑`, '바꿀까요?', false), OK, { ...hand, ...HAND_ON_OK }] }
  }
  if (def.id !== SWAP && def.id !== KEEP) return withFaces(def, vars)
  const boards = def.layers.filter(isBoard)
  // 고르지 않은 친구의 작은 그림을 쓴다
  const hung = EACH.map((one) => withFaces(screens[friendScreen(3, one ? 0 : 1)], vars).layers.filter((L) => owner(L) && slotOf(L) === one))
  if (def.id === SWAP) {
    const layers = boards.flatMap((L) => (L.n === '손가락 안내' ? [...hung.flatMap((frame, one) => frame.map((part) => shrink(part, ROW.at[one], ROW.size))), ...newcomer(vars, 672, 656, 200), L] : [L]))
    return { ...def, layers: [...layers, say(vars, '새 친구가 왔어요!', '누구랑 바꿀까요?')] }
  }
  const small = hung.flatMap((frame, one) => frame.filter((L) => isFrame(L) || isFriend(L)).map((L) => shrink(L, CARD.at[one], CARD.size)))
  const big = [shrink(hung[0].find(isFrame)!, [BIG.x, BIG.y], BIG.size), { ...screens[SWAP].layers.find((L) => L.n.endsWith('자리 바꾸기'))!, x: 59, y: 230 }, ...newcomer(vars, 261, 187, 240)]
  return { ...def, layers: [...boards.map((L) => (L.n === '그대로 둘래!' ? { ...L, k: 'swap-keep', parts: small } : L.n === '바꿀래!' ? { ...L, k: 'swap-change', parts: big } : L)), say(vars, '친구를 바꿀까요,', '그대로 둘까요?')] }
}

export function addFriendSwap(screens: Record<string, ScreenDef>, flow: Flow) {
  const vars = friendVars(firstFriends(3))
  const three = friendScreen(3)
  const hotOf = (id: string, name: string) => flow.screens[id].hots.find((hot) => hot.n.startsWith(name))!
  const back = (to: string): Hot => ({ ...hotOf(three, '뒤로'), on: click(go(to)) })
  const music = hotOf(three, '음악')
  const faces = EACH.map((slot) => ({ ...flow.screens[friendScreen(3, slot ? 0 : 1)].hots.find((hot) => hot.id === screens[three].layers.filter(isFriend).find((L) => slotOf(L) === slot)!.id)!, on: click(whileNew(go(swapWith(slot)))) }))

  // 뒤로, 음악, 손가락은 내 친구의 것을 쓴다
  const shared = (L: Layer) => (/^(뒤로|음악|손가락 안내)$/.test(L.n) ? { ...screens[three].layers.find((one) => one.n === L.n)!, x: L.x, y: L.y } : L)
  for (const id of [SWAP, KEEP]) screens[id] = { ...screens[id], layers: screens[id].layers.filter(isBoard).map(shared) }
  for (const slot of EACH) screens[swapWith(slot)] = { ...screens[three], id: swapWith(slot), code: 'SCR-66F', name: '바꿀 친구 고르기 · 고른 뒤' }
  for (const id of [SWAP, KEEP, ...EACH.map(swapWith)]) screens[id] = withFriends(screens, screens[id], vars)

  flow.screens[SWAP] = { hots: [back(KEEP), music, ...faces.map((hot, slot) => ({ ...hot, box: [ROW.at[slot][0], 178, 245, 308] }))] }
  // 그대로 두면 새 그림은 버린다
  flow.screens[KEEP] = { hots: [music, { ...hotOf(KEEP, '그대로 둘래!'), on: click([{ set: NEW_FRIEND, v: '' }, ...friendsLink(flow)]) }, { ...hotOf(KEEP, '바꿀래!'), on: click(whileNew(go(SWAP))) }] }
  for (const slot of EACH) {
    const ok: Hot = { id: OK.id, n: OK.n, box: OK.b, layer: OK.id, on: click(whileNew([{ set: FRIEND_AT[slot], v: `$${NEW_FRIEND}` }, { set: FRIEND_PICK, v: `$${NEW_FRIEND}` }, { set: NEW_FRIEND, v: '' }, ...go(friendScreen(3, slot))])) }
    flow.screens[swapWith(slot)] = { hots: [{ ...back(SWAP), on: click(whileNew(go(SWAP))) }, music, ...faces.filter((_, one) => one !== slot), ok] }
  }
}
