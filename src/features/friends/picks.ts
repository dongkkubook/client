// 내 친구(SCR-66)의 액자 줄과, 다른 친구를 고른 화면. Figma에는 첫 친구를 고른 모습만 있어, 고름 표시를 옮기고 그림 크기를 바꿔 만든다.
import type { Vars } from '../../screen-player/expr'
import { FRIEND_SCREENS, LAYER, SCREEN, VARIABLE } from '../../figma/ids'
import { isFriend } from '../../screen-player/kind'
import type { Action, Expr, Flow, Hot, Layer, ScreenDef } from '../../screen-player/types'

/** 처음 보이는 친구 수(1~3) */
export const FRIENDS = 2
/** 개발할 때만 주소에 ?friends=<1~3>을 붙여 다른 수를 본다 */
export const demoFriends = (search: string, allowAddress: boolean): number => {
  const count = allowAddress ? Number(new URLSearchParams(search).get('friends')) : 0
  return [1, 2, 3].includes(count) ? count : FRIENDS
}

/** Figma 변수 "친구 수". 홈의 액자가 어느 화면으로 갈지 정한다 */
export const FRIEND_COUNT = VARIABLE.friendCount
/** "좋아!"로 정한 친구의 고유 번호(HomeFriend의 id). 정한 적이 없으면 비어 있다 */
export const FRIEND_PICK = 'friendPick'
/** 액자에 왼쪽부터 걸린 친구의 고유 번호. 빈 자리는 빈 글자다 */
export const FRIEND_AT = ['friend0', 'friend1', 'friend2']
/** 액자에 걸린 그린 친구의 이름. 처음부터 있는 친구의 자리는 빈 글자다 */
export const NAME_AT = ['friendName0', 'friendName1', 'friendName2']
/** 방금 그려 오려 낸 친구의 고유 번호 */
export const NEW_FRIEND = 'newFriend'
/** 방금 그린 친구의 이름. 아이가 말로 붙이거나 그림에 가장 많은 색으로 짓는다("초록이"). 짓기 전에는 빈 글자다 */
export const NEW_NAME = 'newFriendName'
/** 방금 그린 친구의 그림에 가장 많은 색으로 부르는 이름과, 지금 이름이 그 이름인지. 색으로 지은 이름은 더 그리면 함께 바뀐다 */
export const NEW_COLOR = 'newFriendColor'
export const BY_COLOR = 'newFriendByColor'
/** 새 친구를 slot 자리에 걸고 정한 친구로 삼는다. 친구가 바뀔 때 이름까지 기억하므로(app/store.ts) 이름을 먼저 적는다 */
export const hangNew = (slot: number): Action[] => [{ set: NAME_AT[slot], v: `$${NEW_NAME}` }, { set: FRIEND_AT[slot], v: `$${NEW_FRIEND}` }, { set: FRIEND_PICK, v: `$${NEW_FRIEND}` }, { set: NEW_FRIEND, v: '' }]
/** 새 친구가 아직 액자에 걸리지 않았을 때만 한다. 그림이 늦게 오는 사이에 또 누른 것에 두 번 걸리거나 있던 친구가 지워지지 않게 한다 */
export const whileNew = (a: Action[]): Action[] => [{ if: [{ c: ['EQUALS', `$${NEW_FRIEND}`, ''], a: [] }, { c: null, a }] }]
const FIRST = 0

export const friendVars = (ids: readonly string[], names: readonly string[] = []): Vars => ({ [FRIEND_COUNT]: ids.length, ...Object.fromEntries(FRIEND_AT.flatMap((at, slot) => [[at, ids[slot] ?? ''], [NAME_AT[slot], names[slot] ?? '']])) })
export const friendIds = (vars: Vars): string[] => FRIEND_AT.map((at) => String(vars[at])).filter(Boolean)

const HOME = SCREEN.home
/** 친구가 count명이고 정한 친구의 자리가 saved이고 지금 고른 친구의 자리가 now인 화면 id. 둘이 다르면 "좋아!"가 있다 */
export const friendScreen = (count: number, saved = FIRST, now = saved) => FRIEND_SCREENS[count - 1] + (saved === FIRST && now === FIRST ? '' : `-${saved}${now}`)

