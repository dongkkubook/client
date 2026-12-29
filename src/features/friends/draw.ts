// 친구 그리기(SCR-22, 23), 오리기(SCR-24), 오려 낸 뒤(SCR-25). 도구와 확인은 이야기 속 그리기(features/drawing)와 같은 것을 쓴다.
import { boxOf, click, go, wide } from '../../screen-player/actions'
import { addAsks, DRAW, FRIEND_DRAW, HERO_DRAW, INPUT, isDecor, redraw, toolHots } from '../drawing'
import { FACE, FRIEND_COUNT, friendScreen, friendsLink, hangNew } from './picks'
import { FRIEND_PAPER, HERO_PAPER, SCREEN } from '../../figma/ids'
import { SWAP } from './swap'
import type { DrawSet } from '../drawing'
import type { Action, Expr, Flow, Hot, Layer, ScreenDef } from '../../screen-player/types'

/** 가위로 오리는 화면과 "안녕!" 하는 화면. 여기까지는 그리던 그림을 버리지 않는다. "더 그릴래!"로 돌아올 수 있다 */
export const CUT = SCREEN.friendCut
export const HELLO = SCREEN.friendHello
/** 그린 것을 오리는 차례: 도화지, 오리기, "안녕!", 오려 낸 그림이 이어서 나오는 화면. 친구 그리기와 이젤의 주인공 그리기(heroDraw.ts)가 같은 차례를 밟는다 */
export type CutPath = { draw: DrawSet; cut: string; hello: string; after: string[] }
const PATHS: CutPath[] = [{ draw: FRIEND_DRAW, cut: CUT, hello: HELLO, after: [FRIEND_PAPER.turn, FRIEND_PAPER.talking, FRIEND_PAPER.named] }, { draw: HERO_DRAW, cut: HERO_PAPER.cut, hello: HERO_PAPER.hello, after: [HERO_PAPER.turn, HERO_PAPER.talking, HERO_PAPER.named] }]
/** 오려 낸 그림이 있어야 열리는 화면이 든 차례 */
export const cutPathOf = (id: string) => PATHS.find(({ cut, hello, after }) => [cut, hello, ...after].includes(id))
export const isCutting = (id: string) => PATHS.some(({ cut }) => id === cut)

/** 오려 낸 친구의 그림 키. 뒤에 "~<번호>"가 붙는다 (art.ts) */
export const FRIEND_ART = 'friend-art'
/** "안녕!" 하는 친구가 서는 자리: 가운데 x, 가운데 y, 너비, 높이 */
export const HELLO_SPOT: [number, number, number, number] = [597, 418, 408, 411]
/** 이름이 붙은 뒤에는 왼쪽으로 가며 이만큼 작아진다: 가운데 x, 가운데 y, 크기 */
const NAMED_SPOT = [411, 395.5, 0.876]
/** 오려 낸 친구. n은 그림마다 다른 번호, box는 SCR-25에서의 자리(왼쪽, 위, 너비, 높이), light는 뒤에 두는 크레파스 종이의 그림 키 */
export type FriendArt = { n: number; box: number[]; light: string }

const isMade = (L: Layer) => L.n.startsWith('살아난 그림')
/** 오리기, "안녕!", 이름 말하기에 오려 낸 친구와, 그 친구에게 어울리는 색종이를 넣는다 */
export const withFriendArt = (def: ScreenDef, art?: FriendArt): ScreenDef => {
  if (!art || !cutPathOf(def.id)) return def
  const [cx, cy, size] = [HERO_PAPER.named, FRIEND_PAPER.named].includes(def.id) ? NAMED_SPOT : [HELLO_SPOT[0], HELLO_SPOT[1], 1]
  const [x, y, w, h] = [cx + (art.box[0] - HELLO_SPOT[0]) * size, cy + (art.box[1] - HELLO_SPOT[1]) * size, art.box[2] * size, art.box[3] * size]
  return { ...def, layers: def.layers.map((L) => (isMade(L) ? { ...L, k: `${FRIEND_ART}~${art.n}`, x, y, w, h, b: undefined } : L.n === '둥근 종이 빛' ? { ...L, k: art.light } : L)) }
}

/** 오리는 동안 차례로 쓰는 그림: 빈 도화지, 다 오린 뒤의 안내 띠, 벌린 가위, 다문 가위, 내려놓은 가위 */
const PIECES: Layer[] = [
  { n: '도화지', id: 'cut:paper', k: 'p56b4ae4120', x: 120, y: 112, w: 954, h: 712 },
  { n: '나왔다 띠', id: 'cut:done', k: 'p0e9d9139fd', x: 479, y: 40, w: 236, h: 98 },
  { n: '벌린 가위', id: 'cut:open', k: 'p5a747e515a', x: 0, y: 0, w: 320, h: 270 },
  { n: '다문 가위', id: 'cut:shut', k: 'pd83bea20da', x: 0, y: 0, w: 290, h: 224 },
  { n: '내려놓은 가위', id: 'cut:rest', k: 'p150121d7c8', x: 1006, y: 500, w: 142, h: 188 },
]

