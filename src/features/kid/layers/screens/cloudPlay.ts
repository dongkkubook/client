// 구름 화면에서 층으로 그리는 것: 걷은 만큼 차는 막대, 손길에 사라지는 안내. 구름과 친구는 무대(stages/story/scenes/cloudRiver.ts)가 그린다.
import { CLOUD_BAR, CLOUD_STAR } from '../../data/clouds'
import { calm } from '../calm'
import type { Item, View } from '../view'

/** 처음에도 막대가 조금 차 있어 채우는 것임을 알 수 있다 */
const START = 0.12

/** 막대를 걷은 만큼(0~1) 채운다. 별은 채운 끝을 따라간다 */
export function fillCloudBar(view: View, done: number) {
  const width = view.named(CLOUD_BAR)?.L.w
  if (!width) return
  const empty = (1 - START) * (1 - done)
  for (const { g, L } of view.items) {
    if (L.n !== CLOUD_BAR && L.n !== CLOUD_STAR) continue
    if (!calm) g.style.transition = 'translate .35s ease-out, clip-path .35s ease-out'
    if (L.n === CLOUD_BAR) g.style.clipPath = `inset(0 ${empty * 100}% 0 0)`
    else g.style.translate = `${-empty * width}px 0`
  }
}

/** 걷은 구름과, 할 일을 알아서 더는 필요 없는 안내를 치운다 */
export function dismiss(o?: Item) {
  if (!o) return
  // 화면이 바뀔 때 다시 보였다가 흐려지지 않게 한다
  o.leave = () => o.g.remove()
  o.g.animate([{ opacity: 0 }], { duration: calm ? 0 : 250, fill: 'forwards' })
}
export const isHint = (name: string) => /^(문지르기|누르기) 안내/.test(name)
