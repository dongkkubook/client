// 연결 자료를 코드로 만들 때 쓰는 짧은 말
import type { Action, Layer, Reaction } from './types'

export const go = (id: string): Action[] => [{ go: id, tr: { type: 'SMART_ANIMATE', d: 0.3, e: 'EASE_OUT' } }]
export const click = (a: Action[]): Reaction[] => [{ t: { type: 'ON_CLICK' }, a }]
export const boxOf = (L: Layer) => L.b ?? [L.x, L.y, L.w, L.h]
/** 64 단추는 둘레 6까지 손길을 받는다 */
export const wide = ([x, y, w, h]: number[]) => [x - 6, y - 6, w + 12, h + 12]