/** 홈의 액자와 바닥에 나오는 친구. 먼저 만든 순서이고 액자도 이 순서로 걸린다. key가 없으면 홈의 원래 그림이고, flat은 입체 홈을 못 쓸 때 바닥에 세우는 그림이다 */
export type HomeFriend = { id: string; name: string; key?: string; flat?: Partial<Layer> }
export const HOME_FRIENDS: HomeFriend[] = [
  { id: 'kong', name: '콩이' },
  { id: 'pung', name: '퐁이', key: 'whale', flat: { k: 'pfa546b0e4d', x: 383, y: 644, w: 134, h: 73 } },
  { id: 'toto', name: '토토', key: 'turtle', flat: { k: 'friend-turtle', x: 379, y: 652, w: 142, h: 73 } },
]
/** 처음부터 있는 친구 count명의 고유 번호 */
export const firstFriends = (count: number) => HOME_FRIENDS.slice(0, count).map(({ id }) => id)

/** 아이가 그린 친구의 고유 번호는 "mine~<그림 번호>"다. 그림 이름 뒤에 붙으면 친구를 뺀 그림(-mine)에 아이 그림을 얹는다 (art.ts) */
export const drawnId = (n: number | string) => `mine~${n}`
export const isDrawn = (id: string) => id.startsWith('mine~')
/** 이름을 모르는 그린 친구 */
const MINE = '내 친구'
/** 고유 번호의 친구 */
export const friendOf = (id: string, name = ''): HomeFriend =>
  HOME_FRIENDS.find((friend) => friend.id === id) ?? { id, name: name || MINE, key: id, flat: { k: id.replace('mine', 'friend-stand'), x: 385, y: 576, w: 130, h: 148 } }
/** 액자에 왼쪽부터 걸린 친구 */
export const friendsOf = (vars: Vars) => friendIds(vars).map((id, slot) => friendOf(id, String(vars[NAME_AT[slot]] ?? '')))
/** 받침이 있는 이름은 "이"를 붙여 부른다("초록이"). 뒤에 "가"나 "랑"이 온다 */
export const callOf = (name: string) => name + ((name.charCodeAt(name.length - 1) - 0xac00) % 28 ? '이' : '')
/** 정한 친구. 정한 적이 없거나 정한 친구가 액자에서 빠졌으면 맨 왼쪽 친구가 맡는다 */
export const homeFriend = (vars: Vars): HomeFriend => {
  const friends = friendsOf(vars)
  return friends.find(({ id }) => id === vars[FRIEND_PICK]) ?? friends[FIRST]
}

/** 누가 나올까요의 종이 받침에 선 친구와, 글이 없는 안내 띠 (heroPick.ts) */
export const HERO_DOLL = 'pick-friend'
export const HERO_BAND = 'say-strip'
/** 안내 띠의 폭은 양옆 여백에 글자 폭을 더한 것이고, 가운데는 늘 같다. 둘째 조각이 노란 테이프다 */
export const bandOf = (first: string, strong: string) => {
  const w = Math.round(111 + [...(first + strong)].reduce((sum, one) => sum + (/[가-힣]/.test(one) ? 26 : one === '?' ? 13 : 7), 0))
  return { x: 601 - w / 2, w, say: { lines: [first, strong], at: w / 2 } }
}
/** 콩이가 서 있는 안내 그림. 다른 친구의 그림은 이름 뒤에 -key가 붙는다 */
export const GUIDES = ['draw-friend', 'pebdf4a0a86', HERO_DOLL]
/** 친구가 그려진 대화창 종이. 이것도 이름 뒤에 -key가 붙는다 */
export const TALK_PAPER = 'say-bubble'
/** 친구가 서 있지 않은 대화창 종이. 방금 그린 주인공이 뒤에 있을 때 쓴다 */
export const PLAIN_PAPER = 'say-bubble-mine'
/** 콩이가 걱정하는 대화창 종이. 걱정하는 그림이 없는 다른 친구는 늘 쓰던 종이다 */
export const WORRY_PAPER = 'say-bubble-worry'
/** Figma에서는 말이 글자까지 그려진 그림이다. 종이만 그림으로 쓰고, 말은 층의 txt를 텍스트로 얹는다 (screen-player/say.ts) */
export const onPaper = (L: Layer): Layer => (L.n.endsWith('내레이션') ? { ...L, k: TALK_PAPER } : L.k === 'pa6e43181ab' ? { ...L, k: 'say-friend' } : L)
/** 이야기와 안내의 대화창에서 정한 친구가 이름표를 달고 말하게 한다. Figma의 txt는 조각을 " / "로 잇고 끝에 콩이의 이름이 붙기도 한다 */
export const withFriend = (def: ScreenDef, guide: HomeFriend, hero = guide): ScreenDef => {
  const speak = (L: Layer): Layer => {
    const { key, name } = L.n === '안내 친구 내레이션' ? guide : hero
    const own = (k: string) => (key ? `${k}-${key}` : k)
    // 친구 바꾸기의 띠에는 이미 말이 있다
    if (L.k === HERO_BAND && !L.say) {
      const band = bandOf(`${callOf(name)}랑`, '갈까요?')
      return { ...L, ...band, b: undefined, txt: band.say.lines.join(' / ') }
    }
    // 숲에서 그린 것이 제 이름을 물을 때는 이미 이름표와 말이 있다
    if (!L.say && (L.k === TALK_PAPER || L.k === PLAIN_PAPER || L.k === WORRY_PAPER)) return { ...L, k: L.k === PLAIN_PAPER || !key ? L.k : own(TALK_PAPER), say: { name, lines: L.txt!.split(' / ').filter((line) => line !== HOME_FRIENDS[FIRST].name) } }
    return L.k && GUIDES.includes(L.k) ? { ...L, k: own(L.k) } : L
  }
  return { ...def, layers: def.layers.map(speak) }
}

