// 그리기의 그림. 이야기 속 그리기, 친구 그리기, 이젤의 주인공 그리기가 한 장씩 따로 쓴다. 도화지에 그리기 엔진(drawing-engine)을 붙이고, 도구를 받고, 그림에 맞는 화면으로 옮긴다.
import { createSurface, Drawing, type Size, type Surface, type Tool } from '../../drawing-engine'
import { ART, canDraw, DRAW, DRAW_IDS, DRAW_SETS, drawOf, HERO_DRAW, INPUT, startColor, type DrawSet } from './screens'
import type { Hot } from '../../screen-player/types'
import type { View } from '../../screen-player/view'
import { build, dress } from './tools'
import { createJudge } from './recognize'

/** 막 들어왔을 때 콕 찍은 것을 그림으로 치지 않는 시간(ms). "그릴래!"를 두 번 누른 손가락이 점을 찍지 않게 한다. 선은 바로 그어진다 */
const TAP_REST = 1000
const DONE = '다 했어요!'
/** "다 했어요!"와 함께 숨기는 꾸밈 */
const isDone = (name: string) => name === DONE || /^반짝$|^다 했으면 누르기 안내$/.test(name)

/** 그림 한 장과, "다 했어요!"를 보여 줄지 정하는 판단. art는 그림이 칠해진 캔버스이고, 그리기를 떠나 있는 동안에도 마지막 모습이 남는다 */
type Sheet = { doc: Drawing; judge: ReturnType<typeof createJudge>; art?: HTMLCanvasElement }

/** go는 그림에 맞는 화면으로 옮기고, refresh는 "다 했어요!"를 누를 곳을 다시 놓는다. keeps는 그리기를 떠나도 그림을 쥐고 있는 화면이다. 이젤의 그림은 어디로 가도 버리지 않는다 */
export function createDrawBoard(go: (id: string) => void, refresh: () => void, keeps: readonly string[]) {
  /** 새 그림을 시작한다. 판단은 그림 한 장에 하나씩이라 말하기에 다녀와도 이어진다 */
  const start = (set: DrawSet): Sheet => {
    const doc = new Drawing({ tools: { color: startColor(set) } })
    const one: Sheet = { doc, judge: createJudge(doc, () => one.art!, () => {
      show()
      refresh()
    }) }
    return one
  }
  const sheets = new Map(DRAW_SETS.map((set) => [set, start(set)]))
  /** 지금 펼친 그리기 */
  let set: DrawSet = DRAW
  const now = () => sheets.get(set)!
  const renew = (one: DrawSet) => {
    sheets.get(one)!.judge.stop()
    sheets.set(one, start(one))
  }
  let surface: Surface | null = null
  let view: View | null = null
  let at = ''
  let unwatch = () => {}

  /** 그림에 맞는 화면: 첫 획을 그으면 그린 뒤, 다 되돌리면 그리기 전 */
  const fitting = (one: DrawSet) => {
    const { doc } = sheets.get(one)!
    return doc.inked ? one.drawn : doc.wiped ? one.wiped : one.blank
  }
  const follow = () => {
    const want = fitting(set)
    if (canDraw(at) && want !== at) go(want)
  }
  const show = () => {
    const { doc, judge } = now()
    for (const o of view?.items ?? []) {
      if (o.L.id.startsWith('draw:')) dress(o, doc)
      if (isDone(o.L.n)) {
        o.g.classList.add('kid-done')
        o.g.toggleAttribute('data-off', !judge.ready)
      }
      if (o.L.n !== '되돌리기') continue
      o.g.classList.add('kid-undo')
      o.g.toggleAttribute('data-off', !doc.undoable)
    }
  }
  const mount = (into: View) => {
    const host = into.find(ART.id)!.g
    host.classList.add('kid-draw-art')
    const { doc } = now()
    const mine = (surface = createSurface(host, doc, { tapRest: TAP_REST }))
    into.onDestroy.push(() => mine.destroy())
    now().art = mine.base
    unwatch = doc.subscribe((change) => {
      show()
      if (change !== 'tools') follow()
    })
  }

  return {
    /** 층을 다 놓은 뒤에 부른다. 그리기를 떠나면 그림을 버리고, 말하기에 다녀오면 그대로 잇는다. 이젤의 그림은 늘 그대로 잇는다 */
    enter(next: View, id: string) {
      at = id
      const opened = drawOf(id)
      if (opened || !keeps.includes(id)) for (const one of DRAW_SETS) if (one !== opened && one !== HERO_DRAW) renew(one)
      if (!opened) {
        // 사라지는 화면의 그림은 그 모습 그대로 흐려진다
        surface?.bind(null)
        unwatch()
        surface = view = null
        return
      }
      set = opened
      view = next
      for (const o of next.items) build(o)
      if (!surface) mount(next)
      const input = canDraw(id) ? next.find(INPUT.id)!.g : null
      input?.classList.add('kid-draw-input')
      surface!.bind(input)
      show()
      // 화면이 바뀌는 사이에 그림이 달라졌으면 맞는 화면으로 다시 간다
      setTimeout(follow, 0)
    },
    press({ id, n }: Hot) {
      const { doc } = now()
      if (n === '지울래!') doc.clear()
      const [draw, kind, value] = id.split(':')
      if (draw !== 'draw') return
      if (kind === 'undo') doc.undo()
      else if (kind === 'tool') doc.pickTool(value as Tool)
      else if (kind === 'size') doc.pickSize(value as Size)
      else if (kind === 'color') doc.pickColor(value)
    },
    /** 그 그리기의 도화지에 그려진 것. 말하기에 가 있는 동안에도 남아 있다. 빈 도화지면 null */
    drawn(one: DrawSet) {
      const { doc } = sheets.get(one)!
      return doc.inked ? doc.commands : null
    },
    /** 이젤의 빈 도화지로 가려 하면, 그리던 그림에 맞는 화면을 준다 */
    resume: (id: string) => (id === HERO_DRAW.blank ? fitting(HERO_DRAW) : id),
    /** 긋는 동안에는 화면을 떠나는 버튼을 받지 않는다. 도구와 되돌리기만 받는다 */
    shuts: (hot: Hot) => !!now().doc.live && !hot.id.startsWith('draw:'),
    hides: (hot: Hot) => DRAW_IDS.includes(at) && hot.n === DONE && !now().judge.ready,
    dispose: () => sheets.forEach(({ judge }) => judge.stop()),
  }
}
