// 이야기 속 그리기(SCR-36, 04, 68, 37). Figma에는 고른 도구와 색이 하나씩만 있고 도화지를 누르면 다음 화면으로 넘어간다. 정말로 그릴 수 있게 층과 연결을 바꾼다.
import { go, leaveAskOf, linkTo } from './leaveAsk'
import { askOf } from './live'
import { TALE } from './storyBook'
import { talkingOf, turnOf } from './talk'
import type { Action, Expr, Flow, Hot, Layer, Reaction, ScreenDef } from './types'

/** 도화지의 자리 */
export const PAPER = { x: 131, y: 118, w: 932, h: 684 }
const DRAWN = '685:17053'
/** 그리기 전, 그린 뒤, 새 종이 확인, 뒤로 확인(Figma에 없음), 새 종이를 누른 직후 */
export const DRAW = { blank: '685:19448', drawn: DRAWN, confirm: '1078:18712', leave: leaveAskOf(DRAWN), wiped: '685:19597' }
export const DRAW_IDS = Object.values(DRAW)
const CAN_DRAW = [DRAW.blank, DRAW.drawn, DRAW.wiped]
/** 선을 긋는 화면인지. 확인 화면에서는 그림이 어두운 층 아래에 보이기만 한다 */
export const canDraw = (id: string) => CAN_DRAW.includes(id)

/** 누르는 조각의 id는 draw:<종류>:<값>이다 */
const part = (kind: string, value: string, n: string, x: number, y: number, w = 64, h = 64): Layer => ({ id: `draw:${kind}:${value}`, n, x, y, w, h })
const TOOLS = [['crayon', '크레파스'], ['brush', '붓'], ['marker', '형광펜'], ['eraser', '지우개']].map(([id, name], i) => part('tool', id, `도구 / ${name}`, 47, 132 + 80 * i))
const SIZES = [['thin', '가는 선'], ['medium', '보통 선'], ['thick', '굵은 선']].map(([id, name], i) => part('size', id, `굵기 / ${name}`, 47, 452 + 80 * i))
const COLORS = [['#E85A4F', '빨강'], ['#F39237', '주황'], ['#F9CE56', '노랑'], ['#4DA151', '초록'], ['#4A9FD8', '파랑'], ['#7B6AD1', '보라'], ['#F28FB0', '분홍'], ['#F7C6A0', '살구'], ['#8A5A3C', '갈색'], ['#3A3532', '검정']]
  .map(([hex, name], i) => part('color', hex, `색 / ${name}`, 1077, 120 + 68 * i, 80.75, 68))
export const PARTS = [...TOOLS, ...SIZES, ...COLORS]
/** Figma 화면에 골라져 있는 색 */
export const START_COLOR = COLORS[4].id.split(':')[2]

/** 그린 것이 놓이는 층 */
export const ART: Layer = { n: '내 그림', id: 'draw:art', ...PAPER }
/** 맨 위에서 손길을 받는 투명한 층. 안내 친구나 쪽지 위에서도 선을 긋는다 */
export const INPUT: Layer = { n: '그리는 자리', id: 'draw:input', ...PAPER }
const NOTE: Layer = { n: '이야기 장면 쪽지', id: 'draw:note', k: 'draw-note-hood', x: 149, y: 640, w: 180, h: 153 }
const FRIEND: Partial<Layer> = { k: 'draw-friend', x: 333, y: 577, w: 230, h: 214, b: undefined }

/** 고른 동화의 질문. 맨 앞은 빨간 모자이고, 동화를 고르지 않고 주소로 바로 열었을 때도 쓴다 */
const QUESTIONS = ['685:20009', '1054:17440', '1054:18026']
/** 강가와 마을의 질문 화면 */
const ASKS = [...QUESTIONS, ...QUESTIONS.map(askOf)]
/** 말하기에 다녀오는 동안에는 그리던 그림을 버리지 않는다 */
export const TALK_IDS = ASKS.flatMap((id) => [turnOf(id), talkingOf(id)])
/** "말할래!"를 누른 그리기 화면(1부터). 질문에서 바로 갔으면 0이다. 말하기의 뒤로가 이것을 보고 돌아갈 곳을 정한다 */
const CAME_FROM = 'drawTalk'
/** 도화지의 쪽지에 고른 동화의 장면을 보여 준다 */
export const withNote = (def: ScreenDef, hero: string): ScreenDef =>
  DRAW_IDS.includes(def.id) ? { ...def, layers: def.layers.map((L) => (L.id === NOTE.id ? { ...L, k: `draw-note-${hero}` } : L)) } : def

/** Figma에서 여러 층인 것을 한 번에 바꾼다: 도구와 색은 고를 수 있는 조각으로, 쪽지는 도화지 바로 위로, 움직임 선은 한 장으로 */
const GROUPS: [RegExp, Layer[]][] = [
  [/도구 단추 줄/, TOOLS],
  [/굵기 줄/, SIZES],
  [/색 10개/, COLORS],
  [/이야기 장면 쪽지/, []],
  [/되돌리기 움직임 선/, [{ n: '되돌리기 움직임 선', id: 'draw:undo-lines', k: 'draw-undo-lines', x: 519, y: 19, w: 97, h: 35 }]],
]
function redraw(layers: Layer[]): Layer[] {
  const done = new Set<RegExp>()
  return layers.flatMap((L) => {
    const group = GROUPS.find(([path]) => path.test(L.p ?? ''))
    if (group) {
      const first = !done.has(group[0])
      done.add(group[0])
      return first ? group[1] : []
    }
    if (L.n === '아이 그림') return []
    if (L.n === '안내 친구') return [{ ...L, ...FRIEND }]
    return L.p?.endsWith('/도화지') ? [L, NOTE, ART] : [L]
  })
}

