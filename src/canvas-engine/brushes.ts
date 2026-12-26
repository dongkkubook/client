// 붓의 값. 굵기는 폭 932 짜리 도화지에서 잰 px 이고, 엔진 안에서는 폭에 대한 비율로 바꿔 쓴다.
import type { Size, Tool } from './types'

/** 굵기를 잰 도화지의 폭과 높이 (Figma 의 도화지) */
export const PAPER = { w: 932, h: 684 }

/**
 * 굵기 세 가지 (px). 5~7세가 손가락으로 그려서 가는 선도 넉넉히 굵다.
 * 형광펜은 넓게 칠하는 붓이라 두 배쯤이고, 지우개는 한 번에 넓게 지워지게 붓보다 크다.
 */
export const WIDTHS: Record<Tool, Record<Size, number>> = {
  crayon: { thin: 8, medium: 16, thick: 30 },
  brush: { thin: 7, medium: 14, thick: 26 },
  marker: { thin: 18, medium: 30, thick: 48 },
  eraser: { thin: 16, medium: 30, thick: 52 },
}

/** 붓마다의 느낌. alpha 는 한 번 그은 선의 짙기, bleed 는 굵기에 대한 번짐의 비율 */
export const LOOK = {
  /** 종이 결이 비치고 가장자리가 거칠다. edge 는 결이 성기게 묻는 바깥 띠의 굵기(안쪽 굵기에 대한 비율) */
  crayon: { alpha: 0.96, edge: 1.16, edgeAlpha: 0.85 },
  /** 매끈하고 가장자리가 살짝 번진다 */
  brush: { alpha: 0.92, bleed: 0.24 },
  /** 넓고 비쳐 보인다. 한 번 그은 선 안에서는 고르고, 다른 선과 겹치면 진해진다 */
  marker: { alpha: 0.42 },
} as const

export const SIZES: Size[] = ['thin', 'medium', 'thick']

/** 도화지 폭에 대한 굵기 */
export const widthOf = (tool: Tool, size: Size) => WIDTHS[tool][size] / PAPER.w
