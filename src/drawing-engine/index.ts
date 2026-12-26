// 그리기 엔진 (순수 TypeScript, HTML5 2D 캔버스). React 와 화면 구조를 모른다: 아이 그리기 화면도, 미니 게임도 이것만 붙여서 쓴다.
//  Drawing        : 명령 목록 + 고른 도구 + 긋고 있는 선 (캔버스 없이도 돈다)
//  createSurface  : 캔버스 두 장을 붙이고 PointerEvent 를 받는다
//  paintLine/replay: 명령을 캔버스에 칠한다
//  inkOf          : 캔버스에 남은 자국의 양
export { PAPER, WIDTHS, LOOK, SIZES, widthOf } from './brushes'
export { Drawing, type Change, type DrawingOptions } from './drawing'
export { inkOf, paintLine, replay, type ImageSource } from './paint'
export { createSurface, type Surface, type SurfaceOptions } from './surface'
export { DEFAULT_TOOLS, dropEraser, pickColor, pickSize, pickTool } from './tools'
export type { ClearCommand, Command, EraseCommand, ImageCommand, Line, Pen, Point, Size, StrokeCommand, Tool, Tools } from './types'
