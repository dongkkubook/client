// 그리기의 그림 한 장. 이야기 속 그리기와 친구 그리기가 함께 쓴다. 도화지에 그리기 엔진(drawing-engine)을 붙이고, 도구를 받고, 그림에 맞는 화면으로 옮긴다.
import { createSurface, Drawing, type Size, type Surface, type Tool } from '../../../../drawing-engine'
import { CUT, HELLO } from '../../data/drawFriend'
import { ART, canDraw, DRAW, DRAW_IDS, drawOf, INPUT, startColor, TALK_IDS } from '../../data/drawScreens'
import type { Hot } from '../../../../screen-player/types'
import type { View } from '../../../../screen-player/view'
import { build, dress } from './drawTools'
import { createJudge } from './recognize'

/** 막 들어왔을 때 콕 찍은 것을 그림으로 치지 않는 시간(ms). "그릴래!"를 두 번 누른 손가락이 점을 찍지 않게 한다. 선은 바로 그어진다 */
const TAP_REST = 1000
const DONE = '다 했어요!'
/** "다 했어요!"와 함께 숨기는 꾸밈 */
const isDone = (name: string) => name === DONE || /^반짝$|^다 했으면 누르기 안내$/.test(name)

/** 그리기를 떠나도 그림을 쥐고 있는 화면. 말하기와 오리기에서는 그리던 그림으로 돌아올 수 있다 */
const KEEPS = [...TALK_IDS, CUT, HELLO]

/** go는 그림에 맞는 화면으로 옮기고, refresh는 "다 했어요!"를 누를 곳을 다시 놓는다 */
export function createDrawBoard(go: (id: string) => void, refresh: () => void) {
  let doc: Drawing
  /** 이야기 속 그리기인지, 친구 그리기인지 */
  let set = DRAW
  let judge: ReturnType<typeof createJudge> | undefined
  let surface: Surface | null = null
  /** 그림이 칠해진 캔버스. 말하기에 가 있는 동안에도 마지막 모습이 남는다 */
  let art: HTMLCanvasElement
  let view: View | null = null
  let at = ''
  let unwatch = () => {}

  /** 그림에 맞는 화면으로 간다: 첫 획을 그으면 그린 뒤, 다 되돌리면 그리기 전 */
  const follow = () => {
    const want = doc.inked ? set.drawn : doc.wiped ? set.wiped : set.blank
    if (canDraw(at) && want !== at) go(want)
  }
  const show = () => {
    for (const o of view?.items ?? []) {
      if (o.L.id.startsWith('draw:')) dress(o, doc)
      if (isDone(o.L.n)) {
        o.g.classList.add('kid-done')
        o.g.toggleAttribute('data-off', !judge?.ready)
      }
      if (o.L.n !== '되돌리기') continue
      o.g.classList.add('kid-undo')
      o.g.toggleAttribute('data-off', !doc.undoable)
    }
  }
  /** 새 그림을 시작한다. 판단은 그림 한 장에 하나씩이라 말하기에 다녀와도 이어진다 */
  const renew = () => {
    judge?.stop()
    doc = new Drawing({ tools: { color: startColor(set) } })
    judge = createJudge(doc, () => art, () => {
      show()
      refresh()
    })
  }
  renew()
  const mount = (into: View) => {
    const host = into.find(ART.id)!.g
    host.classList.add('kid-draw-art')
    const mine = (surface = createSurface(host, doc, { tapRest: TAP_REST }))
    into.onDestroy.push(() => mine.destroy())
    art = mine.base
    unwatch = doc.subscribe((change) => {
      show()
      if (change !== 'tools') follow()
    })
  }

  return {
    /** 층을 다 놓은 뒤에 부른다. 그리기를 떠나면 그림을 버리고, 말하기에 다녀오면 그대로 잇는다 */
    enter(next: View, id: string) {
      at = id
      const now = drawOf(id)
      if (!now) {
        // 사라지는 화면의 그림은 그 모습 그대로 흐려진다
        surface?.bind(null)
        unwatch()
        surface = view = null
        if (!KEEPS.includes(id)) renew()
        return
      }
      if (now !== set) {
        set = now
        renew()
      }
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
      if (n === '지울래!') doc.clear()
      const [draw, kind, value] = id.split(':')
      if (draw !== 'draw') return
      if (kind === 'undo') doc.undo()
      else if (kind === 'tool') doc.pickTool(value as Tool)
      else if (kind === 'size') doc.pickSize(value as Size)
      else if (kind === 'color') doc.pickColor(value)
    },
    /** 도화지에 그려진 것. 말하기에 가 있는 동안에도 남아 있다. 빈 도화지면 null */
    drawn: () => (doc.inked ? doc.commands : null),
    /** 긋는 동안에는 화면을 떠나는 버튼을 받지 않는다. 도구와 되돌리기만 받는다 */
    shuts: (hot: Hot) => !!doc.live && !hot.id.startsWith('draw:'),
    hides: (hot: Hot) => DRAW_IDS.includes(at) && hot.n === DONE && !judge?.ready,
    dispose: () => judge?.stop(),
  }
}
