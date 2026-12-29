// 친구 바꾸기: 친구가 셋일 때 넷째를 그리면 누구랑 바꿀지 고른다(SCR-66E, F). 벽의 액자를 누르면 그 액자가 내려오고 새 친구의 액자가 걸린다. "좋아!"를 누르면 내려온 액자가 치워지고, 벽의 액자 셋이 그대로 커지며 내 친구로 이어진다. 액자의 움직임은 swapFrames.ts에 있다.
import { click, go } from '../../screen-player/actions'
import type { Vars } from '../../screen-player/expr'
import { isFriend } from '../../screen-player/kind'
import type { Action, Flow, Hot, Layer, ScreenDef } from '../../screen-player/types'
import { SCREEN } from '../../figma/ids'
import { bandOf, callOf, FACE, FRIEND_AT, firstFriends, friendScreen, friendsLink, friendOf, friendVars, HAND_ON_OK, hangNew, HERO_BAND, HOME_FRIENDS, isDrawn, isFrame, NAME_AT, NEW_FRIEND, NEW_NAME, OK, owner, slotOf, SLOTS, whileNew, withFaces } from './picks'

export const SWAP = SCREEN.friendSwap
export const KEEP = SCREEN.friendKeep
/** 그 자리의 친구와 바꾸려고 고른 화면 */
export const swapWith = (slot: number) => `${SCREEN.friendSwapOne}-${slot}`
const EACH = [0, 1, 2]

/** 내 친구의 액자(358×349)를 이만큼 줄여 건다. 벽에 걸린 자리와 아래에 내려놓은 자리 */
export const SIZE = 0.74
export const WALL = [257, 597, 937].map((x) => ({ x: x - 179 * SIZE, y: 148 }))
const FLOOR = { x: WALL[1].x, y: 492 }
/** 액자의 층 이름. 친구의 고유 번호로 이어서, 자리가 바뀌면 같은 액자가 움직인다 */
export const FRAME = '액자 / '
export const isDown = (L: Layer) => L.y === FLOOR.y

/** 처음부터 있는 친구의 그림과 이름표. 자리는 줄이지 않은 액자의 왼쪽 위부터 잰다 */
const FACES: Record<string, { k: string; at: number[]; tag: string }> = {
  kong: { k: 'pc16a52a068', at: [79, 54, 200, 236], tag: 'p9715a77f00' },
  pung: { k: 'pfa546b0e4d', at: [59, 124, 240, 131], tag: 'p521f59476c' },
  toto: { k: 'friend-turtle', at: [51, 156, 256, 131], tag: 'p99f84f2c29' },
}
const DRAWN = [39, 41, 280, 280]
const part = (n: string, k: string, [x, y, w, h]: number[], size = SIZE): Layer => ({ n, id: n, k, x: x * size, y: y * size, w: w * size, h: h * size })
const faceOf = (id: string) => FACES[id] ?? { k: id.replace('mine', FACE), at: DRAWN }

/** 이름표까지 한 덩어리로 움직이는 액자. 이름이 없는 그린 친구는 이름표가 없다 */
function hang(friend: string, id: string, at: { x: number; y: number }, name = ''): Layer {
  const { k, at: face } = faceOf(friend)
  const tag = FACES[friend] ? [part('이름표', FACES[friend].tag, [114, 347, 130, 77])] : name ? [{ ...part('이름표', 'say-tag', [114, 347, 130, 77]), say: name }] : []
  const ropes = tag.length ? [part('이름표 끈', 'p3522f84ec6', [136, 324, 4, 36]), part('이름표 끈', 'p3522f84ec6', [218, 324, 4, 36])] : []
  return { n: FRAME + friend, id, ...at, w: 358 * SIZE, h: 349 * SIZE, parts: [...ropes, ...tag, part('나무 액자', 'p0234c650a8', [0, 0, 358, 349]), part('얼굴', k, face)] }
}

const callNew = (vars: Vars) => callOf(String(vars[NEW_NAME] || '새 친구'))

/** 다른 화면과 같은 위쪽 안내 띠. 긴 글은 양 끝이 늘어나지 않게 긴 종이를 쓴다 */
const band = (first: string, strong: string): Layer => {
  const at = bandOf(first, strong)
  return { n: '안내 띠', id: 'swap-band', p: '화면 요소/위쪽 막대/안내 칸/안내 띠', k: at.w > 400 ? 'say-strip-wide' : HERO_BAND, y: 40, h: 98, ...at }
}

