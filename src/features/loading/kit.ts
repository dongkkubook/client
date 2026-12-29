// 로딩창의 조각: 들판 책상 배경, 마스코트, 글과 단추. 세 화면이 같은 것을 쓴다. 자리는 무대(1194×834)의 px이다.
import { HOME_BASE, LAYER_BASE } from '../../figma/assets'

const BASE = '/assets/kid/loading/'
/** 그림마다 높이 ÷ 너비 */
const TALL = {
  desk: 0.2467, book: 0.6121, cart: 0.4646, note: 0.7204, rings: 0.7204, jar: 1.2639, pot: 1.4844, tree: 1.1184, house: 0.9413, light: 1.0389, boat: 0.9678,
  tent: 1.0149, rocket: 1.4172, star: 0.956, tulip: 1.7, bush: 0.55, butterfly: 0.7802, cloud: 0.4394, 'pin-yellow': 2.4615, 'pin-red': 2.4615, 'pin-blue': 2.4615,
}
export type Prop = keyof typeof TALL
export const tallOf = (name: Prop) => TALL[name]
export const urlOf = (name: string) => (name === 'cloud' ? `${HOME_BASE}cloud.webp` : `${BASE}${name}.webp`)
export const crayonOf = (color: string) => urlOf(`crayon-${color.slice(1).toLowerCase()}`)
const [SKY, HILLS] = [`${HOME_BASE}sky.webp`, `${HOME_BASE}hills.webp`]
export const [SPARK, BACK, FRAME] = ['p9b4dd5d98b', 'p24e179c50e', 'p09503bce7f'].map((key) => `${LAYER_BASE}${key}.webp`)
const BUTTONS = ['button-0', 'button-1', 'button-2'].map(urlOf)
/** 창이 뜨기 전에 받아 둘 그림. 크레파스는 그릴 때 받는다 */
export const FILES = [SKY, HILLS, SPARK, BACK, FRAME, ...BUTTONS, ...(Object.keys(TALL) as Prop[]).map(urlOf)]

/** 책상 위에 물건이 서는 높이 */
export const FLOOR = 612

export type Css = Partial<Record<'left' | 'top' | 'width' | 'height' | 'zIndex', number>>
export const box = (parent: Element, className: string, css: Css = {}, tag = 'div'): HTMLElement => {
  const el = document.createElement(tag)
  el.className = className
  for (const [name, value] of Object.entries(css)) el.style.setProperty(name === 'zIndex' ? 'z-index' : name, name === 'zIndex' ? String(value) : `${value}px`)
  parent.append(el)
  return el
}
export const picture = (parent: Element, src: string, css: Css, className = '') => {
  const image = box(parent, className, css, 'img') as HTMLImageElement
  image.alt = ''
  image.draggable = false
  image.src = src
  return image
}
/** 바닥(bottom)에 세운 물건 */
export const prop = (parent: Element, name: Prop, left: number, bottom: number, width: number, zIndex: number) =>
  picture(parent, urlOf(name), { left, top: Math.round(bottom - width * TALL[name]), width, zIndex }, 'kl-shade')

/** 움직이지 않는 선 그림. 아이가 넣은 글은 여기에 들어오지 않는다 */
export const lines = (parent: Element, className: string, css: Css, width: number, height: number, paths: [d: string, stroke: string, width: number, dash?: string][]) => {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
  svg.setAttribute('width', String(width))
  svg.setAttribute('height', String(height))
  svg.setAttribute('class', className)
  Object.assign(svg.style, { left: `${css.left ?? 0}px`, top: `${css.top ?? 0}px`, zIndex: String(css.zIndex ?? 0) })
  for (const [d, stroke, thick, dash] of paths) {
    const path = svg.appendChild(document.createElementNS(svg.namespaceURI!, 'path'))
    for (const [name, value] of Object.entries({ d, stroke, 'stroke-width': String(thick), 'stroke-linecap': 'round', fill: 'none', ...(dash && { 'stroke-dasharray': dash }) })) path.setAttribute(name, value)
  }
  parent.append(svg)
  return svg
}