const click = (a: Reaction['a']): Reaction[] => [{ t: { type: 'ON_CLICK' }, a }]
const boxOf = (L: Layer) => L.b ?? [L.x, L.y, L.w, L.h]
/** 64 단추는 둘레 6까지 손길을 받는다 */
const wide = ([x, y, w, h]: number[]) => [x - 6, y - 6, w + 12, h + 12]
/** 색은 도화지 끝에서 화면 끝까지 받는다 */
const partHot = ({ id, n, x, y, w, h }: Layer): Hot => ({ id, n, layer: id, on: click([]), box: id.startsWith('draw:color') ? [1069, y, 125, h] : wide([x, y, w, h]) })

const KEEP = '1103:22250'
const WIPE = '1102:22362'
const OUT = 'draw-leave'
/** 확인의 두 버튼을 함께 누르면 그림을 지키는 쪽을 듣는다 */
export const keepsFirst = (layer?: string, other?: string) => layer === KEEP && (other === WIPE || other === OUT)

export function addDrawing(screens: Record<string, ScreenDef>, flow: Flow) {
  const named = (id: string, name: RegExp) => screens[id].layers.find((L) => name.test(L.n))
  const hotOf = (id: string, name: RegExp) => flow.screens[id].hots.find((hot) => name.test(hot.n))!
  const say = hotOf(DRAWN, /^말할래!/)
  /** 말하기는 고른 동화의 장면에서 한다 */
  const toTalk: Action = { if: QUESTIONS.map((id, i) => ({ c: i ? ['EQUALS', `$${TALE}`, i + 1] as Expr : null, a: go(turnOf(id)) })).reverse() }
  CAN_DRAW.forEach((id, i) => {
    screens[id] = { ...screens[id], layers: [...redraw(screens[id].layers), INPUT] }
    // 도화지를 누르면 넘어가던 연결은 뺀다. 되돌리기는 그림이 받고, 화면은 그림을 따라간다 (layers/screens/drawBoard.ts)
    const hots = flow.screens[id].hots.filter((hot) => !/^(배경|그리기 안내|되돌리기|말할래!.*)$/.test(hot.n)).map((hot) => (hot.n === '새 종이' ? { ...hot, box: wide(hot.box!) } : hot))
    const [undo, music, talk] = [/^되돌리기$/, /^음악$/, /^말할래!/].map((name) => named(id, name))
    if (undo) hots.push({ id: 'draw:undo', n: undo.n, layer: undo.id, box: wide(boxOf(undo)), on: click([]) })
    hots.push({ id: music!.id, n: music!.n, layer: music!.id, box: wide(boxOf(music!)), on: click([{ toggle: 'music' }]) })
    hots.push({ ...say, id: talk!.id, layer: talk!.id, on: click([{ set: CAME_FROM, v: i + 1 }, toTalk]) })
    flow.screens[id] = { hots: [...hots, ...PARTS.map(partHot)] }
  })

  // 확인 화면의 아래쪽은 그린 화면 그대로다. 테이프까지 제자리에 남는다
  const { layers } = screens[DRAW.confirm]
  const under = screens[DRAWN].layers.filter((L) => L !== INPUT && !/^반짝$|누르기 안내$/.test(L.n))
  const asked = [...under, ...layers.slice(layers.findIndex((L) => L.n === '어두운 층'))]
  screens[DRAW.confirm] = { ...screens[DRAW.confirm], layers: asked }

  // 그린 것이 있을 때 뒤로를 누르면 먼저 묻는다
  const leave = { id: OUT, n: '나갈래!' }
  const back = hotOf(DRAWN, /^뒤로/)
  screens[DRAW.leave] = {
    ...screens[DRAW.confirm], id: DRAW.leave, code: 'SCR-68C', name: '이야기 속 그리기 · 뒤로 확인',
    layers: asked.map((L) => (L.id === WIPE ? { ...L, ...leave, k: OUT, txt: leave.n } : L.n.endsWith('내레이션') ? { ...L, k: 'draw-leave-ask', txt: '그림을 지우고 / 나갈까요?' } : L)),
  }
  flow.screens[DRAW.leave] = { hots: flow.screens[DRAW.confirm].hots.map((hot) => (hot.id === WIPE ? { ...hot, ...leave, layer: OUT, on: back.on } : hot)) }
  back.on = click([{ go: DRAW.leave, tr: { type: 'SMART_ANIMATE', d: 0.3, e: 'EASE_OUT' } }])
}

/** 마이크를 못 쓸 때 갈 그리기 화면. 그리다가 왔으면 그리던 화면, 아니면 빈 도화지 */
export const drawAfterTalk = (vars: Record<string, unknown>) => CAN_DRAW[Number(vars[CAME_FROM]) - 1] ?? DRAW.blank

/** 그리다가 말하기에 갔으면 뒤로를 눌러 그리던 화면으로 온다. 말하기의 뒤로를 고치므로 addTalks 다음에 부른다 */
export function linkTalks(flow: Flow) {
  flow.vars[CAME_FROM] = { name: '말하기를 연 그리기 화면', type: 'FLOAT', def: 0 }
  const back = CAN_DRAW.map((id, i) => ({ c: ['EQUALS', `$${CAME_FROM}`, i + 1] as Expr, a: go(id) }))
  for (const question of ASKS) {
    linkTo(flow.screens[question].hots, turnOf(question))!.a.unshift({ set: CAME_FROM, v: 0 })
    for (const id of [turnOf(question), talkingOf(question)]) linkTo(flow.screens[id].hots, question)!.a = [{ if: [...back, { c: null, a: go(question) }] }]
  }
}
