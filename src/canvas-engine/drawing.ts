// 그림 한 장: 명령 목록(선·지우개·새 종이·깔아 둔 그림)과 고른 도구, 지금 긋고 있는 선.
// 캔버스를 모른다. 화면에 그리는 일은 surface.ts 가 이 목록을 읽어서 한다. 되돌리기는 명령을 하나 빼고 목록을 다시 그리는 것이다.
import { PAPER, widthOf } from './brushes'
import { DEFAULT_TOOLS, dropEraser, pickColor, pickSize, pickTool, startTools } from './tools'
import type { Command, ImageCommand, Line, Point, Size, Tool, Tools } from './types'

/** 무엇이 바뀌었는지. begin·cancel 은 긋는 선, commit·undo·clear·lay·reset 은 명령 목록, tools 는 고른 도구 */
export type Change = 'begin' | 'commit' | 'cancel' | 'undo' | 'clear' | 'lay' | 'reset' | 'tools'

export type DrawingOptions = {
  tools?: Partial<Tools>
  /** 도화지의 폭 ÷ 높이. 점 사이 거리를 잴 때 쓴다 */
  aspect?: number
  /** 이보다 가까운 점은 버린다 (도화지 폭에 대한 비율). 손이 멈춰 있을 때 같은 점이 쌓이지 않게 */
  step?: number
}

/** 폭 932 도화지에서 1px 쯤 */
const STEP = 1 / PAPER.w

/** 도화지를 텅 비운 명령: 새 종이, 남은 것을 다 지운 지우개질 */
const empties = (c: Command) => c.type === 'clear' || (c.type === 'erase' && !!c.bare)
/** 마지막으로 텅 비운 다음 자리. 비운 적이 없으면 0 */
function shownFrom(commands: Command[]): number {
  let from = 0
  commands.forEach((c, at) => { if (empties(c)) from = at + 1 })
  return from
}
/** 지금 보이는 명령: 마지막으로 텅 비운 뒤의 것 */
export const visibleOf = (commands: Command[]): Command[] => commands.slice(shownFrom(commands))

export class Drawing {
  /** 지금까지의 명령. 되돌리기는 끝에서 하나를 뺀다 */
  commands: Command[] = []
  /** 이 앞의 명령은 되돌릴 수 없다 (깔아 둔 그림과, 그 전에 다 지운 것) */
  floor = 0
  /** 지금 긋고 있는 선. 손을 떼면 명령이 된다 */
  live: Line | null = null
  tools: Tools
  readonly aspect: number
  private readonly step: number
  private readonly first: Partial<Tools>
  private listeners = new Set<(change: Change) => void>()

  constructor(options: DrawingOptions = {}) {
    this.first = options.tools ?? {}
    this.tools = startTools(DEFAULT_TOOLS, this.first)
    this.aspect = options.aspect ?? PAPER.w / PAPER.h
    this.step = options.step ?? STEP
  }

  /** 바뀔 때마다 부른다. 긋는 동안 점이 늘어나는 것은 알리지 않는다 (그때는 화면만 다시 그리면 된다) */
  subscribe(fn: (change: Change) => void) {
    this.listeners.add(fn)
    return () => { this.listeners.delete(fn) }
  }

  private tell(change: Change) {
    for (const fn of [...this.listeners]) fn(change)
  }

  // ---- 읽기 ----

  /** 지금 보이는 명령: 새 종이나 지우개로 마지막에 다 지운 뒤의 것 */
  visible(): Command[] {
    return visibleOf(this.commands)
  }

  /** 도화지에 그려진 것이 있는지 (긋고 있는 선 포함). 지우개 자국만 있는 것은 그린 것으로 치지 않는다 */
  get inked(): boolean {
    return this.live?.type === 'stroke' || this.visible().some((c) => c.type === 'stroke' || c.type === 'image')
  }

  /** 새 종이나 지우개로 막 다 지운 뒤인지 */
  get wiped(): boolean {
    const last = this.commands.at(-1)
    return !this.live && !!last && empties(last)
  }

  /** 한 번이라도 손댄 그림인지 */
  get touched(): boolean {
    return !!this.live || this.commands.length > 0
  }

  get canUndo(): boolean {
    return !this.live && this.commands.length > this.floor
  }

  // ---- 긋기 ----

  /** 선을 긋기 시작한다. 지우개는 지울 것이 있을 때만 된다 */
  begin(p: Point): boolean {
    if (this.live) return false
    const { tool, size, color } = this.tools
    if (tool === 'eraser') {
      if (!this.inked) return false
      this.live = { type: 'erase', width: widthOf(tool, size), points: [p.x, p.y] }
    } else this.live = { type: 'stroke', pen: tool, color, width: widthOf(tool, size), points: [p.x, p.y] }
    this.tell('begin')
    return true
  }