/** 하늘과 언덕, 풀밭과 그 위의 물건 */
export function field(parent: Element) {
  picture(parent, SKY, { left: 0, top: 0, width: 1194, height: 834 }, 'kl-sky')
  picture(parent, HILLS, { left: -250, top: 300, width: 1694 })
  box(parent, 'kl-grass')
  prop(parent, 'tree', 990, 560, 176, 1)
  prop(parent, 'bush', -40, FLOOR, 190, 1)
  prop(parent, 'pot', 1000, 622, 96, 4)
  prop(parent, 'jar', 1092, 622, 72, 4)
}
export const desk = (parent: Element) => picture(parent, urlOf('desk'), { left: -23, top: 600, width: 1240, zIndex: 3 }, 'kl-desk')

/** 아이가 고른 친구. ratio는 그림의 높이 ÷ 너비 */
export type Mascot = { name: string; src: string; ratio: number }
/** 어떤 모양이든 책상 왼쪽 칸(너비 292, 높이 344) 안에 맞춰 오른쪽에 붙여 세운다 */
export const spotOf = ({ ratio }: Mascot) => {
  const w = Math.round(Math.min(292, 344 / ratio))
  return { w, h: Math.round(w * ratio), x: 374 - w - (w < 200 ? 14 : 0) }
}
const HOP_MS = 720
export function mascot(parent: Element, friend: Mascot) {
  const { w, h, x } = spotOf(friend)
  const button = box(parent, 'kl-friend', { left: x, top: 630 - h, width: w, height: h, zIndex: 5 }, 'button') as HTMLButtonElement
  button.type = 'button'
  button.setAttribute('aria-label', friend.name)
  picture(button, friend.src, {})
  for (const [dx, dy] of [[-130, -90], [0, -170], [130, -90], [-150, 20], [150, 20]]) {
    const star = box(button, 'kl-burst', {}, 'i')
    star.style.setProperty('--x', `${dx}px`)
    star.style.setProperty('--y', `${dy}px`)
  }
  /** 폴짝 뛴다 */
  const hop = () => {
    if (button.classList.contains('kl-hop')) return
    button.classList.add('kl-hop')
    setTimeout(() => button.classList.remove('kl-hop'), HOP_MS)
  }
  button.onclick = hop
  return { button, hop }
}

export type Words = readonly [first: string, strong: string]
/** 글과 단추. 얼마나 됐는지는 알 수 없으니 단추 다섯 개가 차례로 뛰기를 되풀이한다 */
export function loader(parent: Element) {
  box(parent, 'kl-card')
  const text = box(parent, 'kl-text')
  text.setAttribute('role', 'status')
  const row = box(parent, 'kl-row')
  lines(row, '', {}, 500, 80, [['M20 40H480', '#FFF6E2', 5, '16 13']])
  for (let i = 0; i < 5; i++) picture(row, BUTTONS[i % 3], { left: 42 + i * 90, top: 12, width: 56 }, 'kl-button').style.animationDelay = `${i * 0.16}s`
  return ([first, strong]: Words) => {
    const say = document.createElement('p')
    say.append(Object.assign(document.createElement('span'), { textContent: first }), ' ', Object.assign(document.createElement('b'), { textContent: strong }))
    text.replaceChildren(say)
  }
}

/** ms만큼 쉰다. 준비되거나 창을 닫으면(signal) 바로 깬다 */
export const rest = (ms: number, signal: AbortSignal) =>
  new Promise<void>((done) => {
    if (signal.aborted) return done()
    const wake = () => {
      clearTimeout(timer)
      signal.removeEventListener('abort', wake)
      done()
    }
    const timer = setTimeout(wake, ms)
    signal.addEventListener('abort', wake)
  })
