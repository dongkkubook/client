// 책 수레: 마스코트가 밧줄로 수레를 끌어 책장에서 고른 책을 가져온다.
import { box, desk, field, lines, picture, prop, rest, SPARK, spotOf, type Mascot, type Words } from './kit'

const TALK: Words[] = [['책을', '가져오고 있어요!'], ['조금만', '기다려요!']]
/** 수레가 다 온 때(s). 이때부터 별이 반짝인다 */
const PULLED = 3.4

/** cover는 고른 책의 표지다. 책장에서 보던 그대로 싣는다 */
export function openCart(parent: Element, friend: Mascot, cover?: Element) {
  field(parent)
  // 밧줄은 마스코트의 손 높이에서 수레의 손잡이까지다
  const hand = 630 - Math.min(130, spotOf(friend).h * 0.42)
  const rope = `M0 ${hand}Q120 ${Math.max(hand, 580)} 254 562`
  lines(parent, 'kl-rope', { left: 296, zIndex: 3 }, 254, 834, [[rope, '#FFF6E2', 15], [rope, '#946640', 8]])
  const cart = box(parent, 'kl-cart')
  if (cover) box(cart, 'kl-cargo', { left: 590, top: 232, width: 320, height: 313, zIndex: 1 }).append(cover.cloneNode(true))
  prop(cart, 'cart', 536, 626, 410, 2)
  ;[[560, 226, 56], [912, 250, 46], [930, 420, 36]].forEach(([left, top, width], i) => {
    picture(cart, SPARK, { left, top, width, zIndex: 3 }, 'kl-twinkle').style.animationDelay = `${PULLED + i * 0.4}s`
  })
  desk(parent)
  return async (say: (words: Words) => void, signal: AbortSignal) => {
    for (let n = 0; !signal.aborted; n++) {
      say(TALK[n % TALK.length])
      await rest(6000, signal)
    }
  }
}
