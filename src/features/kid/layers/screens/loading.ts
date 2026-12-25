// 로딩 0%: 별을 뺀 100% 막대를 왼쪽에서 드러내고, 별이 그 앞머리를 타고 막대 끝까지 간다.
import type { View } from '../view'

export const loadingScreen = '685:17003'
const BAR_IMAGE = 'xbar100n'
const STAR_IMAGE = 'xstar'
/** 층 목록에는 없지만 이 화면이 더 쓰는 그림 */
export const LOADING_IMAGES = [BAR_IMAGE, STAR_IMAGE]
/** 무대 기준 자리 [x, y, w, h] */
const BAR = [425, 558, 391, 146]
const STAR = [429, 626, 54, 58]
/** 별 가운데의 x: 막대 시작점과 끝 */
const FROM = 456
const TO = 784

export function playLoading(view: View, pic: (key: string) => HTMLImageElement) {
  const o = view.named('로딩 막대')
  if (!o) return
  const put = (key: string, [x, y, w, h]: number[]) => {
    const image = pic(key)
    Object.assign(image.style, { left: `${x - o.L.x}px`, top: `${y - o.L.y}px`, width: `${w}px`, height: `${h}px` })
    o.g.append(image)
    return image
  }
  const play = (el: Element, from: Keyframe, to: Keyframe) => o.m.play(el, [from, to], 2200, 300, 'cubic-bezier(.6,0,.35,1)')
  const shown = (x: number) => ({ clipPath: `inset(0 ${BAR[0] + BAR[2] - x}px 0 0)` })
  play(put(BAR_IMAGE, BAR), shown(FROM), shown(TO))
  play(put(STAR_IMAGE, STAR), { transform: 'translateX(0)' }, { transform: `translateX(${TO - FROM}px)` })
}
