// 그리기 엔진이 다루는 자료의 모양. React 도 화면 구조도 모른다.
// 좌표와 굵기는 모두 도화지에 대한 비율이다: x 와 굵기는 폭, y 는 높이에 대한 0~1. 그래서 화면 크기가 바뀌어도 그대로 다시 그릴 수 있다.

/** 붓 종류. 지우개도 붓처럼 고르지만 명령은 따로(erase) 남는다 */
export type Pen = 'crayon' | 'brush' | 'marker'
export type Tool = Pen | 'eraser'
export type Size = 'thin' | 'medium' | 'thick'

export type Point = { x: number; y: number }

/** 선 하나. points 는 x, y 가 번갈아 든 한 줄짜리 배열이다 (점이 많아서 객체로 두지 않는다) */
export type StrokeCommand = { type: 'stroke'; pen: Pen; color: string; width: number; points: number[] }
/** 지우개가 지나간 길. 그 자리는 진짜로 구멍이 난다(투명해진다) */
export type EraseCommand = {
  type: 'erase'
  width: number
  points: number[]
  /** 이 지우개질로 도화지가 빈 종이로 보인다 (작은 부스러기는 함께 지운다). 새 종이처럼 본다 */
  bare?: true
}
/** 새 종이: 이 앞의 것은 모두 지워진 것으로 본다 */
export type ClearCommand = { type: 'clear' }
/** 깔아 둔 그림 (예시 그림 위에 덧그릴 때). x·y·w·h 는 도화지에 대한 비율 */
export type ImageCommand = { type: 'image'; key: string; x: number; y: number; w: number; h: number }

export type Command = StrokeCommand | EraseCommand | ClearCommand | ImageCommand
/** 손으로 긋는 명령 */
export type Line = StrokeCommand | EraseCommand

/** 고른 도구. pen 은 지우개를 쓰기 전에 쓰던 붓이다 (색을 다시 누르면 이 붓으로 돌아간다) */
export type Tools = { tool: Tool; pen: Pen; size: Size; color: string }
