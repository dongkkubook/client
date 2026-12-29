// 스케치북: 크레파스가 빈 종이에 그림을 한 획씩 그린다. 정해 둔 그림(pictures.json)을 앱의 그리기 엔진으로 칠한다.
import { PAPER, paintLine, type Command } from '../../drawing-engine'
import { box, crayonOf, field, FLOOR, picture, prop, rest, SPARK, TALL, urlOf, type Words } from './kit'
import drawings from './pictures.json'

/** 아이가 그린 것처럼 떨리는 선으로 된 그림 세 장: 집, 배, 로켓. 도화지의 그리기 명령 그대로다 */
const PICTURES = drawings as Stroke[][]
const CRAYONS = [...new Set(PICTURES.flat().map(({ color }) => color))].map(crayonOf)

const TALK: Words[] = [['이야기를', '만들고 있어요!'], ['그림을', '그리고 있어요!']]
/** 스케치북의 자리와, 그림에서 종이가 있는 곳의 비율(왼쪽, 위, 오른쪽, 아래) */
const NOTE = { x: 350, w: 620 }
const INSIDE = [0.0852, 0.1967, 0.9138, 0.8937]
const TOP = FLOOR - Math.round(NOTE.w * TALL.note)
const [LEFT, UP, RIGHT, DOWN] = INSIDE.map((v, i) => (i % 2 ? TOP + v * (FLOOR - TOP) : NOTE.x + v * NOTE.w))
/** 도화지와 같은 비율로 그리는 곳 */
const ART = { h: DOWN - UP - 30, top: 24 }
const ART_W = (ART.h * PAPER.w) / PAPER.h
const ART_X = (RIGHT - LEFT - ART_W) / 2

/** 한 장에서 선을 긋는 시간과, 다음 선으로 옮겨 가는 시간(ms). 그림이 자세해도 이 안에서 나눠 쓴다 */
const DRAW_MS = 9600
const MOVE_MS = 3600

type Stroke = Extract<Command, { type: 'stroke' }>
type Spot = [number, number]
/** 선 하나를 px 자리와, 자리마다 지나온 길이로 푼다 */
const measure = (command: Stroke) => {
  const spots = Array.from({ length: command.points.length / 2 }, (_, i): Spot => [command.points[i * 2] * PAPER.w, command.points[i * 2 + 1] * PAPER.h])
  const far = [0]
  for (let i = 1; i < spots.length; i++) far.push(far[i - 1] + Math.hypot(spots[i][0] - spots[i - 1][0], spots[i][1] - spots[i - 1][1]))
  return { command, spots, far, length: far.at(-1)! }
}

/** ms 동안 화면이 바뀔 때마다 0 → 1을 알린다. 가려졌다 돌아온 창에서 한꺼번에 지나가지 않는다 */
const tween = (ms: number, signal: AbortSignal, step: (u: number) => void) =>
  new Promise<void>((done) => {
    let t = 0
    let last = performance.now()
    const tick = (now: number) => {
      if (signal.aborted) return done()
      t += Math.min(60, Math.max(0, now - last))
      last = now
      step(Math.min(1, t / ms))
      if (t < ms) requestAnimationFrame(tick)
      else done()
    }
    requestAnimationFrame(tick)
  })

