// 어디로 갈까요: 장소의 문을 하나씩 옆으로 넘겨 보는 화면. Figma에는 아직 없다.
// 화면은 자리마다 한 장씩 일곱 장이고 양쪽으로 빙 이어진다. 앞의 여섯 자리에 어느 장소가 올지는 들어올 때마다 다르고(withPlaces), 마지막 자리는 늘 빈 종이다.
import { boxOf, click, go } from '../../screen-player/actions'
import { HERO_SCREENS, PLACE_ARRIVE, PLACE_ASK, PLACE_SCREENS, SCREEN, TALE_SCREEN } from '../../figma/ids'
import type { Action, Flow, Hot, Layer, ScreenDef } from '../../screen-player/types'
import { floorOf } from './floor'

type Rect = [x: number, y: number, w: number, h: number]
/** gate는 가운데에 섰을 때의 문, back은 그 뒤의 풍경, front는 앞쪽의 작은 소품이 놓이는 자리 */
export type Place = { key: string; name: string; gate: Rect; back?: Rect; front: [k: string, ...Rect] }
const GRASS: Place['front'] = ['place-front-grass', 160, 501, 1015, 87]
/** 넘기는 차례 */
export const PLACES: Place[] = [
  { key: 'forest', name: '숲', gate: [370, 198, 464, 291], back: [294, 171, 606, 286], front: GRASS },
  { key: 'flower', name: '꽃밭', gate: [370, 199, 467, 290], back: [287, 285, 620, 172], front: GRASS },
  { key: 'village', name: '마을', gate: [371, 199, 471, 290], back: [306, 180, 582, 277], front: GRASS },
  { key: 'beach', name: '바닷가', gate: [370, 199, 477, 290], back: [294, 159, 606, 298], front: ['place-front-beach', 142, 489, 1020, 97] },
  { key: 'snow', name: '눈 나라', gate: [370, 199, 464, 290], back: [302, 193, 590, 264], front: ['place-front-snow', 118, 496, 1069, 90] },
  { key: 'space', name: '우주', gate: [371, 199, 463, 290], back: [306, 211, 582, 246], front: ['place-front-space', 131, 497, 1047, 89] },
]
/** 가운데 문과 그 뒤의 풍경을 누르는 자리. 어느 장소가 올지는 들어올 때마다 달라 여섯 곳이 함께 쓴다 */
export const DOOR_ID = 'place-door'
const DOOR: Rect = [294, 171, 606, 318]
/** 찾는 곳이 없을 때 말하거나 그리는 곳 */
const BLANK: Place = { key: 'blank', name: '내 마음대로!', gate: [434, 210, 326, 280], front: GRASS }

// shortcut: 처음 장소만 랜덤이고 도는 차례는 늘 같다, 차례도 섞기로 정하면 여기서 섞는다
export const startAt = (n: number) => [...PLACES.slice(n), ...PLACES.slice(0, n)]

/** 화면 → 자리. 빈 종이에서 "가자!"를 누른 뒤는 빈 종이와 같은 자리다 */
export const slotOf = (id: string | null) => (id === PLACE_ASK ? PLACE_SCREENS.length - 1 : PLACE_SCREENS.indexOf(id ?? ''))
export const isPlace = (id: string | null) => slotOf(id) >= 0
export const placeAt = (order: Place[], slot: number) => [...order, BLANK].at(slot % PLACE_SCREENS.length)!
const ASK = '여기 갈까요?'
const ASK_BLANK = '내 마음대로 갈까요?'
/** 주인공이 소리 내어 하는 말 */
export const askAt = (id: string, order: Place[]) => (slotOf(id) < PLACES.length ? `${placeAt(order, slotOf(id)).name}! ${ASK}` : ASK_BLANK)

const CENTER = 597
/** 옆 장소는 문이 이만큼 떨어져 양옆에 조금만 보인다 */
const STEP = 557
/** 한 칸 옆으로 밀린 자리. 옆에서는 k배로 작아지고, 발이 foot에서 side로 올라간다 */
const beside = ([x, y, w, h]: Rect, d: number, k: number, foot: number, side: number) =>
  d ? { x: CENTER + STEP * d + (x - CENTER) * k, y: side + (y - foot) * k, w: w * k, h: h * k } : { x, y, w, h }