/** "그대로 둘래!" 버튼. 지금 친구 셋의 얼굴이 있다 */
const STAY: Layer = { n: '그대로 둘래! 버튼', id: 'swap-stay', k: 'swap-stay', x: 40, y: 672, w: 346, h: 135, b: [44, 673.1, 338, 124.8], say: '그대로 둘래!' }
const stay = (ids: string[]): Layer => ({
  ...STAY,
  parts: ids.map((id, slot) => {
    const { k, at: [, , w, h] } = faceOf(id)
    const size = 46 / Math.max(w, h)
    const [x, y] = [[60, 60], [103, 40], [103, 80]][slot]
    return { n: '작은 얼굴', id: `swap-face-${slot}`, k, x: x - (w * size) / 2, y: y - (h * size) / 2, w: w * size, h: h * size }
  }),
})
/** 액자가 내려온 자리. 액자보다 조금 작게 뒤에 늘 있어서, 비어 있을 때만 보인다 */
const GAPS = WALL.map(({ x, y }, slot): Layer => ({ ...part(`빈자리 ${slot}`, 'swap-gap', [0, 0, 318, 309]), x: x + 20 * SIZE, y: y + 20 * SIZE }))
/** 새 액자가 걸린 뒤에 나온다(ms) */
const HUNG = 760
/** 내 친구의 고름 표시와 이름이 같으면 이어서 옮겨지므로 다르게 부른다 */
const marks = (slot: number): [Layer, Layer] => {
  const { x, y } = WALL[slot]
  return [
    { ...part(`초록 고름 테두리 / ${slot}`, 'pe11de8872a', [0, 0, 365, 354]), x, y, after: HUNG },
    { ...part(`고름 표시 / ${slot}`, 'p0011d273cb', [0, 0, 85, 86]), x: x + 291 * SIZE, y: y - 18 * SIZE, after: HUNG },
  ]
}

const isBoard = (L: Layer) => /^(상자 바탕|뒤로|음악|손가락 안내|그대로 둘래!|바꿀래!)$/.test(L.n)
/** "그대로 둘래!" 카드 안의 액자와 "바꿀래!" 카드 안의 액자 */
const CARD = { at: [[184, 28], [100, 190], [268, 190]], size: 0.4286 }
const BIG = { x: 109.5, y: 33.5, size: 0.849 }
const shrink = (L: Layer, [x, y]: number[], size: number): Layer => ({ ...L, x: x + (L.x - SLOTS[slotOf(L)]) * size, y: y + (L.y - 207) * size, w: L.w * size, h: L.h * size, b: undefined })

/** 뒤로를 눌렀을 때 묻는 화면(SCR-66G). 두 카드에 지금 친구 셋과 새 친구가 걸린다 */
function keepLayers(screens: Record<string, ScreenDef>, boards: Layer[], vars: Vars): Layer[] {
  // 고르지 않은 친구의 작은 그림을 쓴다
  const hung = EACH.map((one) => withFaces(screens[friendScreen(3, one ? 0 : 1)], vars).layers.filter((L) => owner(L) && slotOf(L) === one))
  const small = hung.flatMap((frame, one) => frame.filter((L) => isFrame(L) || isFriend(L)).map((L) => shrink(L, CARD.at[one], CARD.size)))
  const id = String(vars[NEW_FRIEND] ?? '')
  const face: Layer[] = id ? [{ n: `친구 그림 / ${id}`, id: 'swap-new', k: id.replace('mine', FACE), x: 141, y: 67, w: 240, h: 240 }] : []
  const big = [shrink(hung[0].find(isFrame)!, [BIG.x, BIG.y], BIG.size), { n: '종이/그림/자리 바꾸기', id: 'swap-arrows', k: 'p3da83db5e9', x: 59, y: 230, w: 116, h: 116 }, ...face]
  return [...boards.map((L) => (L.n === '그대로 둘래!' ? { ...L, k: 'swap-keep', parts: small } : L.n === '바꿀래!' ? { ...L, k: 'swap-change', parts: big } : L)), band('친구를 바꿀까요,', '그대로 둘까요?')]
}

/** 지금 아이의 친구와 새 친구로 화면을 채운다. 바꾸기 화면이 아니면 액자의 친구만 바꾼다 */
export function withFriends(screens: Record<string, ScreenDef>, def: ScreenDef, vars: Vars): ScreenDef {
  const slot = EACH.find((one) => def.id === swapWith(one))
  if (slot === undefined && def.id !== SWAP && def.id !== KEEP) return withFaces(def, vars)
  const boards = def.layers.filter(isBoard)
  if (def.id === KEEP) return { ...def, layers: keepLayers(screens, boards, vars) }

  const [ground, ...tops] = boards.filter((L) => L.n !== '손가락 안내')
  const hand = boards.filter((L) => L.n === '손가락 안내')
  const ids = EACH.map((one) => String(vars[FRIEND_AT[one]]))
  const nameAt = (one: number) => String(vars[NAME_AT[one]] ?? '')
  const wall = ids.map((id, one) => hang(id, `swap-frame-${one}`, WALL[one], nameAt(one)))
  const id = String(vars[NEW_FRIEND] ?? '')
  const name = String(vars[NEW_NAME] ?? '')
  // 아직 그리지 않았으면 비운다
  const fresh = (at: { x: number; y: number }) => (isDrawn(id) ? [hang(id, 'swap-new', at, name)] : [])
  const base = [ground, ...tops, ...GAPS]
  if (slot === undefined) return { ...def, layers: [...base, ...wall, ...fresh(FLOOR), stay(ids), band(`${callNew(vars)}가 왔어요!`, '누구랑 바꿀까요?'), ...hand] }

  const rest = wall.filter((_, one) => one !== slot)
  const [edge, check] = marks(slot)
  const down = hang(ids[slot], `swap-frame-${slot}`, FLOOR, nameAt(slot))
  return { ...def, layers: [...base, edge, ...rest, ...fresh(WALL[slot]), down, check, stay(ids), band(`${isDrawn(ids[slot]) && !nameAt(slot) ? '이 친구' : callOf(friendOf(ids[slot], nameAt(slot)).name)}랑`, '바꿀까요?'), OK, ...hand.map((L) => ({ ...L, ...HAND_ON_OK }))] }
}

