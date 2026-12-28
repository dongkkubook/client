// 로딩: 막대가 먼저 나와 나머지 그림과 입체 홈이 준비되기를 기다린다. 노란 막대를 왼쪽에서 드러내고, 별이 그 앞머리를 타고 간다.
import { SCREEN } from '../../../../figma/ids'
import type { ScreenDef } from '../../../../screen-player/types'
import { OUT } from '../../../../screen-player/motion'
import type { View } from '../../../../screen-player/view'

export const loadingScreen = SCREEN.loading
/** 막대가 다 찬 화면. 홈과 시작 화면까지 준비된 뒤에 넘어온다 */
export const loadedScreen = SCREEN.loaded
export const startScreen = SCREEN.start
const BAR = '로딩 막대'
const FILL_IMAGE = 'xbar100n'
const STAR_IMAGE = 'xstar'
/** 층 목록에는 없지만 이 화면이 더 쓰는 그림 */
export const LOADING_IMAGES = [FILL_IMAGE, STAR_IMAGE]
/** 무대 기준 자리 [x, y, w, h] */
const FILL_BOX = [425, 554, 391, 146]
const STAR_BOX = [429, 563, 54, 58]
/** 별 가운데의 x: 막대 시작점과 끝 */
const FROM = 456
const TO = 784
/** 준비를 기다리는 동안: 앞은 빠르게(RUN) 85%까지, 그 뒤로는 멈춘 것처럼 보이지 않게 아주 천천히(CREEP) 96%까지 간다 */
const RUN = 2200
const CREEP = 15000
const at = (part: number) => FROM + (TO - FROM) * part
/** 준비가 끝나 끝까지 차는 시간(ms). 다음 화면으로 가기 전(0.6초)에 별이 한 번 반짝인다 */
const FINISH = 320

/** 막대만 있는 화면. 마을 그림을 부르는 동안 먼저 보여 준다 */
export const barOnly = (def: ScreenDef): ScreenDef => ({ ...def, layers: def.layers.filter((L) => L.n === BAR) })

/** 막대를 채우기 시작한다. 돌려주는 함수를 부르면 끝까지 찬다 */
export function playLoading(view: View, pic: (key: string) => HTMLImageElement): () => void {
  const o = view.named(BAR)
  if (!o) return () => {}
  const put = (key: string, [x, y, w, h]: number[]) => {
    const image = pic(key)
    Object.assign(image.style, { left: `${x - o.L.x}px`, top: `${y - o.L.y}px`, width: `${w}px`, height: `${h}px` })
    o.g.append(image)
    return image
  }
  const fill = put(FILL_IMAGE, FILL_BOX)
  const star = put(STAR_IMAGE, STAR_BOX)
  const filled = (x: number) => ({ clipPath: `inset(0 ${FILL_BOX[0] + FILL_BOX[2] - x}px 0 0)` })
  // 별은 translate로 옮기고 scale·rotate로 반짝여 서로 부딪히지 않는다
  const moved = (x: number) => ({ translate: `${x - FROM}px 0px` })
  for (const [el, frame] of [[fill, filled], [star, moved]] as const) {
    o.m.play(el, [
      { ...frame(FROM), easing: 'cubic-bezier(.6,0,.35,1)' },
      { ...frame(at(0.85)), offset: RUN / (RUN + CREEP), easing: 'ease-out' },
      frame(at(0.96)),
    ], RUN + CREEP, 300, 'linear')
  }
  o.m.twinkle(star)

  return () => {
    for (const [el, frame] of [[fill, filled], [star, moved]] as const) {
      // 지금 있는 자리에서 끝까지 간다. 막대가 사라질 때 움직임을 치워도 다 찬 모습이 남게 모양도 적어 둔다
      o.m.play(el, [frame(TO)], FINISH, 0, OUT)
      Object.assign(el.style, frame(TO))
    }
    o.m.play(star, [{ scale: 1 }, { scale: 1.6, rotate: '20deg', offset: 0.45 }, { scale: 1, rotate: '0deg' }], 280, FINISH - 40)
  }
}
