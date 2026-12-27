// 내 친구(SCR-66)의 액자 줄과, 다른 친구를 고른 화면. Figma에는 첫 친구를 고른 모습만 있어, 고름 표시를 옮기고 그림 크기를 바꿔 만든다.
import type { Vars } from '../flow/expr'
import type { Action, Flow, Hot, Layer, ScreenDef } from './types'

/** 처음 보이는 친구 수(1~3). 저장 기능이 생기면 저장된 친구 수를 쓴다 */
export const FRIENDS = 3
/** 개발할 때만 주소에 ?friends=<1~3>을 붙여 다른 수를 본다 */
export const demoFriends = (search: string, allowAddress: boolean): number => {
  const count = allowAddress ? Number(new URLSearchParams(search).get('friends')) : 0
  return [1, 2, 3].includes(count) ? count : FRIENDS
}

/** Figma 변수 "친구 수". 홈의 액자가 어느 화면으로 갈지 정한다 */
export const FRIEND_COUNT = 'VariableID:828:21241'
/** "좋아!"로 정한 친구의 액자 자리 (0부터 왼쪽에서 차례로) */
export const FRIEND_PICK = 'friendPick'
const FIRST = 0

const HOME = '685:17038'
const HOME_FRAME = '685:17040'
/** Figma 화면: 친구 1명, 2명, 3명 */
const SCREENS = ['827:21818', '819:21877', '819:21784']
/** 정한 친구가 saved이고 지금 고른 친구가 now인 화면 id. 둘이 다르면 "좋아!"가 있다 */
export const friendScreen = (count: number, saved = FIRST, now = saved) => SCREENS[count - 1] + (saved === FIRST && now === FIRST ? '' : `-${saved}${now}`)

/** 홈의 액자와 바닥에 나오는 친구. 먼저 만든 순서이고 액자도 이 순서로 걸린다. key가 없으면 홈의 원래 그림이고, flat은 입체 홈을 못 쓸 때 바닥에 세우는 그림이다 */
export type HomeFriend = { name: string; key?: string; flat?: Partial<Layer> }
export const HOME_FRIENDS: HomeFriend[] = [
  { name: '콩이' },
  { name: '퐁이', key: 'whale', flat: { k: 'pfa546b0e4d', x: 383, y: 644, w: 134, h: 73 } },
  { name: '토토', key: 'turtle', flat: { k: 'friend-turtle', x: 379, y: 652, w: 142, h: 73 } },
]
export const homeFriend = (vars: Vars) => HOME_FRIENDS[Number(vars[FRIEND_PICK])] ?? HOME_FRIENDS[FIRST]

/** 콩이가 나오는 그림: 대화창과, 그리기 전 도화지 옆에 선 안내 친구. 다른 친구의 그림은 이름 뒤에 -key가 붙는다 */
export const TALKS = ['p3d8fa39b01', 'pa9174131cd', 'pe4e8bf8fda', 'p736f69e0b2', 'xleave-ask', 'rest-ask', 'p9cd6d70569', 'p13ed3813ce', 'pa6a6256dea', 'p94b37d4ed8', 'pb2410ada3e', 'p84ce6ec751', 'p26043ce9a9', 'pe54e73f55b', 'p2af6d70e60', 'p9e3571d484', 'cloud-open', 'ride-hood', 'ride-pig', 'ride-turtle', 'draw-friend', 'p0e5702ec1f', 'draw-leave-ask']
/** 이야기와 안내의 대화창에서 정한 친구가 말하게 한다 */
export const withFriend = (def: ScreenDef, { key }: HomeFriend): ScreenDef =>
  key ? { ...def, layers: def.layers.map((L) => (L.k && TALKS.includes(L.k) ? { ...L, k: `${L.k}-${key}` } : L)) } : def

/** 액자의 왼쪽 x */
const SLOTS = [62, 418, 774]
/** 친구가 한 명이면 액자가 둘뿐이라(친구, "친구 그릴래!") 줄을 화면 가운데에 둔다 */
const PAIR = [240, 596]
/** 말풍선은 뒤로·음악 버튼과 겹치지 않게 액자 가운데에서 조금 안쪽에 둔다 */
const BUBBLE_X = [169, 462, 773]
const slotOf = (L: Layer) => SLOTS.findIndex((x) => L.x + L.w / 2 >= x && L.x + L.w / 2 < x + 358)
/** 친구 그림인지. 나무 액자와 이름표는 아니다 */
export const isFriend = (L: Layer) => /\/친구 그림/.test(`${L.p}/${L.n}`)

