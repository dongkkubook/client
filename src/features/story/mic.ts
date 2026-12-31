// 말하기의 큰 마이크. 내 차례에서는 양옆의 하얀 점이 통통 튀며 기다리고, 말하는 중에는 그 점이 색깔 막대로 자라 목소리를 듣는 것처럼 오르내린다.
// 그림 한 장을 그대로 움직이면 점과 막대가 찌그러진다. 그래서 그림에서는 원반과 고리만 오려 쓰고, 점과 막대는 CSS로 그린다 (app/play.css의 .kid-mic*).
import { MIC } from './talk'
import type { Layer } from '../../screen-player/types'
import { BEAT, OUT } from '../../screen-player/motion'
import type { Item, View } from '../../screen-player/view'
import { BAR_MIN, BARS, barHeight, barLevel, EDGE, follow, levelAt, type Bar, type Spring } from './micBars'
import type { Voice } from '../../native/microphone'

/** 말하는 중(SCR-05B)의 마이크 그림 */
const TALKING_ART = 'p354f06250a'
/** 고리를 따로 움직이려고 같은 그림을 한 장 더 쓴다 */
export const micImages = (layers: Layer[]) => layers.flatMap((L) => (L.n === MIC && L.k ? [L.k] : []))

/** 원반의 가운데 x (큰 마이크 644×386 기준) */
const CENTER = 321.5
/** 고리를 오리는 바깥 반지름. 말하는 중의 그림은 막대까지 한 장이라, 넓게 오리면 옆 막대가 딸려 온다 */
const RING_EDGE = { turn: 191, talking: 164 }
/** 앞의 모습이 사라지는 시간(ms) */
const FADE = 200

/** 하얀 점: 가운데 x와, 마이크에서 몇 번째로 가까운지 */
export const DOTS = [
  { x: 10.5, far: 2 },
  { x: 50.75, far: 1 },
  { x: 91, far: 0 },
  { x: 553, far: 0 },
  { x: 592.75, far: 1 },
  { x: 632.75, far: 2 },
]
/** 마이크가 나타난 뒤 첫 점이 튀기까지, 바깥 점이 늦게 튀는 만큼(ms) */
const DOT_START = 500
const DOT_GAP = 150
/** 튀는 것은 한 박자의 앞쪽 절반 남짓에 끝나고, 나머지는 쉰다 */
const BOUNCE: Keyframe[] = [
  { transform: 'translateY(0px)', easing: OUT },
  { transform: 'translateY(-20px)', offset: 0.2, easing: 'cubic-bezier(.5,0,.8,.5)' },
  { transform: 'translateY(0px)', offset: 0.36, easing: 'ease-out' },
  { transform: 'translateY(-5px)', offset: 0.45, easing: 'ease-in' },
  { transform: 'translateY(0px)', offset: 0.54 },
  { transform: 'translateY(0px)' },
]

/** 말하는 중으로 바뀐 뒤 막대가 움직이기 시작할 때까지, 하얀 점이 막대로 커지는 시간(ms) */
const BAR_START = 200
const GROW = 320
/** 가장 큰 소리에서 고리와 원반이 커지는 만큼. 고리가 1.05를 넘으면 안쪽 막대에 닿는다 */
const RING_LOUD = 0.045
const DISC_LOUD = 0.014
/** 가려졌다 돌아와도 한 번에 이만큼(ms)만 흐른다 */
const MAX_STEP = 50

const put = (parent: HTMLElement, className: string, x = 0) => {
  const el = document.createElement('div')
  el.className = className
  if (x) el.style.left = `${x}px`
  parent.append(el)
  return el
}

/** 마이크의 한 모습. 원반과 고리를 놓고, 그 위에 점이나 막대를 얹는다 */
type Face = { box: HTMLElement; disc: HTMLElement; ring: HTMLElement }

function face(o: Item, L: Layer, disc: HTMLElement, ring: HTMLElement, edge: number): Face {
  const box = put(o.g, 'kid-mic')
  // 그림은 그림자까지라 마이크의 자리(b)보다 조금 왼쪽에서 시작한다
  const left = L.x - L.b![0]
  for (const el of [disc, ring]) {
    Object.assign(el.style, { left: `${left}px`, width: `${L.w}px` })
    el.style.setProperty('--cx', `${CENTER - left}px`)
  }
  disc.classList.add('kid-mic-disc')
  ring.classList.add('kid-mic-ring')
  ring.style.setProperty('--edge', `${edge}px`)
  box.append(disc, ring)
  return { box, disc, ring }
}

/** 내 차례: 하얀 점이 안쪽에서 바깥쪽으로 차례로 튀고, 고리가 숨 쉬듯 천천히 커졌다 작아진다 */
function wait({ box, ring }: Face, after: number) {
  for (const { x, far } of DOTS) put(box, 'kid-mic-dot', x - 10).animate(BOUNCE, { duration: BEAT, iterations: Infinity, delay: after + far * DOT_GAP })
  ring.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.04)' }], { duration: BEAT, iterations: Infinity, direction: 'alternate', easing: 'ease-in-out', delay: after })
}

