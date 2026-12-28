// 그리기 도구의 모습: 조각마다 고른 그림과 안 고른 그림(drawArt.ts)을 겹쳐 두고, 고른 표시(data-on)만 옮긴다. 움직임은 kid.css가 맡는다.
import type { Drawing } from '../../../../drawing-engine'
import type { Item } from '../../../../screen-player/view'
import { ART, SIZE_LINE, svg, type Art } from './drawArt'

const CLASS: Record<string, string> = { tool: 'kid-tool', size: 'kid-size', color: 'kid-pen' }
const PICS: Record<string, Art> = { brush: ART.brush, marker: ART.marker, eraser: ART.eraser }
/** 64 단추의 가운데를 중심으로 커지고 작아진다 */
const centered = (art: Art, name: string) => svg(art, name).replace('style="', `style="transform-origin:${32 - art.x}px ${32 - art.y}px;`)

function inside(kind: string, value: string): string {
  if (kind === 'color') return `<div class="kid-pen-box">${svg(ART.penOff, 'kid-off')}${svg(ART.penOn, 'kid-on')}</div>`
  const line = (width: number) => ({ x: 0, y: 0, w: 64, h: 64, body: `<path d="${SIZE_LINE.d}" stroke="currentColor" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"/>` })
  const [off, on, pic] =
    kind === 'size'
      ? [ART.sizeOff, ART.sizeOn, centered(line(SIZE_LINE.width[value as keyof typeof SIZE_LINE.width]), 'kid-pic')]
      : [ART.toolOff, ART.toolOn, value === 'crayon' ? centered(ART.crayonOff, 'kid-pic kid-pic-off') + centered(ART.crayonOn, 'kid-pic kid-pic-on') : centered(PICS[value], 'kid-pic')]
  return `<div class="kid-tool-box">${centered(off, 'kid-off')}${centered(on, 'kid-on')}${pic}</div>`
}

/** 조각의 속을 한 번만 짓는다. 조각이 아닌 층은 그대로 둔다 */
export function build({ g, L }: Item) {
  const [draw, kind, value] = L.id.split(':')
  if (draw !== 'draw' || !CLASS[kind] || g.firstChild) return
  g.classList.add(CLASS[kind])
  g.innerHTML = inside(kind, value)
}

/** 고른 것에 맞춰 조각을 바꾼다. 도구와 굵기의 그림은 고른 색으로 물들고, 지울 것이 없으면 지우개가 흐리다 */
export function dress({ g, L }: Item, { tools, inked }: Drawing) {
  const [, kind, value] = L.id.split(':')
  if (!CLASS[kind]) return
  const on = tools[kind as 'tool' | 'size' | 'color'] === value
  g.toggleAttribute('data-on', on)
  g.style.color = kind === 'color' ? value : value === 'eraser' ? '#f28fb0' : tools.color
  g.toggleAttribute('data-off', value === 'eraser' && !inked && !on)
}