const isFrame = (L: Layer) => L.n === '나무 액자'
const isBlank = (L: Layer) => L.n.startsWith('빈 칸')
/** 그 층이 걸린 액자의 친구 */
const owner = (L: Layer) => /\/친구 칸 \/ ([^/ ]+)/.exec(L.p ?? '')?.[1]
const slide = (L: Layer, dx: number): Layer => (dx ? { ...L, x: L.x + dx, b: L.b && [L.b[0] + dx, ...L.b.slice(1)] } : L)

/**
 * 친구 수만큼만 액자를 걸고, 첫 친구(공룡)부터 왼쪽에서 차례로 세운다. "친구 그릴래!"는 맨 오른쪽이다.
 * Figma는 아직 첫 친구가 가운데이고 한 명일 때 빈 액자가 하나 더 있다. Figma가 바뀌면 옮길 거리가 0이 된다.
 */
export function lineUp(def: ScreenDef, hots: Hot[]): { def: ScreenDef; hots: Hot[] } {
  const frames = def.layers.filter(isFrame).sort((a, b) => a.x - b.x)
  const alone = frames.length === 1
  const order = frames.map((L) => owner(L)!).sort((a, b) => Number(b === '공룡') - Number(a === '공룡'))
  const dx = new Map(order.map((name, slot) => [name, (alone ? PAIR : SLOTS)[slot] - frames.find((L) => owner(L) === name)!.x]))
  const blanks = def.layers.filter(isBlank).sort((a, b) => a.x - b.x)
  const gone = alone ? blanks.slice(0, -1) : []
  const by = (L: Layer) => {
    if (L.n === '친구의 말풍선') return (alone ? PAIR[FIRST] + 44 : BUBBLE_X[FIRST]) - L.x
    if (L.n === '손가락 안내') return dx.get('공룡')!
    if (isBlank(L)) return alone ? PAIR[1] - L.x : 0
    return dx.get(owner(L) ?? '') ?? 0
  }
  // 층의 순서도 왼쪽부터: 화면에 들어올 때 이 순서로 나타난다
  const layers = def.layers.filter((L) => !owner(L) && !gone.includes(L))
  layers.splice(def.layers.findIndex(owner), 0, ...order.flatMap((name) => def.layers.filter((L) => owner(L) === name)))
  return {
    def: { ...def, layers: layers.map((L) => slide(L, by(L))) },
    hots: hots.flatMap((hot) => {
      const L = def.layers.find((layer) => layer.id === hot.layer)
      if (!L || !hot.box) return [hot]
      return gone.includes(L) ? [] : [{ ...hot, box: [hot.box[0] + by(L), ...hot.box.slice(1)] }]
    }),
  }
}

/** 고른 친구는 이만큼 커지고 가운데가 이만큼 내려온다 */
const GROW = 1.38
const DROP = 24
/** 공룡은 큰 그림과 작은 그림이 따로 있다 */
const DINO_SMALL = { k: 'pc16a52a068', x: SLOTS[FIRST] + 79, y: 262, w: 200, h: 236 }

const OK: Layer = { n: '좋아!', id: 'friend-ok', k: 'p61a8bc4da8', x: 826, y: 672, w: 328, h: 135, b: [830, 673.1, 320, 124.8] }
const HAND_ON_OK = { x: 1057, y: 738, w: 99, h: 105 }

/** 그림자를 뺀 자리(b)의 가운데를 기준으로 키운다 */
function grow(L: Layer): Layer {
  const [x, y, w, h] = L.b!
  const [cx, cy] = [x + w / 2, y + h / 2]
  return { ...L, x: cx + (L.x - cx) * GROW, y: cy + DROP + (L.y - cy) * GROW, w: L.w * GROW, h: L.h * GROW }
}