/** 막대 하나. 높이를 바꾸지 않고 위아래 두 조각을 밀어, 둥근 끝이 찌그러지지 않고 배치도 다시 셈하지 않는다 */
function makeBar(box: HTMLElement, bar: Bar, level: number) {
  const el = put(box, 'kid-mic-bar', bar.x)
  el.style.setProperty('--paper', bar.color)
  const [up, down] = ['up', 'down'].map((side) => put(put(el, `kid-mic-half kid-mic-${side}`), ''))
  const spring: Spring = { at: level, v: 0 }
  const draw = () => {
    const height = barHeight(bar, spring.at)
    const half = ((height - EDGE) / 2).toFixed(2)
    up.style.transform = `translateY(-${half}px)`
    down.style.transform = `translateY(${half}px)`
    // 낮아질수록 끝이 둥글어지고 색종이가 옅어져, 조용할 때는 내 차례처럼 하얀 점이 된다
    const low = Math.min(1, Math.max(0, (65 - height) / (65 - BAR_MIN))).toFixed(2)
    el.style.setProperty('--r', `${10 + Number(low) * 5}px`)
    el.style.setProperty('--ink', String(1 - Number(low)))
  }
  draw()
  return { el, bar, spring, draw }
}

/** 말하는 중: 막대가 오르내리고 고리와 원반이 소리에 맞춰 살짝 커진다. dots는 내 차례에서 튀고 있던 점의 자리 */
function talk({ box, disc, ring }: Face, dots: { x: number; y: number }[], voice: Voice) {
  const bars = BARS.map((bar) => makeBar(box, bar, dots.length ? 0 : levelAt(bar, bar.rest)))
  if (dots.length) {
    ring.animate([{ opacity: 0 }, { opacity: 1 }], FADE)
    for (const { el, bar } of bars) {
      // 점이 떠 있던 자리에서 막대가 이어받는다. 마이크 바로 옆의 둘은 점이 없던 자리라 작은 데서 커진다
      const dot = dots.find(({ x }) => Math.abs(x - bar.x - 15) < 15)
      const from = dot ? `translate(${dot.x - bar.x - 15}px, ${dot.y}px) scale(${20 / 30})` : 'scale(0)'
      el.animate([{ transform: from }, { transform: 'none' }], { duration: GROW, easing: OUT })
    }
  }
  const loud: Spring = { at: 0, v: 0 }
  let last = 0
  let clock = -BAR_START
  const tick = (time: number) => {
    // 화면을 떠나 치워졌으면 멈춘다
    if (!box.isConnected) return
    requestAnimationFrame(tick)
    const dt = last ? Math.min(MAX_STEP, Math.max(0, time - last)) : 0
    last = time
    clock += dt
    if (clock < 0) return
    bars.forEach(({ spring, draw }, i) => {
      follow(spring, barLevel(voice, i, clock), dt)
      draw()
    })
    follow(loud, voice.level(clock), dt)
    ring.style.transform = `scale(${(1 + RING_LOUD * loud.at).toFixed(4)})`
    disc.style.transform = `scale(${(1 + DISC_LOUD * loud.at).toFixed(4)})`
  }
  requestAnimationFrame(tick)
}

/** 화면에 큰 마이크가 있으면 움직이는 마이크로 만든다. 이미 만든 것은 그대로 둔다 */
export function makeMic(view: View, voice: Voice) {
  const o = view.named(MIC)
  if (!o || o.change) return
  let now: Face | null = null
  const show = (L: Layer, disc: HTMLElement) => {
    const before = now
    const talking = L.k === TALKING_ART
    const dots = [...o.g.querySelectorAll<HTMLElement>('.kid-mic-dot')].map((el) => {
      const y = new DOMMatrixReadOnly(getComputedStyle(el).transform).m42
      el.remove()
      return { x: parseFloat(el.style.left) + 10, y }
    })
    now = face(o, L, disc, view.pic(L.k!), talking ? RING_EDGE.talking : RING_EDGE.turn)
    if (talking) talk(now, dots, voice)
    else wait(now, o.wait + DOT_START)
    // 원반은 두 모습이 같으므로 새 모습을 바로 얹고, 그 아래에서 앞의 모습만 사라지게 한다
    const gone = () => before?.box.remove()
    before?.box.animate([{ opacity: 1 }, { opacity: 0 }], { duration: FADE, fill: 'forwards' }).finished.then(gone, gone)
  }
  const [left, top, width, height] = o.L.b!
  Object.assign(o.g.style, { left: `${left}px`, top: `${top}px`, width: `${width}px`, height: `${height}px` })
  o.change = (L) => show(L, view.pic(L.k!))
  show(o.L, o.i)
}
