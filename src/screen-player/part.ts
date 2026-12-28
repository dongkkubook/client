// 담당: 화면 바꾸는 쪽이 기능을 모르고도 기능마다 다른 일을 시킬 수 있게, 기능이 지키는 모양이다. 모두 선택이라 담당마다 필요한 것만 적는다.
import type { ImageCache } from './images'
import type { Hot, Layer, ScreenDef } from './types'
import type { View } from './view'

/** 담당이 화면 바꾸는 쪽에 묻거나 시키는 것 */
export type Desk = {
  /** 층을 놓는 곳 */
  root: HTMLElement
  images: ImageCache
  /** 지금 화면 */
  id(): string
  view(): View | null
  /** 그 화면을 그리는 데 드는 그림 키 */
  needs(id: string): string[]
  /** 누르지 않고 다음 화면으로 간다 */
  go(id: string, hurried?: boolean): void
}

/** 화면이 한 번 바뀌는 것. def는 꾸미기를 다 거친 다음 화면이다 */
export type Move = { next: string; from: string | null; def: ScreenDef; duration: number }

export type ScreenPart = {
  // 준비해
  /** 함께 받아 둘 화면들. 없으면 그 화면만 받는다 */
  group?(id: string): string[] | undefined
  /** 층의 그림 말고 더 받아 둘 그림 */
  images?(layers: Layer[], id: string): string[]
  /** 지금은 미리 받지 않을 화면인지 */
  skips?(id: string): boolean
  // 나와
  /** 화면이 바뀌기 시작했다. 다음 화면을 꾸미기 전이다 */
  enter?(next: string, from: string | null): void
  /** 배경이 같아도 이어 그리지 않고 새로 띄울 화면인지. 길잡이도 이것으로 묻는다 */
  alone?(next: string, from: string | null): boolean
  /** 띄울 때만 아는 까닭으로 새로 띄울 화면인지 */
  redraws?(move: Move, before: View): boolean
  /** 화면에 부품을 붙인다. fresh면 새로 만든 화면이고, 아니면 이어 그린 화면이다 */
  attach?(view: View, id: string, fresh: boolean): void
  /** 새 화면이 나타나는 법. whole이면 흐려지지 않고 처음부터 다 보인다 */
  appear?(id: string): { whole?: boolean } | undefined
  // 눌렸어
  press?(hot: Hot): void
  /** 지금은 받지 않을 버튼인지 */
  shuts?(hot: Hot): boolean
  /** 지금은 숨길 버튼인지 */
  hides?(hot: Hot): boolean
  // 들어가
  dispose?(): void
}
