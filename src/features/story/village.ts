// 이야기 첫 장면의 종이 마을. 바닥(하늘·언덕·땅)은 가만히 있고, 소품은 아래쪽을 축으로 뒤에서 앞으로 차례로 일어선다.
import { seg } from '../../stages/math'
import { fold } from './storyMath'

export type Piece = { key: string; x: number; y: number; w: number; h: number; hinge: number; shade: boolean; wave: number }

/** 다음 차례까지의 간격과 소품 하나가 일어나는 시간(ms) */
const GAP = 80
const RISE = 600
/** 마을이 다 일어나는 데 걸리는 시간(ms) */
export const VILLAGE_MS = 6 * GAP + RISE

/** wave는 뒤에서 앞으로 일어나는 차례(0~6). 그늘(sh-)은 제 소품과 같은 차례에 짙어지고, 바닥에는 없다. hinge는 접히는 축의 높이(무대 y) */
const piece = (name: string, x: number, y: number, w: number, h: number, wave = -1, hinge = y + h): Piece => ({
  key: `story-v-${name}`, x, y, w, h, hinge, shade: name.startsWith('sh-'), wave,
})

/** 아래에서 위 순서 (Figma 층 순서) */
export const VILLAGE = [
  piece('sky', 0, 0, 1194, 834),
  piece('sh-hills', 80, 360, 1114, 176),
  piece('hill-l', 0, 302, 520, 357),
  piece('hill-r', 689, 312, 505, 347),
  piece('land', 0, 451, 1194, 383),
  piece('sh-tree2', 957, 442, 78, 72, 1),
  piece('sh-house', 1002, 417, 146, 107, 0),
  piece('sh-bush2', 1107, 484, 87, 49, 1),
  piece('sh-tree', 85, 430, 282, 121, 2),
  piece('sh-flowers', 15, 560, 1179, 33, 5),
  piece('sh-sign', 344, 560, 30, 33, 4),
  piece('sh-front', 115, 742, 1079, 92, 6),
  piece('tree2', 925, 379, 107, 137, 1),
  piece('house', 998, 360, 166, 158, 0),
  piece('bush2', 1097, 468, 97, 56, 1),
  piece('tree', 0, 307, 214, 248, 2),
  piece('fence', 184, 514, 116, 43, 3),
  piece('bush', 1077, 526, 114, 31, 3),
  piece('grass1', 13, 553, 33, 30, 4),
  piece('flower1', 139, 525, 39, 62, 4),
  piece('flower2', 269, 530, 61, 57, 4),
  piece('grass2', 403, 549, 33, 30, 4),
  piece('grass3', 731, 551, 33, 30, 5),
  piece('flower3', 769, 531, 35, 56, 5),
  piece('flower4', 1037, 516, 70, 71, 5),
  piece('grass4', 1161, 551, 33, 30, 5),
  piece('sign', 308, 486, 100, 112, 4),
  piece('front-l', 0, 670, 213, 152, 6, 834),
  piece('front-r', 1034, 670, 160, 145, 6, 834),
]
/** 움직이지 않는 바닥. 넘어가는 책장의 뒷면에도 한 벌 더 놓는다 */
export const GROUND = VILLAGE.filter((p) => p.wave < 0)

/** wait(ms)만큼 기다렸다가 일으킨다. 뷰를 치우면 그만둔다 */
export function raise(stand: (ms: number) => void, wait: number, onDestroy: (() => void)[]) {
  let t = -wait
  let last = performance.now()
  let frame = 0
  const tick = (time: number) => {
    // 가려졌다 돌아온 창에서 한꺼번에 지나가지 않게 한다
    t += Math.min(time - last, 100)
    last = time
    stand(t)
    if (t < VILLAGE_MS) frame = requestAnimationFrame(tick)
  }
  stand(t)
  frame = requestAnimationFrame(tick)
  onDestroy.push(() => cancelAnimationFrame(frame))
}
/** wave 차례에 일어나는 것이 ms일 때의 모습 */
export const riseAt = (ms: number, wave: number) => {
  const t = ms - wave * GAP
  return { transform: fold(seg(t, 0, RISE)), opacity: String(seg(t, 0, 50)) }
}

/** 조각을 놓는다. still은 처음부터 서 있는 조각이다. stand(ms)는 일어나기 시작한 뒤 그만큼 지난 모습을 보여 준다 */
export function buildVillage(pic: (key: string) => HTMLImageElement, pieces = VILLAGE, still = (p: Piece) => p.wave < 0) {
  const root = document.createElement('div')
  root.className = 'kid-story-fill'
  const props = pieces.flatMap((p) => {
    const g = document.createElement('div')
    g.className = 'kid-item'
    Object.assign(g.style, { left: `${p.x}px`, top: `${p.y}px`, width: `${p.w}px`, height: `${p.h}px`, transformOrigin: `50% ${p.hinge - p.y}px` })
    g.append(pic(p.key))
    root.append(g)
    return still(p) ? [] : [{ g, p }]
  })
  return {
    root,
    stand(ms: number) {
      for (const { g, p } of props) {
        const t = ms - p.wave * GAP
        if (!p.shade) g.style.transform = fold(seg(t, 0, RISE))
        g.style.opacity = String(p.shade ? seg(t, RISE * 0.3, RISE * 0.9) : seg(t, 0, 50))
      }
    },
  }
}
