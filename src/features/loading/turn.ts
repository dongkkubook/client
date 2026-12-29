// 다 됐을 때 화면 전체가 책의 한 장이 되어 넘어간다. 앞면은 로딩창의 오른쪽 반, 뒷면은 다음 장면의 왼쪽 반이다.
import { clamp01, io } from '../../stages/math'
import { box } from './kit'

export const TURN_MS = 1150
/** 이만큼 넘기면 다음 장면의 조각이 일어서기 시작하고, 이만큼 넘기면 종이가 다 누웠다 */
export const RISE = 0.8
const FLAT = 0.92

/** 멈춘 사본. 움직이는 중인 것은 지금 자리에 세우고, done이면 다 움직인 자리에 세운다 */
export function snap(from: Element, done = false) {
  const copy = from.cloneNode(true) as HTMLElement
  const [olds, news] = [from, copy].map((one) => [one, ...one.querySelectorAll<HTMLElement>('*')] as HTMLElement[])
  olds.forEach((old, i) => {
    const one = news[i]
    if (!one.style) return
    if (!done && old.getAnimations?.().length) {
      const { transform, opacity, translate, rotate, scale, visibility } = getComputedStyle(old)
      Object.assign(one.style, { transform, opacity, translate, rotate, scale, visibility })
    }
    one.style.animation = 'none'
    if (old instanceof HTMLCanvasElement && old.width && old.height) (one as HTMLCanvasElement).getContext('2d')?.drawImage(old, 0, 0)
  })
  return copy
}

/** root 위에서 넘긴다. window는 로딩창의 그림이고 next는 다음 장면의 사본이다. 다음 장면은 root 뒤에 이미 떠 있다 */
export function turnPage(root: Element, window: HTMLElement, next: HTMLElement[], signal: AbortSignal) {
  const flip = box(root, 'kl-flip')
  const [right, left] = [box(flip, 'kl-shadow kl-right'), box(flip, 'kl-shadow kl-left')]
  const page = box(flip, 'kl-page')
  const side = (x: number, className: string, what: HTMLElement[]) => {
    const half = box(page, `kl-half ${className}`)
    box(half, 'kl-shift', { left: -x }).append(...what)
    return box(half, 'kl-shadow')
  }
  const [front, back] = [side(597, 'kl-front', [snap(window)]), side(0, 'kl-under', next)]
  // 남은 왼쪽 반은 종이가 덮을 때까지 그대로 있다
  window.style.clipPath = 'inset(0 50% 0 0)'
  const draw = (t: number) => {
    const angle = io(t) * 180
    page.style.transform = `rotateY(${-angle}deg)`
    front.style.opacity = String(0.34 * clamp01(angle / 90))
    back.style.opacity = String(0.34 * clamp01((180 - angle) / 90))
    right.style.opacity = String(0.4 * (1 - clamp01(angle / 100)))
    left.style.opacity = String(angle > 90 ? 0.4 * Math.sin(((angle - 90) / 90) * Math.PI) : 0)
  }
  draw(0)
  return new Promise<void>((done) => {
    const start = performance.now()
    const tick = (now: number) => {
      const t = clamp01((now - start) / TURN_MS)
      if (signal.aborted || t >= FLAT) return done()
      draw(t)
      requestAnimationFrame(tick)
    }
    requestAnimationFrame(tick)
  })
}