/** 액자에 거는 그린 친구의 그림. 뒤에 "~<그림 번호>"가 붙는다 */
export const FACE = 'friend-face'
/** 액자의 왼쪽 x */
export const SLOTS = [62, 418, 774]
/** 친구가 한 명이면 액자가 둘뿐이라(친구, "친구 그릴래!") 줄을 화면 가운데에 둔다 */
const PAIR = [240, 596]
/** 말풍선은 뒤로·음악 버튼과 겹치지 않게 화면 가운데 쪽에 둔다. 말꼬리 끝은 액자와 체크에 닿지 않는다 */
const BUBBLE_X = [212, 462, 724]
const BUBBLE_Y = 72
/** 이름표를 이만큼 내려 단다. 고른 친구는 커져서 액자 아래까지 내려온다 */
export const TAG_DROP = 18
/** 바꾸기 화면의 작은 액자(0.74배)보다 이름표의 글자가 이만큼 크다 */
const TAG_SCALE = 1.35
export const slotOf = (L: Layer) => SLOTS.findIndex((x) => L.x + L.w / 2 >= x && L.x + L.w / 2 < x + 358)

export const isFrame = (L: Layer) => L.n === '나무 액자'
export const isBubble = (L: { n: string }) => L.n.startsWith('친구의 말풍선')
const isBlank = (L: Layer) => L.n.startsWith('빈 칸')
/** 그 층이 걸린 액자의 친구 */
export const owner = (L: Layer) => /\/친구 칸 \/ ([^/ ]+)/.exec(L.p ?? '')?.[1]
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
const DINO_SMALL = { k: 'pc16a52a068', y: 262, w: 200, h: 236 }
const DINO_X = 79

export const OK: Layer = { n: '좋아!', id: 'friend-ok', k: 'p61a8bc4da8', x: 826, y: 672, w: 328, h: 135, b: [830, 673.1, 320, 124.8] }
export const HAND_ON_OK = { x: 1057, y: 738, w: 99, h: 105 }

/** 그림자를 뺀 자리(b)의 가운데를 기준으로 키운다 */
function grow(L: Layer): Layer {
  const [x, y, w, h] = L.b!
  const [cx, cy] = [x + w / 2, y + h / 2]
  return { ...L, x: cx + (L.x - cx) * GROW, y: cy + DROP + (L.y - cy) * GROW, w: L.w * GROW, h: L.h * GROW }
}