  /** 긋던 선에 점을 더한다. 더했으면 true */
  extend(p: Point): boolean {
    const line = this.live
    if (!line) return false
    const { points } = line
    const dx = p.x - points[points.length - 2]
    const dy = (p.y - points[points.length - 1]) / this.aspect
    if (dx * dx + dy * dy < this.step * this.step) return false
    points.push(p.x, p.y)
    return true
  }

  /** 되돌리기가 할 일이 있는지. 긋는 동안에도 흐려지지 않게, 긋고 있는 선은 되돌릴 것으로 친다 (버튼을 흐리게 할 때 본다) */
  get undoable(): boolean {
    return !!this.live || this.canUndo
  }

  /** 손을 뗐다: 긋던 선이 명령이 된다. bare 는 이 지우개질로 빈 종이로 보인다는 뜻 (캔버스를 아는 surface.ts 가 알려 준다) */
  commit(bare = false): Line | null {
    const line = this.live
    if (!line) return null
    this.live = null
    if (bare && line.type === 'erase') line.bare = true
    // 다 지웠어도 지우개는 쥐고 있는다: 이어서 한 번 더 문지를 때 선이 그어지지 않게 (지울 것이 없으면 begin 이 받지 않는다)
    this.commands.push(line)
    this.tell('commit')
    return line
  }

  /** 긋던 선을 없던 일로 한다 (pointercancel, 긋는 중의 되돌리기) */
  cancel(): boolean {
    if (!this.live) return false
    this.live = null
    // 첫 선을 긋는 도중에 지우개를 골랐으면, 그 선이 없어져 지울 것도 없다
    this.settle()
    this.tell('cancel')
    return true
  }

  // ---- 명령 ----

  /**
   * 마지막 명령 하나를 되돌린다. 새 종이를 되돌리면 지운 그림이 통째로 돌아온다.
   * 긋는 중이면 긋던 선만 없앤다: 손바닥이 도화지에 닿은 채 눌러도 버튼이 듣게
   */
  undo(): boolean {
    if (this.live) return this.cancel()
    if (!this.canUndo) return false
    this.commands.pop()
    this.settle()
    this.tell('undo')
    return true
  }

  /** 새 종이: 모두 지운다. 지울 것이 없으면 쥐고 있던 지우개만 내려놓는다 (새 종이를 눌렀으면 바로 그릴 수 있어야 한다) */
  clear(): boolean {
    if (this.live) return false
    if (!this.visible().length) {
      this.setTools(dropEraser(this.tools))
      return false
    }
    this.commands.push({ type: 'clear' })
    this.settle()
    this.tell('clear')
    return true
  }

  /**
   * 그림을 지금 보이는 것의 맨 아래에 깔아 둔다. 깐 그림은 되돌리기로 없어지지 않는다 (새 종이로는 지워진다).
   * 다 지운 뒤에 깔면 그 전으로는 되돌릴 수 없다: 지웠던 것이 새로 깐 그림과 함께 살아나지 않게
   */
  lay(image: Omit<ImageCommand, 'type'>) {
    const at = Math.max(this.floor, shownFrom(this.commands))
    this.commands.splice(at, 0, { type: 'image', ...image })
    this.floor = at + 1
    this.tell('lay')
  }

  /** 처음으로: 명령을 모두 버리고 도구도 처음 값으로 */
  reset(tools?: Partial<Tools>) {
    this.commands = []
    this.floor = 0
    this.live = null
    this.tools = startTools(startTools(DEFAULT_TOOLS, this.first), tools)
    this.tell('reset')
  }

  // ---- 도구 ----

  pickTool(tool: Tool) {
    // 지울 것이 없으면 지우개를 쥘 수 없다
    if (tool === 'eraser' && !this.inked) return
    this.setTools(pickTool(this.tools, tool))
  }

  pickSize(size: Size) {
    this.setTools(pickSize(this.tools, size))
  }

  pickColor(color: string) {
    this.setTools(pickColor(this.tools, color))
  }

  private setTools(next: Tools) {
    const { tool, pen, size, color } = this.tools
    if (next.tool === tool && next.pen === pen && next.size === size && next.color === color) return
    this.tools = next
    this.tell('tools')
  }

  /** 지울 것이 없어지면 지우개를 내려놓는다 */
  private settle() {
    if (!this.inked) this.tools = dropEraser(this.tools)
  }
}