export function addFriendSwap(screens: Record<string, ScreenDef>, flow: Flow) {
  const vars = friendVars(firstFriends(3))
  const three = friendScreen(3)
  const hotOf = (id: string, name: string) => flow.screens[id].hots.find((hot) => hot.n.startsWith(name))!
  const back = (a: Action[]): Hot => ({ ...hotOf(three, '뒤로'), on: click(a) })
  const music = hotOf(three, '음악')

  // 뒤로, 음악, 손가락은 내 친구의 것을 쓴다
  const shared = (L: Layer) => (/^(뒤로|음악|손가락 안내)$/.test(L.n) ? { ...screens[three].layers.find((one) => one.n === L.n)!, x: L.x, y: L.y } : L)
  for (const id of [SWAP, KEEP]) screens[id] = { ...screens[id], layers: screens[id].layers.filter(isBoard).map(shared) }
  // 가운데 액자를 가리킨다
  screens[SWAP].layers = screens[SWAP].layers.map((L) => (L.n === '손가락 안내' ? { ...L, x: 636, y: 326 } : L))
  for (const slot of EACH) screens[swapWith(slot)] = { ...screens[SWAP], id: swapWith(slot), code: 'SCR-66F', name: '바꿀 친구 고르기 · 고른 뒤' }
  const all = [SWAP, KEEP, ...EACH.map(swapWith)]
  const boards = Object.fromEntries(all.map((id) => [id, screens[id]]))
  for (const id of all) screens[id] = withFriends(screens, boards[id], vars)

  const box = ({ x, y }: { x: number; y: number }) => [x, y, 358 * SIZE, 424 * SIZE]
  /** 벽에 걸린 액자를 누르면 그 친구와 바꾼다 */
  const faces = EACH.map((slot): Hot => ({ id: `swap-frame-${slot}`, n: `친구 / ${HOME_FRIENDS[slot].name}`, box: box(WALL[slot]), layer: `swap-frame-${slot}`, on: click(whileNew(go(swapWith(slot)))) }))
  /** 새 친구를 누르면 화면은 그대로이고 눌린 느낌만 있다 */
  const fresh = (at: { x: number; y: number }): Hot => ({ id: 'swap-new', n: '새 친구', box: box(at), layer: 'swap-new', on: click([]) })
  const keep = (to: string): Hot => ({ id: STAY.id, n: '그대로 둘래!', box: STAY.b, layer: STAY.id, on: click(whileNew(go(to))) })

  // 그대로 두면 새 그림이 사라지므로 한 번 더 묻는다
  flow.screens[SWAP] = { hots: [back(go(KEEP)), music, ...faces, fresh(FLOOR), keep(KEEP)] }
  // 그대로 두면 새 그림은 버린다
  flow.screens[KEEP] = { hots: [music, { ...hotOf(KEEP, '그대로 둘래!'), on: click([{ set: NEW_FRIEND, v: '' }, ...friendsLink(flow)]) }, { ...hotOf(KEEP, '바꿀래!'), on: click(whileNew(go(SWAP))) }] }
  for (const slot of EACH) {
    const undo = whileNew(go(SWAP))
    const ok: Hot = { id: OK.id, n: OK.n, box: OK.b, layer: OK.id, on: click(whileNew([...hangNew(slot), ...go(friendScreen(3, slot))])) }
    // 내려온 액자와 "그대로 둘래!"를 누르면 도로 걸린다
    const down: Hot = { ...faces[slot], n: `내려온 ${faces[slot].n}`, box: box(FLOOR), on: click(undo) }
    flow.screens[swapWith(slot)] = { hots: [back(undo), music, ...faces.filter((_, one) => one !== slot), fresh(WALL[slot]), down, keep(SWAP), ok] }
  }
}