/** 첫 친구를 고른 층에서 now 자리의 친구를 고른 층을 만든다 */
function pick(layers: Layer[], now: number, trial: boolean): Layer[] {
  const alone = layers.filter(isFriend).length === 1
  /** 이름표를 내리고 말풍선을 올린다. 말꼬리가 고른 친구를 가리키게 왼쪽, 가운데, 오른쪽에 달린 종이를 자리마다 쓴다 */
  const settle = (L: Layer): Layer => {
    if (L.n === '이름표') return { ...L, y: L.y + TAG_DROP }
    if (L.n === '이름표 끈') return { ...L, h: L.h + TAG_DROP }
    if (!isBubble(L)) return L
    return { ...L, y: BUBBLE_Y, k: ['say-friend-left', 'say-friend-mid', 'say-friend'][now] }
  }
  // 이름이 달라지면 이어서 옮기지 않고, 있던 자리에서 사라지고 새 자리에 나타난다
  const mark = (L: Layer): Layer => ({ ...L, n: `${L.n} ${now}`, x: L.x + SLOTS[now] - SLOTS[FIRST] })
  const placed = layers.map((L) => {
    if (L.n === '초록 고름 테두리' || L.n === '고름 표시') return mark(L)
    if (L.n === '친구의 말풍선') return now === FIRST ? mark(L) : { ...mark(L), x: BUBBLE_X[now] }
    if (L.n === '손가락 안내') return trial ? { ...L, ...HAND_ON_OK } : { ...L, x: L.x + SLOTS[now] - SLOTS[FIRST] }
    if (!isFriend(L) || alone) return L
    const chosen = slotOf(L) === now
    if (owner(L) === '공룡') return chosen ? L : { ...L, ...DINO_SMALL, x: SLOTS[slotOf(L)] + DINO_X }
    return chosen ? grow(L) : L
  })
  // 어느 자리를 골라도 순서가 같게: 테두리는 모든 액자 아래, 체크는 모든 그림 위
  const height = (L: Layer) => {
    if (L.n.startsWith('초록 고름 테두리')) return 1
    if (isFrame(L) || isBlank(L)) return 2
    if (isFriend(L)) return 3
    if (L.n.startsWith('고름 표시')) return 4
    return /^화면 요소\/(꾸밈|버튼 줄)/.test(L.p ?? '') ? 5 : 0
  }
  const sorted = placed.map(settle).sort((a, b) => height(a) - height(b))
  return trial ? [...sorted.slice(0, -1), OK, sorted.at(-1)!] : sorted
}

/** 홈의 액자를 누를 때처럼, 지금 친구들과 정한 친구에 맞는 내 친구 화면으로 간다 */
export const friendsLink = (flow: Flow): Action[] => flow.screens[HOME].hots.find((hot) => hot.id === LAYER.homeFrame)!.on[0].a

/** 액자에 아이가 그린 친구를 걸고 이름표에 이름을 쓴다. 이름을 모르면 이름표를 뗀다 */
export function withFaces(def: ScreenDef, vars: Vars): ScreenDef {
  const ids = friendIds(vars)
  const check = def.layers.find((L) => L.n.startsWith('고름 표시'))
  if (!check || !ids.some(isDrawn)) return def
  return {
    ...def,
    layers: def.layers.flatMap((L) => {
      const slot = slotOf(L)
      const id = ids[slot] ?? ''
      if (!owner(L) || !isDrawn(id)) return [L]
      if (L.n.startsWith('이름표')) {
        const name = String(vars[NAME_AT[slot]] ?? '')
        return !name ? [] : L.n === '이름표' ? [{ ...L, k: 'say-tag', txt: name, say: { lines: [name], scale: TAG_SCALE } }] : [L]
      }
      if (!isFriend(L)) return [L]
      const size = slotOf(check) === slot ? 310 : 224
      return [{ ...L, n: `친구 그림 / ${id}`, k: id.replace('mine', FACE), x: SLOTS[slot] + 179 - size / 2, y: 388 - size / 2, w: size, h: size, b: undefined }]
    }),
  }
}
const PLACE = ['왼쪽', '가운데', '오른쪽']
/** 누를 곳의 이름. 그린 친구가 걸린 자리는 그 자리에 처음 있던 친구 대신 그린 친구의 이름을 읽는다. 이름이 같은 친구가 있을 수 있어 자리도 읽는다 */
export const labelOf = (name: string, vars: Vars) => {
  if (name === '새 친구' && vars[NEW_NAME]) return `${name} / ${vars[NEW_NAME]}`
  const slot = HOME_FRIENDS.findIndex((friend) => name.endsWith(`친구 / ${friend.name}`))
  return slot >= 0 && isDrawn(String(vars[FRIEND_AT[slot]])) ? name.replace(HOME_FRIENDS[slot].name, `${PLACE[slot]} ${friendsOf(vars)[slot].name}`) : name
}

