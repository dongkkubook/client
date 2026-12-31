// 움직임 도구. 층마다 겉(g)은 나타나는 움직임, 속(i)은 가만히 있을 때의 움직임을 맡아 서로 부딪히지 않는다.
import { fold } from '../stages/math'
import { calm } from './calm'

/** 무대 크기 (Figma 화면 크기) */
export const W = 1194
export const H = 834

/** 한 번 넘어갔다 돌아오는 용수철을 CSS linear()로 옮긴다 */
const spring = (d: number, w: number, n = 48) => {
  const at = (t: number) => 1 - Math.exp(-d * t) * (Math.cos(w * t) + (d / w) * Math.sin(w * t)) * (1 - t ** 4)
  return `linear(${Array.from({ length: n + 1 }, (_, i) => at(i / n).toFixed(4)).join(',')})`
}
export const SPRING = spring(5, 9.6)
const SOFT = spring(6.5, 7)
/** 발끝을 축으로 일어서는 모습. 조각이 일어서는 것(fold)과 같은 움직임이다 */
export const STAND: Keyframe[] = [0, 0.15, 0.3, 0.45, 0.6, 0.8, 1].map((u) => ({ offset: u, opacity: u ? 1 : 0, transform: fold(u) }))
export const OUT = 'cubic-bezier(.22,.8,.3,1)'

/** 가만히 있을 때의 한 박자(ms) */
export const BEAT = 1600

export type Movable = { g: HTMLElement; i: HTMLElement }

/** 층 하나가 켜 둔 움직임을 모아 두었다가 떠날 때 치운다 */
export class Motion {
  private once: Animation[] = []
  private loops: Animation[] = []

  /** 한 번 하는 움직임 */
  play(el: Element, keyframes: Keyframe[], duration: number, delay = 0, easing = OUT) {
    const a = el.animate(keyframes, { duration, delay, easing, fill: 'both' })
    if (calm) a.finish()
    this.once.push(a)
  }

  /** 되풀이하는 움직임. 언제 시작했든 같은 시계에 맞춰, 화면이 바뀌어도 박자가 이어진다. shift(ms)만큼 어긋나게 할 수 있다 */
  private loop(el: Element, keyframes: Keyframe[], duration: number, direction: PlaybackDirection = 'alternate', shift = 0) {
    if (calm) return
    const a = el.animate(keyframes, { duration, iterations: Infinity, direction, easing: 'ease-in-out' })
    a.startTime = -shift
    this.loops.push(a)
  }

  /** 튕기며 커진다 */
  pop({ g }: Movable, delay: number) {
    this.play(g, [{ transform: 'scale(.6)' }, { transform: 'scale(1)' }], 560, delay, SPRING)
    this.play(g, [{ opacity: 0 }, { opacity: 1 }], 60, delay, 'linear')
  }

  /** 아래에서 올라온다 */
  rise({ g }: Movable, delay: number) {
    this.play(g, [{ transform: 'translateY(44px)' }, { transform: 'none' }], 560, delay, SOFT)
    this.play(g, [{ opacity: 0 }, { opacity: 1 }], 160, delay, 'linear')
  }

  /** 위에서 내려온다 */
  drop({ g }: Movable, delay: number) {
    this.play(g, [{ transform: 'translateY(-150px)' }, { transform: 'none' }], 450, delay, 'cubic-bezier(.3,1.35,.5,1)')
    this.play(g, [{ opacity: 0 }, { opacity: 1 }], 120, delay, 'linear')
  }

  fade({ g }: Movable, delay: number) {
    this.play(g, [{ opacity: 0 }, { opacity: 1 }], 220, delay, 'linear')
  }

  /** 발치를 축으로 천천히 흔들린다 */
  sway({ i }: Movable) {
    i.style.transformOrigin = '50% 96%'
    this.loop(i, [{ transform: 'rotate(-1.3deg)' }, { transform: 'rotate(1.3deg)' }], BEAT)
  }

  /** 다른 움직임이 끝나는 때(delay)부터 흔들린다. 똑바로 선 데서 시작해 덜컥 기울지 않는다 */
  swayAfter({ i }: Movable, delay: number) {
    if (calm) return
    i.style.transformOrigin = '50% 96%'
    this.loops.push(i.animate([{ transform: 'rotate(-1.3deg)' }, { transform: 'rotate(1.3deg)' }], { duration: BEAT, iterations: Infinity, iterationStart: 0.5, direction: 'alternate', easing: 'ease-in-out', delay }))
  }

  /** 숨 쉬듯 커졌다 작아진다 */
  pulse({ i }: Movable) {
    this.loop(i, [{ transform: 'none' }, { transform: 'scale(1.05)' }], BEAT / 2)
  }

  /** 손가락이 톡톡 누르듯 움직인다 */
  nudge({ i }: Movable) {
    const rest = { transform: 'none' }
    this.loop(i, [rest, { ...rest, offset: 0.45 }, { transform: 'translate(-7px,-9px) scale(.9)', offset: 0.6 }, { ...rest, offset: 0.8 }, rest], BEAT, 'normal')
  }

  /** 별처럼 반짝인다. 자리를 옮기는 translate와 따로 움직인다 */
  twinkle(el: Element, duration = BEAT / 4, shift = 0) {
    this.loop(el, [{ scale: 0.92, rotate: '-9deg' }, { scale: 1.16, rotate: '9deg' }], duration, 'alternate', shift)
  }

  /** 자리를 옮긴다. 작아지며 사라졌다가 다음 자리에서 은은하게 피어난다. 함께 부른 것은 같은 때에 옮긴다. 처음 자리에는 delay만큼 더 머문다 */
  wander(el: Element, spots: [number, number][], hold: number, delay: number) {
    if (calm) return
    const [out, into] = [500, 700]
    const total = hold * spots.length
    const at = ([x, y]: [number, number], ms: number, seen: boolean, easing = 'linear') =>
      ({ translate: `${x}px ${y}px`, opacity: seen ? 1 : 0, transform: `scale(${seen ? 1 : 0.7})`, offset: ms / total, easing })
    const frames = spots.flatMap((spot, n) => {
      const next = spots[(n + 1) % spots.length]
      const end = hold * (n + 1)
      // 안 보이는 순간에 자리를 옮긴다
      return [at(spot, end - into - out, true, 'ease-in-out'), at(spot, end - into, false), at(next, end - into, false, 'ease-in-out'), at(next, end, true)]
    })
    this.loops.push(el.animate([at(spots[0], 0, true), ...frames], { duration: total, iterations: Infinity, delay }))
  }

  /** 되풀이를 그 모습 그대로 멈췄다가, 멈춘 데서 다시 잇는다 */
  hold(on: boolean) {
    this.loops.forEach((a) => (on ? a.pause() : a.play()))
  }

  /** 되풀이만 멈춘다. 나타난 모습은 남는다 */
  quiet() {
    this.loops.forEach((a) => a.cancel())
    this.loops = []
  }

  stop() {
    this.quiet()
    this.once.forEach((a) => a.cancel())
    this.once = []
  }
}
