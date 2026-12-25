// 이야기 첫 장면의 종이 마을. 바닥(하늘·언덕·땅)은 가만히 있고, 소품은 아래쪽을 축으로 뒤에서 앞으로 차례로 일어선다.
import { seg } from '../../home/unfold'
import { fold } from './storyMath'

type Piece = { key: string; x: number; y: number; w: number; h: number; hinge: number; shade: boolean; wave: number }

/** 소품이 일어나는 차례. 한 줄이 한꺼번에 일어난다. 그늘(sh-)은 제 소품과 같은 차례에 짙어진다 */
const WAVES = [
  ['house', 'sh-house'],
  ['tree2', 'sh-tree2', 'bush2', 'sh-bush2'],
  ['tree', 'sh-tree'],
  ['fence', 'bush'],
  ['sign', 'sh-sign', 'grass1', 'flower1', 'flower2', 'grass2'],
  ['grass3', 'flower3', 'flower4', 'grass4', 'sh-flowers'],
  ['front-l', 'front-r', 'sh-front'],
]
/** 다음 차례까지의 간격과 소품 하나가 일어나는 시간(ms) */
const GAP = 80
const RISE = 600
/** 마을이 다 일어나는 데 걸리는 시간(ms) */
export const VILLAGE_MS = (WAVES.length - 1) * GAP + RISE

/** hinge는 접히는 축의 높이(무대 y). 없으면 조각의 아래 끝 */
const piece = (name: string, x: number, y: number, w: number, h: number, hinge = y + h): Piece => ({
  key: `story-v-${name}`, x, y, w, h, hinge, shade: name.startsWith('sh-'), wave: WAVES.findIndex((names) => names.includes(name)),
})

/** 아래에서 위 순서 (Figma 층 순서) */
export const VILLAGE = [
  piece('sky', 0, 0, 1194, 834),
  piece('sh-hills', 80, 360, 1114, 176),
  piece('hill-l', 0, 302, 520, 357),
  piece('hill-r', 689, 312, 505, 347),
  piece('land', 0, 451, 1194, 383),
  piece('sh-tree2', 957, 442, 78, 72),
  piece('sh-house', 1002, 417, 146, 107),
  piece('sh-bush2', 1107, 484, 87, 49),
  piece('sh-tree', 85, 430, 282, 121),
  piece('sh-flowers', 15, 560, 1179, 33),
  piece('sh-sign', 344, 560, 30, 33),
  piece('sh-front', 115, 742, 1079, 92),
  piece('tree2', 925, 379, 107, 137),
  piece('house', 998, 360, 166, 158),
  piece('bush2', 1097, 468, 97, 56),
  piece('tree', 0, 307, 214, 248),
  piece('fence', 184, 514, 116, 43),
  piece('bush', 1077, 526, 114, 31),
  piece('grass1', 13, 553, 33, 30),
  piece('flower1', 139, 525, 39, 62),
  piece('flower2', 269, 530, 61, 57),
  piece('grass2', 403, 549, 33, 30),
  piece('grass3', 731, 551, 33, 30),
  piece('flower3', 769, 531, 35, 56),
  piece('flower4', 1037, 516, 70, 71),
  piece('grass4', 1161, 551, 33, 30),
  piece('sign', 308, 486, 100, 112),
  piece('front-l', 0, 670, 213, 152, 834),
  piece('front-r', 1034, 670, 160, 145, 834),
]
/** 움직이지 않는 바닥. 넘어가는 책장의 뒷면에도 한 벌 더 놓는다 */
export const GROUND = VILLAGE.filter((p) => p.wave < 0)

/** 조각을 놓는다. stand(ms)는 일어나기 시작한 뒤 그만큼 지난 모습을 보여 준다 */
export function buildVillage(pic: (key: string) => HTMLImageElement, pieces = VILLAGE) {
  const root = document.createElement('div')
  root.className = 'kid-story-fill'
  const props = pieces.flatMap((p) => {
    const g = document.createElement('div')
    g.className = 'kid-item'
    Object.assign(g.style, { left: `${p.x}px`, top: `${p.y}px`, width: `${p.w}px`, height: `${p.h}px`, transformOrigin: `50% ${p.hinge - p.y}px` })
    g.append(pic(p.key))
    root.append(g)
    return p.wave < 0 ? [] : [{ g, p }]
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