export function addFriendPicks(screens: Record<string, ScreenDef>, flow: Flow) {
  const strings = { [FRIEND_PICK]: '정한 친구', [NEW_FRIEND]: '방금 그린 친구', [NEW_NAME]: '방금 그린 친구의 이름', [NEW_COLOR]: '방금 그린 친구의 색 이름', ...Object.fromEntries(NAME_AT.map((at, slot) => [at, `액자 ${slot + 1}의 이름`])), ...Object.fromEntries(FRIEND_AT.map((at, slot) => [at, `액자 ${slot + 1}의 친구`])) }
  for (const [id, name] of Object.entries(strings)) flow.vars[id] = { name, type: 'STRING', def: firstFriends(FRIENDS)[FRIEND_AT.indexOf(id)] ?? '' }
  flow.vars[BY_COLOR] = { name: '방금 그린 친구의 이름을 색으로 지었는지', type: 'BOOLEAN', def: false }
  const go = (id: string, d: number): Action => ({ go: id, tr: { type: 'SMART_ANIMATE', d, e: 'EASE_OUT' } })
  const moved: { c: Expr; a: Action[] }[] = []

  for (const [at, base] of FRIEND_SCREENS.entries()) {
    const count = at + 1
    const { def, hots } = lineUp(screens[base], flow.screens[base].hots)
    // 왼쪽부터 차례로 세우면 몇 번째인지가 곧 자리다
    const friends = def.layers.filter(isFriend).sort((a, b) => a.x - b.x)
    const frames = def.layers.filter(isFrame)
    const names = def.layers.filter((L) => L.n === '이름표').sort((a, b) => a.x - b.x).map((L) => L.txt)
    const slots = [...friends.keys()]

    for (const saved of slots) {
      if (saved !== FIRST) moved.push({ c: ['AND', ['EQUALS', `$${FRIEND_COUNT}`, count], ['EQUALS', `$${FRIEND_AT[saved]}`, `$${FRIEND_PICK}`]], a: [go(friendScreen(count, saved), 0.3)] })
      for (const now of slots) {
        const id = friendScreen(count, saved, now)
        const trial = now !== saved
        screens[id] = { ...def, id, code: trial ? (count === 3 ? 'SCR-66J' : 'SCR-66K') : def.code, layers: pick(def.layers, now, trial) }
        const faces = friends.map((L, slot): Hot => {
          // 고른 친구를 누르면 화면은 그대로이고 친구가 움직인다 (gestures.ts)
          const a = slot === now ? [] : [go(friendScreen(count, saved, slot), 0.42)]
          return { id: L.id, n: `${slot === now ? '고른 ' : ''}친구 / ${names[slot]}`, box: [frames[slot].x + 8, 207, 342, 416 + TAG_DROP], layer: L.id, on: [{ t: { type: 'ON_CLICK' }, a }] }
        })
        const ok: Hot = { id: OK.id, n: OK.n, box: OK.b, layer: OK.id, on: [{ t: { type: 'ON_CLICK' }, a: [{ set: FRIEND_PICK, v: `$${FRIEND_AT[now]}` }, go(HOME, 0.3)] }] }
        flow.screens[id] = { hots: [...hots, ...faces, ...(trial ? [ok] : [])] }
      }
    }
  }
  // 첫 친구가 아닌 친구를 정했으면 그 친구가 골라진 화면으로 간다. 나머지는 Figma의 연결 그대로다
  const { hots } = flow.screens[HOME]
  const frame = hots.find((hot) => hot.id === LAYER.homeFrame)!
  frame.on[0].a.unshift({ if: moved })
  // 다음 화면의 그림은 누를 곳의 순서대로 받는다. 더 자주 누르는 이야기 고르기가 먼저 오게 액자를 끝에 둔다
  flow.screens[HOME].hots = [...hots.filter((hot) => hot !== frame), frame]
}