/** 넘길 때 스스로 자리를 옮기는 층 (part.ts) */
export const SLIDES = '배경/무대'
const FULL = { x: 0, y: 0, w: 1194, h: 834 }
export const SKY = 'place-sky'
export const skyOf = (key: string) => (key === 'space' ? `${SKY}-night` : SKY)
const thing = (n: string, k: string, at: Pick<Layer, 'x' | 'y' | 'w' | 'h'>): Layer => ({ n, id: n, p: SLIDES, k, ...at })

/** 먼 배경. away는 나오지 않는 장소에서 물러나는 거리다. 언덕은 바닥 뒤로 내려가고, 실에 매단 것은 위로 올라간다 */
const FAR: [n: string, k: string, at: Rect, away: number][] = [
  ['언덕', 'place-hill', [0, 152, 1194, 328], 418],
  ['나무숲', 'place-hill-forest', [0, 254, 1194, 226], 216],
  ['무지개 언덕', 'place-hill-flower', [0, 196, 1194, 284], 274],
  ['풍차 언덕', 'place-hill-village', [0, 214, 1194, 266], 256],
  ['바다', 'place-hill-beach', [0, 312, 1194, 168], 158],
  ['눈 산', 'place-hill-snow', [0, 238, 1194, 242], 270],
  ['밤 언덕', 'place-hill-night', [0, 310, 1194, 170], 197],
  ['구름 1', 'place-cloud-1', [199, 0, 127, 149], -258],
  ['구름 2', 'place-cloud-2', [872, 0, 119, 128], -258],
  ['나뭇잎', 'place-leaf', [199, 0, 127, 149], -258],
  ['나비', 'place-butterfly', [199, 0, 127, 149], -258],
  ['열기구', 'place-balloon', [199, 0, 127, 149], -258],
  ['해', 'place-sun', [199, 0, 127, 149], -258],
  ['눈송이 1', 'place-flake-1', [199, 0, 127, 149], -258],
  ['눈송이 2', 'place-flake-2', [872, 0, 119, 128], -258],
  ['지구', 'place-earth', [254, 0, 92, 166], -320],
  ['별', 'place-star', [879, 0, 93, 208], -320],
]
/** 장소마다 나오는 먼 배경. 빈 종이는 DAY다 */
const DAY = ['언덕', '구름 1', '구름 2']
const SCENES: Record<string, string[]> = {
  forest: ['나무숲', '나뭇잎', '구름 2'],
  flower: ['무지개 언덕', '나비', '구름 2'],
  village: ['풍차 언덕', '열기구', '구름 2'],
  beach: ['바다', '해', '구름 2'],
  snow: ['눈 산', '눈송이 1', '눈송이 2'],
  space: ['밤 언덕', '지구', '별'],
}

/** 그 자리에서 보이는 무대. 넘기면 바로 보일 것까지 양옆으로 두 곳씩 세워 둔다. key는 하늘과 바닥을 따를 장소다 */
function stageAt(slot: number, order: Place[], { key } = placeAt(order, slot)): Layer[] {
  const near = [-2, -1, 0, 1, 2].map((d) => ({ d, ...placeAt(order, slot + d + PLACE_SCREENS.length) }))
  const scene = SCENES[key] ?? DAY
  return [
    { n: '하늘', id: SKY, p: '배경', k: skyOf(key), ...FULL, h: 480 },
    ...FAR.map(([n, k, [x, y, w, h], away]) => thing(n, k, { x, y: scene.includes(n) ? y : y + away, w, h })),
    { n: '바닥', id: 'place-floor', p: '배경', k: floorOf(key), x: 0, y: 454, w: 1194, h: 380 },
    ...near.flatMap(({ d, key, back }) => (back ? [thing(`풍경 / ${key}`, `place-back-${key}`, beside(back, d, 0.787, 456.8, 455.6))] : [])),
    ...near.map(({ d, key, gate }) => thing(`문 / ${key}`, `place-gate-${key}`, beside(gate, d, 0.68, 485, 470))),
    // 작은 소품은 화면 한 장만큼 밀린다
    ...near.filter(({ d }) => Math.abs(d) < 2).map(({ d, key, front: [k, x, y, w, h] }) => thing(`소품 / ${key}`, k, { x: x + 1194 * d, y, w, h })),
    { n: '그늘', id: 'place-dusk', p: '배경', under: 'linear-gradient(90deg, rgb(38 26 24 / .45), transparent 20%, transparent 80%, rgb(38 26 24 / .45))', ...FULL },
  ]
}