/** 그림(px)에서 아이 그림이 놓이는 자리: 가운데 x, 가운데 y, 너비, 높이. size가 있으면 파일 없이 빈 바탕에 그린다. flat이면 바닥이 아니라 가운데에 맞춘다 */
export type DrawnSpot = { box: [x: number, y: number, w: number, h: number]; size?: [w: number, h: number]; flat?: boolean }
export const DRAWN_SPOTS: Record<string, DrawnSpot> = {
  [FACE]: { size: [480, 480], box: [240, 240, 440, 440], flat: true },
  'friend-stand': { size: [540, 616], box: [270, 300, 490, 560] },
  'pebdf4a0a86-mine': { size: [504, 594], box: [252, 290, 440, 530] },
  'draw-friend-mine': { size: [460, 428], box: [230, 207, 410, 380] },
  // 누가 나올까요의 종이 받침 위. 발은 830px이고, 빨간 모자의 높이와 거북이의 너비를 넘지 않는다
  'pick-friend-mine': { box: [346, 456, 644, 748] },
  // 글자 없는 대화창 판의 오른쪽
  'say-bubble-mine': { box: [1226, 230, 410, 416] },
  'frame-mine': { box: [218, 221, 256, 256], flat: true },
  'home-frame-mine': { box: [74, 72, 112, 112], flat: true },
}

const join = (slot: number): Action[] => [{ set: FRIEND_COUNT, v: slot + 1 }, ...hangNew(slot), ...go(friendScreen(slot + 1, slot))]
/** 이름까지 지은 새 친구는 빈 액자에 들어가고 바로 정한 친구가 된다. 셋이 다 찼으면 바꿀 친구를 고른다 */
export const JOIN: Action[] = [{ if: [...[1, 2].map((count) => ({ c: ['EQUALS', `$${FRIEND_COUNT}`, count] as Expr, a: join(count) })), { c: null, a: go(SWAP) }] }]

/** 이야기 속 그리기를 고친(addDrawing) 다음에 부른다 */
export function addFriendDrawing(screens: Record<string, ScreenDef>, flow: Flow) {
  const { blank, drawn, wiped, confirm, leave } = FRIEND_DRAW
  const hotOf = (id: string, name: RegExp) => flow.screens[id].hots.find((hot) => name.test(hot.n))!
  /** 같은 그림이 화면마다 따로 뽑혔다. 이야기 속 그리기의 파일을 함께 쓴다 */
  const twin = (L: Layer) => screens[DRAW.drawn].layers.find((one) => one.n === L.n && one.x === L.x)?.k ?? L.k
  // 말로 만들기는 아직 없어 "말할래!"를 뺀다
  for (const id of [blank, drawn]) screens[id] = { ...screens[id], layers: [...redraw(screens[id].layers.filter((L) => !L.n.startsWith('말할래!')).map((L) => ({ ...L, k: twin(L) })), true), INPUT] }
  const lines = screens[DRAW.wiped].layers.find((L) => L.id === 'draw:undo-lines')!
  const left = screens[drawn].layers.filter((L) => !isDecor(L) && L.n !== '새 종이' && L.n !== '다 했어요!')
  screens[wiped] = { ...screens[drawn], id: wiped, code: 'SCR-37B', name: '캐릭터 그리기 · 새 종이를 누른 직후', layers: [...left, lines] }

  /** 뒤로는 내 친구로 간다. 그린 것이 있으면("안녕!"에서도) 먼저 묻는다 */
  const back = (id: string): Hot => ({ ...hotOf(id, /^뒤로/), on: click(friendsLink(flow)) })
  const fresh = screens[drawn].layers.find((L) => L.n === '새 종이')!
  const inked: Hot[] = [hotOf(drawn, /^다 했어요!/), { id: fresh.id, n: fresh.n, layer: fresh.id, box: wide(boxOf(fresh)), on: click(go(confirm)) }]
  for (const id of [blank, wiped, drawn]) flow.screens[id] = { hots: [back(id === wiped ? drawn : id), ...(id === drawn ? inked : []), ...toolHots(screens[id])] }
  addAsks(screens, flow, FRIEND_DRAW)

  // 누를 것이 없고, 다 오리면 스스로 넘어간다 (cut.ts)
  const made = { ...screens[HELLO].layers.find(isMade)!, n: '살아난 그림', k: undefined }
  screens[CUT] = { ...screens[CUT], code: 'SCR-24', layers: [...screens[CUT].layers.filter((L) => /^(상자 바탕|안내 띠|배경)$/.test(L.n)), ...PIECES, made] }
  flow.screens[CUT] = { hots: [{ id: CUT, n: '(화면)', self: true, on: [{ t: { type: 'AFTER_DELAY', delay: 0 }, a: go(HELLO) }] }] }

  // 내 친구의 말풍선(talk.ts)처럼 말이 바뀌지 않게 이름을 달리한다
  screens[HELLO] = { ...screens[HELLO], layers: screens[HELLO].layers.map((L) => (isMade(L) ? made : L.n === '종이 빛줄기' ? { ...L, k: undefined } : L.n === '친구의 말풍선' ? { ...L, n: '안녕!' } : L)) }
  const music = screens[HELLO].layers.find((L) => L.n === '음악')!
  const done = hotOf(HELLO, /^다 그렸어!/)
  // 이야기의 말하기처럼 이어 두면 addTalks가 이 화면의 말하기를 만든다. 그다음은 이름 말하기(heroName.ts)다
  done.on = click(go(SCREEN.turn))
  flow.screens[HELLO] = { hots: [{ ...back(HELLO), on: click(go(leave)) }, { id: music.id, n: music.n, layer: music.id, box: boxOf(music), on: click([{ toggle: 'music' }]) }, hotOf(HELLO, /^더 그릴래!/), done] }
}
