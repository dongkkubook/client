import type { StageLayer } from './stage'

const BASE = '/assets/kid/layers/'
/** 그림은 장면에 놓이는 크기의 1.5배다 */
const PX = 1.5

/** 그림 키와 자리: x, y, 너비, 높이 */
export type Art = [key: string, x: number, y: number, w: number, h: number]

/** 그림을 놓는다. 기준점은 따로 정하지 않으면 그림 가운데다 */
export const place = (name: string, [key, x, y, w, h]: Art, [px, py] = [x + w / 2, y + h / 2]): StageLayer => ({ url: `${BASE}${key}.webp`, name, pivotPx: [(px - x) * PX, (py - y) * PX], position: [px, py], height: h })
