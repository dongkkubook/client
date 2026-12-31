// 화면 자료(screens.json)와 연결 자료(flow.json)의 모양. 둘 다 Figma에서 뽑은 것이다.

/** 층 하나. x·y·w·h는 화면 기준 자리(그림자 포함), b는 그림자를 뺀 자리, k는 그림 키(public/assets/kid/layers/<k>.webp, 책 표지만 cover.ts의 이름) */
export type Layer = {
  n: string
  id: string
  /** 부모 경로 (예: 화면 요소/위쪽 막대/오른쪽 칸) */
  p?: string
  t?: string
  k?: string
  x: number
  y: number
  w: number
  h: number
  b?: number[]
  txt?: string
  /** 그림 위에 글자로 쓰는 말. 서버의 글은 글자 그대로, 앱의 말은 Say다. 그림(k)이 없으면 종이 글자로 세운다. Figma에는 없고 코드에서만 쓴다 (screen-player/say.ts) */
  say?: string | Say
  /** 기본보다 이만큼(ms) 늦게 나타난다. Figma에는 없고 코드에서만 쓴다 */
  after?: number
  /** 그림을 기다리거나 받지 못한 동안 보이는 바탕(CSS background). 코드에서만 쓴다 */
  under?: string
  /** 그림이 기운 정도(도). 양수가 시계 방향이다. 코드에서만 쓴다 */
  turn?: number
  /** 좌우로 뒤집은 그림. 코드에서만 쓴다 */
  flip?: boolean
  /** 완성 책의 몇째 장인지. Figma에는 없고 코드에서만 쓴다 */
  page?: number
  /** 이 층에 붙어 함께 움직이는 그림. 자리는 이 층의 왼쪽 위부터 잰다. 코드에서만 쓴다 */
  parts?: Layer[]
}
/** name은 이름표에 쓰는 이름. at이 있으면 그 자리(px)를 가운데로 한 줄에 쓴다. scale은 글자를 키우는 배율이다 */
export type Say = { name?: string; lines: string[]; at?: number; scale?: number }
/** layers는 아래 → 위 순서 */
export type ScreenDef = { id: string; code: string; name: string; bg?: string | null; layers: Layer[] }
export type ScreensFile = { W: number; H: number; screens: Record<string, ScreenDef> }
export type ScreensPatch = {
  move?: Record<string, Record<string, Partial<Pick<Layer, 'x' | 'y' | 'w' | 'h' | 'k' | 'b'>>>>
  hide?: Record<string, string[]>
}

export type VarValue = number | boolean | string
/** "$<변수 id>"는 변수 값, 배열은 [연산 이름, 인자…] */
export type Expr = VarValue | [string, ...Expr[]]
export type Transition = { type: string; d?: number; e?: string }
export type Action =
  | { go: string; tr?: Transition }
  | { set: string; v: Expr }
  | { if: { c: Expr | null; a: Action[] }[] }
  // 아래 셋은 Figma에 없고 flow.patch.json에서만 쓴다
  | { toast: string }
  | { open: 'parentGate' }
  | { toggle: 'music' }
  /** 화면을 옮기지 않는 Figma 액션과 읽을 수 없는 액션. 아무 일도 하지 않는다 */
  | { type: string; dest?: string }
export type Reaction = { t: { type: string; delay?: number }; a: Action[] }
/** 연결이 걸린 곳. self면 화면 자체, layer는 눌림 느낌을 줄 층 id */
export type Hot = { id: string; n: string; on: Reaction[]; self?: boolean; box?: number[]; layer?: string; own?: boolean; /** 새 친구의 그림이 있을 때만(art), 고래일 때만(whale), 아이가 그렸을 때만(mine), 그린 것이 없을 때만(none), 책장에서 꺼낸 책일 때만(pulled) 쓰는 곳 */ guest?: 'art' | 'whale' | 'mine' | 'none' | 'pulled' }
export type FlowFile = {
  vars: Record<string, { name: string; type: string; def: VarValue; remote?: boolean }>
  screens: Record<string, { hots: Hot[] }>
}
export type FlowPatch = { start: string; replace?: Record<string, Record<string, Reaction[]>>; add?: Record<string, Hot[]>; box?: Record<string, Record<string, number[]>> }
/** 패치를 합친 연결 자료. start는 처음 여는 화면 */
export type Flow = FlowFile & { start: string }