/** 첫 친구를 고른 층에서 now 자리의 친구를 고른 층을 만든다 */
function pick(layers: Layer[], now: number, trial: boolean): Layer[] {
  // 이름이 달라지면 이어서 옮기지 않고, 있던 자리에서 사라지고 새 자리에 나타난다
  const mark = (L: Layer): Layer => ({ ...L, n: `${L.n} ${now}`, x: L.x + SLOTS[now] - SLOTS[FIRST] })
  const placed = layers.map((L) => {
    if (L.n === '초록 고름 테두리' || L.n === '고름 표시') return mark(L)
    if (L.n === '친구의 말풍선') return now === FIRST ? mark(L) : { ...mark(L), x: BUBBLE_X[now] }
    if (L.n === '손가락 안내') return trial ? { ...L, ...HAND_ON_OK } : { ...L, x: L.x + SLOTS[now] - SLOTS[FIRST] }
    if (!isFriend(L) || now === FIRST) return L
    return slotOf(L) === now ? grow(L) : slotOf(L) === FIRST ? { ...L, ...DINO_SMALL } : L
  })
  // 어느 자리를 골라도 순서가 같게: 테두리는 모든 액자 아래, 체크는 모든 그림 위
  const height = (L: Layer) => {
    if (L.n.startsWith('초록 고름 테두리')) return 1
    if (isFrame(L) || isBlank(L)) return 2
    if (isFriend(L)) return 3
    if (L.n.startsWith('고름 표시')) return 4
    return /^화면 요소\/(꾸밈|버튼 줄)/.test(L.p ?? '') ? 5 : 0
  }
  const sorted = placed.sort((a, b) => height(a) - height(b))
  return trial ? [...sorted.slice(0, -1), OK, sorted.at(-1)!] : sorted
}

export function addFriendPicks(screens: Record<string, ScreenDef>, flow: Flow) {
  flow.vars[FRIEND_PICK] = { name: '정한 친구', type: 'FLOAT', def: FIRST }
  const go = (id: string, d: number): Action => ({ go: id, tr: { type: 'SMART_ANIMATE', d, e: 'EASE_OUT' } })
  const moved: { c: ['AND', ...['EQUALS', string, number][]]; a: Action[] }[] = []

  SCREENS.forEach((base, i) => {
    const count = i + 1
    const { def, hots } = lineUp(screens[base], flow.screens[base].hots)
    // 왼쪽부터 차례로 있어서 몇 번째인지가 곧 자리다
    const friends = def.layers.filter(isFriend)
    const frames = def.layers.filter(isFrame)
    const names = def.layers.filter((L) => L.n === '이름표').map((L) => L.txt)
    const slots = [...friends.keys()]

    for (const saved of slots) {
      if (saved !== FIRST) moved.push({ c: ['AND', ['EQUALS', `$${FRIEND_COUNT}`, count], ['EQUALS', `$${FRIEND_PICK}`, saved]], a: [go(friendScreen(count, saved), 0.3)] })
      for (const now of slots) {
        const id = friendScreen(count, saved, now)
        const trial = now !== saved
        screens[id] = { ...def, id, code: trial ? (count === 3 ? 'SCR-66J' : 'SCR-66K') : def.code, layers: pick(def.layers, now, trial) }
        const faces = friends.map((L, slot): Hot => {
          // 고른 친구를 누르면 화면은 그대로이고 친구가 움직인다 (layers/screens/friends.ts)
          const a = slot === now ? [] : [go(friendScreen(count, saved, slot), 0.42)]
          return { id: L.id, n: `${slot === now ? '고른 ' : ''}친구 / ${names[slot]}`, box: [frames[slot].x + 8, 207, 342, 416], layer: L.id, on: [{ t: { type: 'ON_CLICK' }, a }] }
        })
        const ok: Hot = { id: OK.id, n: OK.n, box: OK.b, layer: OK.id, on: [{ t: { type: 'ON_CLICK' }, a: [{ set: FRIEND_PICK, v: now }, go(HOME, 0.3)] }] }
        flow.screens[id] = { hots: [...hots, ...faces, ...(trial ? [ok] : [])] }
      }
    }
  })
  // 첫 친구가 아닌 친구를 정했으면 그 친구가 골라진 화면으로 간다. 나머지는 Figma의 연결 그대로다
  const { hots } = flow.screens[HOME]
  const frame = hots.find((hot) => hot.id === HOME_FRAME)!
  frame.on[0].a.unshift({ if: moved })
  // 다음 화면의 그림은 누를 곳의 순서대로 받는다. 더 자주 누르는 이야기 고르기가 먼저 오게 액자를 끝에 둔다
  flow.screens[HOME].hots = [...hots.filter((hot) => hot !== frame), frame]
}
