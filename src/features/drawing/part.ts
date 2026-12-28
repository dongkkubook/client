// 도화지 담당: 그리기 화면에 그림 한 장(board.ts)을 붙이고, 도구와 "다 했어요!"를 받는다. 화면 바꾸는 쪽(screen-player)이 시키는 대로 한다.
import type { ScreenPart } from '../../screen-player/part'
import { createDrawBoard } from './board'
import { drawOf } from './screens'

export type DrawingPartOptions = {
  /** 그림에 맞는 그리기 화면으로 간다 */
  draw: (id: string) => void
  /** "다 했어요!"가 나오거나 숨었다 */
  refresh: () => void
  /** 그리기를 떠나도 그림을 쥐고 있는 화면 */
  keeps: readonly string[]
}

export function createDrawingPart({ draw, refresh, keeps }: DrawingPartOptions) {
  const board = createDrawBoard(draw, refresh, keeps)
  return {
    // 그리는 도중에 화면이 바뀌어도 그림을 기다리지 않게 그리기 화면은 모두 함께 받는다
    group(id) {
      const set = drawOf(id)
      return set && Object.values(set)
    },
    attach: (view, id) => board.enter(view, id),
    press: board.press,
    shuts: board.shuts,
    hides: board.hides,
    dispose: board.dispose,
    /** 도화지에 그려진 것. 말하기에 가 있는 동안에도 남아 있다. 빈 도화지면 null */
    drawn: board.drawn,
  } satisfies ScreenPart & { drawn: ReturnType<typeof createDrawBoard>['drawn'] }
}
