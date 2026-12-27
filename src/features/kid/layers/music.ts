// 음악 버튼의 켜짐·꺼짐 모습. 소리는 아직 없고 그림만 바뀐다.
import type { Layer } from '../data/types'
import { calm } from './calm'
import type { View } from './view'

/** 켜진 그림 → 꺼진 그림. 화면마다 그림자가 달라 짝이 따로 있다 */
const OFF: Record<string, string> = { p3a37d224d6: 'music-off-home', p15c236bfc0: 'music-off', p5e44f5b72f: 'music-off-cut', p8c193b2cc2: 'music-off-draw' }
const FADE = 180

/** 음악 버튼이 있는 화면이면 꺼진 그림도 미리 불러 둔다 */
export const musicOffImages = (layers: Layer[]) => layers.flatMap((L) => (L.k && OFF[L.k]) || [])

/** 음악 층의 그림을 켜짐·꺼짐에 맞춘다. 새 그림이 다 나타난 뒤에 예전 그림이 사라져 깜빡이지 않는다 */
export function dressMusic(view: View, on: boolean, fade: boolean) {
  const o = view.named('음악')
  if (!o?.L.k) return
  const was = o.i
  o.i = view.pic(on ? o.L.k : OFF[o.L.k])
  o.g.append(o.i)
  const gone = () => was.remove()
  if (!fade || calm) return gone()
  o.i.animate([{ opacity: 0 }, { opacity: 1, offset: 0.5 }, { opacity: 1 }], FADE)
  was.animate([{ opacity: 1 }, { opacity: 1, offset: 0.5 }, { opacity: 0 }], { duration: FADE, fill: 'forwards' }).finished.then(gone, gone)
}
