// 책장처럼 넘기기: 화면의 오른쪽 반이 한 장이 되어 넘어간다. 앞면은 앞 화면, 뒷면은 새 화면의 왼쪽 반이다. 모양은 app/play.css의 .kid-turn이 정한다.
export const TURN_MS = 1150
/** 이만큼(ms) 넘어가면 새 무대의 조각이 일어서기 시작한다 */
export const TURN_RISE = TURN_MS * 0.8

/** 멈춘 사본. 움직이는 중인 것은 지금 모습으로 세운다 */
function snap(from: HTMLElement) {
  const copy = from.cloneNode(true) as HTMLElement
  const [olds, news] = [from, copy].map((one) => [one, ...one.querySelectorAll<HTMLElement>('*')])
  olds.forEach((old, i) => {
    if (old.getAnimations().length) {
      const { transform, opacity, translate, rotate, scale } = getComputedStyle(old)
      Object.assign(news[i].style, { transform, opacity, translate, rotate, scale })
    }
    news[i].style.animation = 'none'
    news[i].style.transition = 'none'
    if (old instanceof HTMLCanvasElement && old.width && old.height) (news[i] as HTMLCanvasElement).getContext('2d')?.drawImage(old, 0, 0)
  })
  return copy
}

/** 새 화면(next)을 앞 화면(before)의 책장으로 덮고 넘긴다. 다 넘어가면 치운다. 틀(frame)은 넘어가지 않고 그대로 있다 */
export function turnPage(before: HTMLElement, next: HTMLElement, frame?: HTMLElement) {
  const box = (parent: HTMLElement, className: string, ...inside: HTMLElement[]) => {
    const el = Object.assign(document.createElement('div'), { className })
    el.append(...inside)
    parent.append(el)
    return el
  }
  const [old, back, edge] = [snap(before), snap(next), frame && snap(frame)]
  const root = document.createElement('div')
  root.className = 'kid-turn'
  box(root, 'kid-turn-stay', old.cloneNode(true) as HTMLElement)
  const [right, left] = ['kid-turn-right', 'kid-turn-left'].map((side) => box(root, `kid-turn-shade ${side}`))
  const page = box(root, 'kid-turn-page')
  const [front, under] = [box(page, 'kid-turn-front', old), box(page, 'kid-turn-under', back)].map((half) => box(half, 'kid-turn-shade'))
  if (edge) root.append(edge)
  next.append(root)
  const turn = (el: Element, frames: Keyframe[]) => el.animate(frames, { duration: TURN_MS, easing: 'cubic-bezier(.65,0,.35,1)', fill: 'forwards' })
  turn(front, [{ opacity: 0 }, { opacity: 0.34, offset: 0.5 }, { opacity: 0.34 }])
  turn(under, [{ opacity: 0.34 }, { opacity: 0.34, offset: 0.5 }, { opacity: 0 }])
  turn(right, [{ opacity: 0.4 }, { opacity: 0, offset: 0.55 }, { opacity: 0 }])
  turn(left, [{ opacity: 0 }, { opacity: 0, offset: 0.5 }, { opacity: 0.4, offset: 0.75 }, { opacity: 0 }])
  // 종이가 눕자마자 치운다. 끝까지 덮고 있으면 일어서는 조각의 왼쪽 반이 가린다
  turn(page, [{ transform: 'none' }, { transform: 'rotateY(-180deg)' }])
  setTimeout(() => root.remove(), TURN_MS * 0.92)
}
