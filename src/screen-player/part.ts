// 담당: 화면 바꾸는 쪽이 기능을 모르고도 기능마다 다른 일을 시킬 수 있게, 기능이 지키는 모양이다. 모두 선택이라 담당마다 필요한 것만 적는다.
import type { ImageCache } from './images'
import type { Hot, Layer, ScreenDef } from './types'
import type { View } from './view'

/** 담당이 화면 바꾸는 쪽에 묻거나 시키는 것 */
export type Desk = {
  /** 층을 놓는 곳 */
  root: HTMLElement
  /** 꾸미기 전의 화면들 */
  screens: Record<string, ScreenDef>
  images: ImageCache
  /** 지금 화면 */
  id(): string
  view(): View | null
  /** 꾸민 화면 */
  def(id: string): ScreenDef
  /** 그 화면을 그리는 데 드는 그림 키 */
  needs(id: string): string[]
  /** 그 화면을 띄우기 전에 다 와 있어야 하는 그림. 묶음마다 따로 센다 */
  waits(id: string): string[][]
  /** 누르지 않고 다음 화면으로 간다 */
  go(id: string, hurried?: boolean): void
  /** 버려지지 않았고 지금도 그 화면인지. 기다린 뒤에 다시 묻는다. id를 주지 않으면 버려지지 않았는지만 본다 */
  live(id?: string): boolean
  /** 스스로 움직이는 화면을 시작한다. play는 다 움직였을 때 부를 ended를 받아, 서두르게 하는 함수를 돌려준다. ended는 그동안 서둘렀는지를 돌려준다 */
  plays(play: (ended: () => boolean) => (() => void) | null): void
}

/** 화면이 한 번 바뀌는 것. def는 꾸미기를 다 거친 다음 화면이다 */
export type Move = { next: string; from: string | null; def: ScreenDef; duration: number }

/** 새 화면이 나타나는 법 */
export type Appear = {
  /** 흐려지지 않고 처음부터 다 보인다 */
  whole?: boolean
  /** 나타나는 시간(ms) */
  fade?: number
  /** 층 뒤에서 스스로 그리는 화면이다. 바탕을 비우고 앞 화면을 걷어 낸다 */
  behind?: boolean
  /** 뒤에서 그리던 화면을 떠난다. 새 화면이 다 덮은 뒤에 바탕을 칠한다 */
  leaves?: boolean
}

export type ScreenPart = {
  // 준비해
  /** 이 화면에 드는 그림을 스스로 다 정한다. 층을 그리지 않는 화면이 쓴다 */
  needs?(id: string): string[] | undefined
  /** 함께 받아 둘 화면들. 없으면 그 화면만 받는다 */
  group?(id: string): string[] | undefined
  /** 층으로 그리지 않을 것을 뺀다 */
  trim?(def: ScreenDef): ScreenDef
  /** 공개에 필수인 부모 층과 그 층에 함께 쓰는 추가 그림 */
  requiredLayer?(layer: Layer, id: string): boolean
  requiredImages?(layers: Layer[], id: string): string[]
  /** 층의 그림 말고 더 받아 둘 그림 */
  images?(layers: Layer[], id: string): string[]
  /** 띄우기 전에 다 와 있어야 하는 그림을 따로 정한다. 묶음마다 따로 센다 */
  waits?(id: string): string[][] | undefined
  /** 그림을 못 받으면 준비되지 않은 것으로 볼 화면인지 */
  strict?(id: string): boolean
  /** 지금은 미리 받지 않을 화면인지 */
  skips?(id: string): boolean
  /** 띄울 준비가 됐는지 */
  ready?(id: string): boolean
  /** 띄우기 전에 준비한다. 그림은 담당들의 준비가 끝난 뒤에 받는데, 함께 받을 일이 있으면 load()로 먼저 받기 시작한다. false면 다른 화면으로 갔으니 그만둔다 */
  prepare?(id: string, load: () => Promise<unknown>): void | false | Promise<unknown>
  /** 화면이 자리를 잡았다. near는 지금 화면과 곧 갈 수 있는 화면이고, busy면 스스로 움직이는 중이다. 누를 곳이 놓인 뒤에 할 일은 함수로 돌려준다 */
  settled?(now: string, near: string[], busy: boolean): void | (() => void)
  // 나와
  /** 화면이 바뀌기 시작했다. 다음 화면을 꾸미기 전이다 */
  enter?(next: string, from: string | null): void
  /** 띄울 화면을 마지막으로 고친다. 꾸미기와 달리 띄울 때 한 번만 불린다 */
  shown?(def: ScreenDef, from: string | null): ScreenDef
  /** 배경이 같아도 이어 그리지 않고 새로 띄울 화면인지. 길잡이도 이것으로 묻는다 */
  alone?(next: string, from: string | null): boolean
  /** 띄울 때만 아는 까닭으로 새로 띄울 화면인지 */
  redraws?(move: Move, before: View): boolean
  /** 배경이 달라도 앞 화면에 이어 그릴 화면인지 */
  follows?(move: Move): boolean
  /** 앞 화면에 이어 그린다. 그렸으면 true. 아무도 그리지 않으면 화면 바꾸는 쪽이 그대로 바꿔 그린다 */
  join?(before: View, move: Move): boolean
  /** 새 화면을 스스로 그린다. 그렸으면 true */
  mount?(view: View, move: Move): boolean
  /** 화면에 부품을 붙인다. fresh면 새로 만든 화면이고, 아니면 이어 그린 화면이다 */
  attach?(view: View, id: string, fresh: boolean): void
  appear?(move: Move): Appear | undefined
  /** 바탕을 칠했다. 뒤에서 그리던 것을 치워도 된다 */
  painted?(id: string): void
  // 눌렸어
  /** 마우스를 올려도 눌러도 그대로 있는 층인지 */
  inert?(name: string): boolean
  /** 마우스가 올라간 층. 벗어나면 null */
  hover?(layer: string | null): void
  /** 누르고 있는 층. 떼면 null */
  hold?(layer: string | null): void
  press?(hot: Hot): void
  /** 지금은 받지 않을 버튼인지 */
  shuts?(hot: Hot): boolean
  /** 지금은 숨길 버튼인지 */
  hides?(hot: Hot): boolean
  // 들어가
  /** 화면을 보고 있지 않은 동안(true) 멈춘다 */
  pause?(on: boolean): void
  dispose?(): void
}