/** 주인공은 문 앞 길 위에 서고, 빈 종이에서는 종이를 가리지 않게 왼쪽으로 비켜선다 */
const HERO = 'place-hero'
export const isHero = ({ id }: { id: string }) => id === HERO
export const BUBBLE = 'place-bubble'
const SHADE = 'place-shade'
/** 주인공이 비켜설 때 한 몸으로 움직이는 층 */
export const TOGETHER = [SHADE, HERO, BUBBLE]
export const SIGN = 'place-sign'
/** 발끝이 (x, y)인 주인공의 발밑 그늘 */
export const shadeAt = (id: string, x: number, y: number): Layer => ({ n: '주인공 그늘', id, p: '배경', under: 'radial-gradient(closest-side, rgb(62 44 28 / .45), transparent)', x: x - 62, y: y - 16, w: 144, h: 22 })
const cast = (x: number, ask = ASK, scale = 1): Layer[] => [
  shadeAt(SHADE, x, 590),
  { n: '주인공 / 함께 갈 친구', id: HERO, p: '장면', k: 'pebdf4a0a86', x: x - 83, y: 405, w: 166, h: 196 },
  { n: '여기 갈까요?', id: BUBBLE, p: '장면', k: 'say-friend-mid', x: x - 124.2, y: 288, w: 248.4, h: 124.2, txt: ask, say: { lines: [ask], scale } },
]
const PREV: Layer = { n: '앞 장소', id: 'place-prev', p: '화면 요소', k: 'place-prev', x: 21, y: 362, w: 120, h: 124 }
const NEXT: Layer = { n: '다음 장소', id: 'place-next', p: '화면 요소', k: 'place-next', x: 1053, y: 362, w: 120, h: 124 }
/** 옆으로 민 쪽 → 대신 눌리는 화살표 */
export const ARROWS = { '-1': PREV.n, 1: NEXT.n }
export const PICK: Layer = { n: '골라줘!', id: 'place-pick', p: '화면 요소/아래 버튼 줄', k: 'place-pick', x: 222.5, y: 638.9, w: 368, h: 152, b: [227, 640, 358, 140] }
const GO: Layer = { n: '가자!', id: 'place-go', p: '화면 요소/아래 버튼 줄', k: 'pc3235a6dc0', x: 604.5, y: 638.9, w: 368.5, h: 151.2, b: [609, 640, 358, 140] }

/** 앞의 여섯 자리에 order의 장소를 차례로 세운다. still은 "골라줘!"로 도는 동안 하늘과 바닥이 머무는 장소이고, 주인공도 가운데에 그대로 선다 */
export function withPlaces(def: ScreenDef, order: Place[], still?: Place): ScreenDef {
  const slot = slotOf(def.id)
  if (slot < 0) return def
  const { name } = placeAt(order, slot)
  const sign: Layer = { n: '장소 이름', id: SIGN, p: '화면 요소/위쪽 막대/가운데 칸', k: SIGN, x: 352, y: 20, w: 490, h: 176, txt: name, say: name }
  return { ...def, layers: [...stageAt(slot, order, still), ...(slot === PLACES.length && !still ? cast(345, ASK_BLANK, 0.84) : cast(CENTER)), sign, ...def.layers.slice(1)] }
}