export function openSketch(parent: Element) {
  field(parent)
  prop(parent, 'note', NOTE.x, FLOOR, NOTE.w, 2)
  const sheet = box(parent, 'kl-sheet', { left: LEFT, top: UP, width: RIGHT - LEFT, height: DOWN - UP, zIndex: 4 })
  const art = box(sheet, 'kl-art', { left: ART_X, top: ART.top, width: ART_W, height: ART.h })
  const [done, live] = [0, 1].map(() => {
    const canvas = art.appendChild(document.createElement('canvas'))
    canvas.width = PAPER.w
    canvas.height = PAPER.h
    return canvas.getContext('2d')
  })
  const clear = (pen: CanvasRenderingContext2D | null) => pen?.clearRect(0, 0, PAPER.w, PAPER.h)
  prop(parent, 'rings', NOTE.x, FLOOR, NOTE.w, 5)
  const crayon = picture(parent, CRAYONS[0], { left: 0, top: 0, width: 46 }, 'kl-crayon')
  /** 크레파스의 끝을 도화지의 이 자리에 댄다. up은 종이에서 들린 정도 */
  const put = ([x, y]: Spot, up = 0) => {
    const k = ART_W / PAPER.w
    crayon.style.transform = `translate(${LEFT + ART_X + x * k - 23 + up * 10}px,${UP + ART.top + y * k - 3 - up * 16}px) rotate(217deg)`
  }

  /** 한 장을 그린다. 이야기가 준비되면 그리던 그대로 멈춘다 */
  const trace = async (commands: Stroke[], signal: AbortSignal) => {
    const strokes = commands.map(measure)
    const all = strokes.reduce((sum, { length }) => sum + length, 0)
    const lift = Math.min(230, MOVE_MS / strokes.length)
    let at = strokes[0].spots[0]
    crayon.src = crayonOf(strokes[0].command.color)
    put(at)
    crayon.style.opacity = '1'
    crayon.animate([{ opacity: 0, translate: '60px -70px' }, { opacity: 1, translate: '0 0' }], { duration: 380, easing: 'ease-out' })
    await rest(380, signal)
    for (const { command, spots, far, length } of strokes) {
      if (signal.aborted) break
      const [from, to] = [at, spots[0]]
      crayon.src = crayonOf(command.color)
      await tween(lift, signal, (u) => put([from[0] + (to[0] - from[0]) * u, from[1] + (to[1] - from[1]) * u], Math.sin(u * Math.PI)))
      await tween(Math.max(170, (length / all) * DRAW_MS), signal, (u) => {
        const n = Math.max(1, far.filter((one) => one <= length * u).length)
        clear(live)
        if (live) paintLine(live, { ...command, points: command.points.slice(0, n * 2) }, PAPER.w, PAPER.h)
        put(spots[n - 1])
      })
      if (signal.aborted) break
      clear(live)
      if (done) paintLine(done, command, PAPER.w, PAPER.h)
      at = spots.at(-1)!
    }
    crayon.animate([{ opacity: 1, translate: '0 0' }, { opacity: 0, translate: '60px -70px' }], { duration: 320, easing: 'ease-in' })
    crayon.style.opacity = '0'
  }

  return async (say: (words: Words) => void, signal: AbortSignal, hop: () => void) => {
    await rest(350, signal)
    for (let n = 0; !signal.aborted; n++) {
      say(TALK[n % TALK.length])
      await trace(PICTURES[n % PICTURES.length], signal)
      if (signal.aborted) return
      art.classList.add('kl-alive')
      hop()
      const stars = [[-6, 8, 52], [92, 2, 44], [96, 62, 36]].map(([x, y, w], i) => {
        const star = picture(art, SPARK, { width: w })
        Object.assign(star.style, { left: `${x}%`, top: `${y}%` })
        star.animate([{ opacity: 0, scale: 0.3 }, { opacity: 1, scale: 1.15, offset: 0.3 }, { opacity: 1, scale: 1, offset: 0.7 }, { opacity: 0, scale: 0.6 }], { duration: 1300, delay: i * 110, fill: 'both' })
        return star
      })
      await rest(2300, signal)
      stars.forEach((star) => star.remove())
      if (signal.aborted) return
      art.classList.remove('kl-alive')
      // 종이는 그대로 두고 다 그린 그림만 스르르 사라진다
      const out = art.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 800, easing: 'ease-in-out', fill: 'forwards' })
      await rest(800, signal)
      if (!signal.aborted) [done, live].forEach(clear)
      out.cancel()
      await rest(250, signal)
    }
  }
}
export const SKETCH_FILES = [...CRAYONS, urlOf('note')]
