// 책 붙이기: 빨랫줄에 걸린 색종이 조각을 한 조각씩 펼친 책에 붙이고, 다 붙이면 책장을 넘긴다.
import { box, desk, field, FLOOR, lines, picture, prop, rest, tallOf, urlOf, type Prop, type Words } from './kit'

const TALK: Words[] = [['이야기를', '만들고 있어요!'], ['책에', '붙이고 있어요!']]
/** 조각마다 책 안의 자리: 가운데 x, 바닥 y, 너비 */
type Piece = [name: Prop, x: number, y: number, w: number]
const PAGES: Piece[][] = [
  [['tree', 134, 298, 146], ['cloud', 232, 112, 132], ['house', 436, 300, 190], ['tulip', 562, 302, 72]],
  [['light', 146, 300, 174], ['cloud', 534, 104, 100], ['boat', 458, 306, 196], ['butterfly', 262, 238, 88]],
  [['tent', 150, 302, 196], ['star', 258, 122, 88], ['rocket', 430, 298, 158], ['bush', 540, 308, 130]],
]
/** 사라질 때 접히지 않고 떠오르는 조각 */
const FLOATS: Prop[] = ['cloud', 'star', 'butterfly']
/** 책의 왼쪽 위 자리와, 조각의 자리에 곱하는 크기 */
const BOOK = { x: 328, y: 222, size: 1.03 }
/** 빨랫줄. 화면 왼쪽 끝에서 오른쪽 끝까지 한 줄이다 */
const LINE = 'M-12 46Q597 166 1206 46'
const lineAt = (x: number) => {
  const u = (x + 12) / 1218
  return 46 + 240 * u * (1 - u)
}
const HANGS = [340, 530, 720, 910]
const PINS: Prop[] = ['pin-yellow', 'pin-red', 'pin-blue']

type Hung = { el: HTMLElement; pin: HTMLElement; dx: number; dy: number; s: number; floats: boolean }
const place = ({ dx, dy, s }: Hung, turn = 0) => `translate(${dx}px,${dy}px) rotate(${turn}deg) scale(${s})`

function hang(parent: Element, [name, px, py, pw]: Piece, i: number): Hung {
  const w = pw * BOOK.size
  const h = w * tallOf(name)
  const [x, y] = [BOOK.x + px * BOOK.size, BOOK.y + py]
  const el = box(parent, 'kl-piece kl-hang', { left: x - w / 2, top: y - h, width: w, height: h, zIndex: 6 })
  picture(el, urlOf(name), {})
  const [hx, hy, s] = [HANGS[i], lineAt(HANGS[i]), Math.min(0.78, 104 / h)]
  const pin = picture(parent, urlOf(PINS[i % 3]), { left: hx - 13, top: hy - 24, width: 26, zIndex: 7 }, 'kl-shade')
  const one = { el, pin, dx: hx - x, dy: hy + h * s - 4 - y, s, floats: FLOATS.includes(name) }
  el.style.transform = place(one)
  for (const each of [el, pin]) each.animate([{ opacity: 0, translate: '0 -60px' }, { opacity: 1, translate: '0 0' }], { duration: 420, delay: i * 90, easing: 'ease-out', fill: 'backwards' })
  return one
}
/** 휘어 날아와 꾹 눌렸다가 선다 */
function stick(one: Hung) {
  const { el, pin, dx, dy, s } = one
  el.classList.remove('kl-hang')
  el.style.transform = ''
  pin.animate([{ rotate: '0deg' }, { rotate: '14deg' }, { rotate: '0deg' }], { duration: 360 })
  el.animate([
    { transform: place(one) },
    { transform: place({ ...one, dx: dx * 0.45, dy: dy * 0.6 - 46, s: (1 + s) / 2 + 0.08 }, dx > 0 ? 7 : -7), offset: 0.45 },
    { transform: 'none', offset: 0.74 }, { transform: 'scale(1.09,.88)', offset: 0.84 }, { transform: 'scale(.98,1.04)', offset: 0.93 }, { transform: 'none' },
  ], { duration: STICK_MS, easing: 'cubic-bezier(.35,.1,.3,1)' })
}
const STICK_MS = 900
const TURN_MS = 1100

/** 넘어가는 종이. 책 그림에서 오른쪽 쪽과 왼쪽 쪽을 그대로 오려 앞뒤로 쓴다 */
function paper(parent: Element) {
  const spread = box(parent, 'kl-spread')
  const [left, right] = [41, 333].map((x) => box(spread, 'kl-spread-shade', { left: x }))
  const leaf = box(spread, 'kl-leaf')
  const [front, back] = [-333, -41].map((x) => {
    const side = box(leaf, 'kl-side')
    Object.assign(side.style, { backgroundImage: `url(${urlOf('book')})`, backgroundPosition: `${x}px -38px` })
    return box(side, 'kl-side-shade')
  })
  return () => {
    const timing = { duration: TURN_MS, easing: 'cubic-bezier(.45,.05,.35,1)' }
    front.animate([{ opacity: 0 }, { opacity: 0.3, offset: 0.5 }, { opacity: 0.3 }], timing)
    back.animate([{ opacity: 0.3 }, { opacity: 0.3, offset: 0.5 }, { opacity: 0 }], timing)
    right.animate([{ opacity: 0 }, { opacity: 0.5, offset: 0.2 }, { opacity: 0, offset: 0.6 }, { opacity: 0 }], timing)
    left.animate([{ opacity: 0 }, { opacity: 0, offset: 0.45 }, { opacity: 0.5, offset: 0.8 }, { opacity: 0 }], timing)
    // 넘기는 동안에만 보인다. 평소의 책은 뒤의 그림이다
    leaf.animate([{ visibility: 'visible', transform: 'rotateY(0)' }, { visibility: 'visible', transform: 'rotateY(-180deg)' }], timing)
  }
}

export function openBook(parent: Element) {
  field(parent)
  lines(parent, 'kl-line', { zIndex: 1 }, 1194, 834, [[LINE, '#946640', 7], [LINE, '#FFF6E2', 2, '7 7']])
  prop(parent, 'book', BOOK.x, FLOOR, 660, 2)
  const turn = paper(parent)
  desk(parent)
  return async (say: (words: Words) => void, signal: AbortSignal) => {
    for (let n = 0; !signal.aborted; n++) {
      say(TALK[n % TALK.length])
      const pieces = PAGES[n % PAGES.length].map((piece, i) => hang(parent, piece, i))
      await rest(900, signal)
      for (const one of pieces) {
        if (signal.aborted) return
        stick(one)
        await rest(STICK_MS, signal)
        one.el.style.zIndex = '4'
        await rest(350, signal)
      }
      await rest(1700, signal)
      if (signal.aborted) return
      pieces.forEach(({ el, pin, floats }, i) => {
        el.animate(floats ? [{ transform: 'none', opacity: 1 }, { transform: 'translateY(-40px)', opacity: 0 }] : [{ transform: 'none' }, { transform: 'scaleY(0)' }], { duration: 320, delay: i * 60, easing: 'ease-in', fill: 'forwards' })
        pin.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 300, fill: 'forwards' })
      })
      await rest(560, signal)
      if (signal.aborted) return
      turn()
      await rest(TURN_MS, signal)
      for (const { el, pin } of pieces) {
        el.remove()
        pin.remove()
      }
    }
  }
}