/** notYet은 아직 없는 일을 알리는 것 */
export function addPlaces(screens: Record<string, ScreenDef>, flow: Flow, notYet: Action[]) {
  const from = (id: string, name: string) => screens[id].layers.find((L) => L.n.startsWith(name))!
  const { question } = TALE_SCREEN.hood
  const [home, music, frame, dim] = ['홈', '음악', '종이 틀', '어두운 층'].map((name) => from(question, name))
  const back = from(Object.values(HERO_SCREENS)[0], '뒤로')
  /** 질문 화면의 큰 버튼을 b의 왼쪽이 x에 오게 놓는다 */
  const moved = (L: Layer, x: number): Layer => ({ ...L, x: L.x + x - L.b![0], b: [x, ...L.b!.slice(1)] })
  const [talk, draw] = [moved(from(question, '말할래!'), 240), moved(from(question, '그릴래!'), 614)]
  const line: Layer = { ...from(question, '안내 친구 내레이션'), txt: '어디로 / 갈까요?' }
  const hot = (L: Layer, a: Action[]): Hot => ({ id: L.id, n: L.n, layer: L.id, box: boxOf(L), on: click(a) })
  const sky = stageAt(0, PLACES)[0]
  const add = (id: string, name: string, layers: Layer[], hots: Hot[]) => {
    // 아직 화면 번호가 없다. 하늘은 같은 장면으로 이어 그리게 하는 표시이고, 나머지 무대는 withPlaces가 세운다
    screens[id] = { id, code: '', name: `어디로 갈까요 · ${name}`, bg: screens[question].bg, layers: [sky, ...layers] }
    flow.screens[id] = { hots: [...hots, hot(music, [{ toggle: 'music' }])] }
  }
  const slide = (slot: number): Action[] => [{ go: PLACE_SCREENS.at(slot % PLACE_SCREENS.length)!, tr: { type: 'SMART_ANIMATE', d: 0.6, e: 'EASE_OUT' } }]
  PLACE_SCREENS.forEach((id, slot) => {
    const last = slot === PLACES.length
    const hero = cast(last ? 345 : CENTER).find(isHero)!
    const leave = go(last ? PLACE_ASK : PLACE_ARRIVE)
    // 가운데 문을 눌러도 "가자!"다. 앞에 선 주인공이 먼저 눌리게 주인공보다 앞에 적는다
    const door: Hot = { id: DOOR_ID, n: '가운데 문', box: last ? BLANK.gate : DOOR, on: click(leave) }
    // 양옆에 조금 보이는 문을 눌러도 그쪽으로 넘어간다. 빈 종이에서는 비켜선 주인공의 말풍선까지 닿지 않게 좁힌다
    const wide = last ? 200 : 264
    const beyond = (n: string, x: number, to: number): Hot => ({ id: n, n, box: [x, 240, wide, 233], on: click(slide(to)) })
    const sides = [beyond('왼쪽 문', 14, slot - 1), beyond('오른쪽 문', 1180 - wide, slot + 1)]
    // 주인공을 누르면 화면은 그대로이고 주인공이 춤춘다. "골라줘!"는 part.ts가 넘긴다.
    add(id, last ? '빈 종이' : `${slot + 1}번째 장소`, [frame, home, music, PREV, NEXT, PICK, GO], [hot(home, go(SCREEN.home)), ...sides, door, hot(hero, []), hot(PREV, slide(slot - 1)), hot(NEXT, slide(slot + 1)), hot(PICK, []), hot(GO, leave)])
  })
  add(PLACE_ASK, '말할지 그릴지', [frame, dim, back, music, talk, draw, line], [hot(back, go(PLACE_SCREENS.at(-1)!)), hot(talk, notYet), hot(draw, notYet)])
  // 무대와 주인공의 자리는 withArrival이 장소에 맞춘다
  screens[PLACE_ARRIVE] = { id: PLACE_ARRIVE, code: '', name: '장소에 도착', bg: screens[question].bg, layers: [{ n: '무대 배경', id: 'arrive-stage', p: '배경', k: 'stage-forest~forest', ...FULL }, shadeAt('arrive-shade', 395, 579), { n: '주인공 / 도착한 친구', id: 'arrive-hero', p: '장면', k: 'pebdf4a0a86', x: 314.8, y: 390, w: 160.4, h: 189 }, frame, home, music, line] }
  flow.screens[PLACE_ARRIVE] = { hots: [hot(home, go(SCREEN.home)), hot(music, [{ toggle: 'music' }])] }
}
