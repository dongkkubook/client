// 오리기(SCR-24): 가위가 아이 그림의 바깥 선을 따라 한 바퀴 돌며 오리고, 다 오리면 친구가 톡 하고 나와 다음 화면(SCR-25)의 자리로 간다.
// Figma는 용 그림 하나로 그린 세 장이라, 길과 종이와 친구는 아이가 그린 것(friendArt.ts)으로 그린다.
import { PAPER, replay } from '../../../../drawing-engine'
import { io as ease, mix, seg } from '../../../../stages/math'
import type { ScreenDef } from '../../data/types'
import { calm } from '../calm'
import { sheet } from '../cutout'
import type { MadeFriend } from '../friendArt'
import { H, W } from '../motion'
import { evenly, type Spot } from '../outline'
import type { View } from '../view'

/** 그리던 화면 위에 나타나는 시간(ms) */
export const CUT_FADE = 120
/** 시간표(ms). 들어온 때가 0이고, pop부터는 다 오린 때가 0이다 */
const TIME = {
  /** 그리던 큰 종이가 오리는 종이로 줄어든다 / 점선이 나타난다 / 가위가 들어온다 / 가위가 한 바퀴 돈다 */
  shrink: [CUT_FADE, 600], line: [380, 640], come: [420, 900], cut: [900, 3500],
  /** 친구가 튀어 오른다 / 가위가 물러난다 / 종이가 떨어져 나간다 / 친구가 다음 화면의 자리로 간다 */
  pop: [0, 460], rest: [0, 460], drop: [500, 930], glide: [500, 980], end: 1000,
} as const
const DONE = TIME.cut[1]
/** 가위를 벌렸다 다무는 시간의 반 */
const SNIP = 150
/** 움직이는 동안 화면을 누르면 이만큼 빨라진다 */
const HURRY = 3.2

/** 오리는 종이의 자리와, 도화지(폭 932)에서 줄어든 비율 */
const SHEET = { x: 217, y: 172, w: 760, h: 558 }
const K = SHEET.w / PAPER.w
/** 종이를 화면보다 이만큼 촘촘하게 그린다 */
const PX = 1.5
/** 도화지 그림(p56b4ae4120)에서 그림자를 뺀 종이의 자리(px) */
const PLAIN = [22, 12, 1864, 1368] as const

/** 가위 그림에서 축의 자리와 날이 향하는 방향(도) */
const BLADES = { open: { pivot: [155.8, 131.8], dir: 165.4 }, shut: { pivot: [147.8, 107.7], dir: -3.5 }, rest: { pivot: [73.7, 89.7], dir: 101.3 } }
/** 오릴 때 가위의 크기, 축에서 오리는 점까지의 거리 */
const SCALE = 0.9
const REACH = 104

const COUNT = 240
/** 가위가 종이 밖으로 나가지 않게 남기는 폭 */
const MARGIN = 5
const clamp = (v: number, min: number, size: number) => Math.min(min + size - MARGIN, Math.max(min + MARGIN, v))

/** 오린 종이의 바깥 선을 무대의 길로 옮긴다. 도화지 끝까지 찬 그림은 종이의 가장자리를 따라 오린다 */
export function pathOf({ cut: { joined, scale, pad } }: Pick<MadeFriend, 'cut'>): Spot[] {
  const { x, y, edge } = joined!
  return evenly(edge, COUNT).map(([ix, iy]) => [clamp(SHEET.x + (x + (ix - pad) / scale) * K, SHEET.x, SHEET.w), clamp(SHEET.y + (y + (iy - pad) / scale) * K, SHEET.y, SHEET.h)])
}

/** 길의 점마다 가위가 향하는 방향(라디안). 한 바퀴 도는 동안 값이 튀지 않고, 급하게 꺾이는 곳에서도 홱 돌지 않는다 */
export function headingOf(path: Spot[]): number[] {
  const n = path.length
  const at = (i: number) => path[((i % n) + n) % n]
  const turns = path.map((_, i) => Math.atan2(at(i + 7)[1] - at(i - 4)[1], at(i + 7)[0] - at(i - 4)[0]))
  for (let i = 1; i < n; i++) turns[i] -= Math.round((turns[i] - turns[i - 1]) / (Math.PI * 2)) * Math.PI * 2
  // 시계 방향으로 한 바퀴라, 끝은 처음보다 2π 크다
  const around = (i: number) => turns[((i % n) + n) % n] + Math.floor(i / n) * Math.PI * 2
  return Array.from({ length: n + 1 }, (_, i) => Array.from({ length: 17 }, (_, k) => around(i + k - 8)).reduce((a, b) => a + b) / 17)
}

/** 점 사이를 부드럽게 잇는 닫힌 선 */
function lineOf(path: Spot[]) {
  const mid = (i: number) => [0, 1].map((axis) => ((path[i][axis] + path[(i + 1) % path.length][axis]) / 2).toFixed(1)).join(' ')
  return `M${mid(path.length - 1)}${path.map((p, i) => `Q${p[0].toFixed(1)} ${p[1].toFixed(1)} ${mid(i)}`).join('')}Z`
}

const out = (t: number) => 1 - (1 - t) ** 3
/** 0 → 1 → 0 */
const bump = (t: number, from: number, to: number) => Math.sin(seg(t, from, to) * Math.PI)

/** 오리기를 보여 주고 다 끝나면 done을 부른다. 그때까지 부를 수 있는 hurry를 돌려준다 */
export function openCut(view: View, def: ScreenDef, made: MadeFriend, done: () => void): () => void {
  const layer = (id: string) => def.layers.find((L) => L.id === id || L.n === id)!
  const [back, frame, title, doneTitle, friend] = ['상자 바탕', '배경', '안내 띠', 'cut:done', '살아난 그림'].map((id) => view.make(layer(id)))
  const [open, shut, rest] = (['open', 'shut', 'rest'] as const).map((id) => {
    const { g, L } = view.make({ ...layer(`cut:${id}`), x: 0, y: 0 })
    g.style.transformOrigin = BLADES[id].pivot.map((v) => `${v}px`).join(' ')
    return { g, L, ...BLADES[id] }
  })

  // ---- 종이: 도화지 위에 그린 것을 그대로 옮긴다 ----
  const page = document.createElement('div')
  page.className = 'kid-story-fill'
  page.style.transformOrigin = `${SHEET.x + SHEET.w / 2}px ${SHEET.y + SHEET.h / 2}px`
  const plain = sheet(SHEET.w * PX, SHEET.h * PX)
  const drawn = sheet(SHEET.w * PX, SHEET.h * PX)
  const { cut } = made
  /** 종이에서 오려 낼 그림의 자리 */
  const inside = { x: SHEET.x + (cut.joined!.x - cut.pad / cut.scale) * K, y: SHEET.y + (cut.joined!.y - cut.pad / cut.scale) * K, w: (cut.image.width / cut.scale) * K, h: (cut.image.height / cut.scale) * K }
  if (plain && drawn) {
    const { width, height } = plain.canvas
    replay(drawn.pen, made.commands, width, height)
    plain.pen.drawImage(view.pic(layer('cut:paper').k!), ...PLAIN, 0, 0, width, height)
    plain.pen.drawImage(drawn.canvas, 0, 0)
    plain.canvas.className = 'kid-item'
    Object.assign(plain.canvas.style, { left: `${SHEET.x}px`, top: `${SHEET.y}px`, width: `${SHEET.w}px`, height: `${SHEET.h}px` })
    page.append(plain.canvas)
  }
  /** 다 오리면 종이에 구멍이 난다 */
  const hole = () => {
    if (!plain) return
    plain.pen.globalCompositeOperation = 'destination-out'
    plain.pen.drawImage(cut.joined!.paper, (inside.x - SHEET.x) * PX, (inside.y - SHEET.y) * PX, inside.w * PX, inside.h * PX)
  }
  const path = pathOf(made)
  const heading = headingOf(path)
  const lines = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
  lines.setAttribute('viewBox', `0 0 ${W} ${H}`)
  lines.setAttribute('class', 'kid-cut-line')
  lines.innerHTML = `<path d="${lineOf(path)}"/><path d="${lineOf(path)}" pathLength="1"/>`
  const trail = lines.lastElementChild as SVGPathElement
  page.append(frame.g, lines)
  view.root.append(back.g, title.g, doneTitle.g, page, friend.g, open.g, shut.g, rest.g)

  // ---- t(ms)일 때의 모습 ----
  const show = (el: HTMLElement | SVGElement, opacity: number) => { el.style.opacity = opacity.toFixed(3) }
  const [cx, cy] = [friend.L.x + friend.L.w / 2, friend.L.y + friend.L.h / 2]
  const from = { x: inside.x + inside.w / 2 - cx, y: inside.y + inside.h / 2 - cy, s: inside.w / friend.L.w }
  const draw = (t: number) => {
    const after = t - DONE
    const popped = after >= 0
    const u = 1 - out(seg(t, ...TIME.shrink))
    const fall = seg(after, ...TIME.drop) ** 2
    page.style.transform = `translateY(${8.5 * u + 110 * fall}px) rotate(${3 * fall}deg) scale(${1 + (1 / K - 1) * u})`
    show(page, 1 - seg(after, mix(...TIME.drop, 0.35), TIME.drop[1]))
    show(title.g, 1 - seg(after, 0, 140))
    show(doneTitle.g, seg(after, 120, 220))
    doneTitle.g.style.transform = `scale(${mix(0.86, 1, out(seg(after, 120, 420))) + 0.015 * bump(after, 120, 420)})`

    // 가위는 오리는 점 뒤에 축을 두고 길을 따라간다. 처음과 끝만 살짝 천천히
    const linear = seg(t, ...TIME.cut)
    const p = mix(linear, linear * linear * (3 - 2 * linear), 0.5)
    show(lines, popped ? 0 : seg(t, ...TIME.line))
    trail.style.strokeDashoffset = String(1 - p)
    const i = Math.min(COUNT - 1, Math.floor(p * COUNT))
    const f = p * COUNT - i
    const next = path[(i + 1) % COUNT]
    const angle = mix(heading[i], heading[i + 1], f)
    const come = 1 - out(seg(t, ...TIME.come))
    const x = mix(path[i][0], next[0], f) - Math.cos(angle) * REACH + come * 560
    const y = mix(path[i][1], next[1], f) - Math.sin(angle) * REACH + come * 150
    const snip = Math.floor(Math.max(0, t - TIME.come[0]) / SNIP) % 2 === 0
    const degrees = (angle * 180) / Math.PI
    for (const [blade, on] of [[open, snip], [shut, !snip]] as const) {
      show(blade.g, !popped && t >= TIME.come[0] && on ? 1 : 0)
      blade.g.style.transform = `translate(${x - blade.pivot[0]}px,${y - blade.pivot[1]}px) rotate(${degrees - blade.dir}deg) scale(${SCALE})`
    }
    // 다 오리면 가위가 가까운 쪽으로 돌아 옆자리에 눕는다
    const lie = ease(seg(after, ...TIME.rest))
    const turn = ((((degrees - rest.dir) % 360) + 540) % 360) - 180
    const bed = layer('cut:rest')
    show(rest.g, popped ? 1 - seg(after, ...TIME.drop) : 0)
    rest.g.style.transform = `translate(${mix(x - rest.pivot[0], bed.x, lie)}px,${mix(y - rest.pivot[1], bed.y, lie) - 60 * bump(after, ...TIME.rest)}px) rotate(${mix(turn, 0, lie)}deg) scale(${mix(1.35, 1, lie)})`

    // 친구: 종이에서 톡 튀어나와 다음 화면의 자리로 간다
    const glide = ease(seg(after, ...TIME.glide))
    const hop = bump(after, ...TIME.pop)
    const land = 0.05 * bump(after, TIME.pop[1] - 40, TIME.pop[1] + 150)
    const s = mix(from.s * mix(1, 1.046, out(seg(after, 0, 300))), 1, glide) * (1 + hop * 0.1)
    show(friend.g, popped ? 1 : 0)
    friend.g.style.transform = `translate(${mix(from.x, 0, glide)}px,${mix(from.y, 0, glide) - hop * 46}px) rotate(${-4 * hop}deg) scale(${s * (1 + land)},${s * (1 - land)})`
  }

  // ---- 재생 ----
  let t = 0
  let rate = 1
  let last = performance.now()
  let frameId = 0
  let timer: ReturnType<typeof setTimeout> | undefined
  const finish = () => {
    // 다음 화면은 바탕과 친구를 그대로 이어 쓴다
    view.root.replaceChildren(back.g, friend.g)
    for (const name of ['transform', 'opacity']) friend.g.style.removeProperty(name)
    view.items = [back, friend]
    friend.m.sway(friend)
    done()
  }
  const tick = (now: number) => {
    // 가려졌다 돌아온 창에서 한꺼번에 지나가지 않게 한다
    const was = t
    t += Math.min(now - last, 100) * (t < DONE ? rate : 1)
    last = now
    if (was < DONE && t >= DONE) hole()
    if (t >= DONE + TIME.end) return finish()
    draw(t)
    frameId = requestAnimationFrame(tick)
  }
  if (calm) {
    // 움직임 줄이기: 톡 나온 모습만 보여 주고 넘어간다
    hole()
    draw(DONE + TIME.drop[0])
    timer = setTimeout(finish, TIME.end)
  } else {
    draw(t)
    frameId = requestAnimationFrame(tick)
  }
  view.onDestroy.push(() => {
    cancelAnimationFrame(frameId)
    clearTimeout(timer)
  })
  // "다 했어요!"를 두 번 톡톡 누른 것에 빨라지지 않게, 가위가 들어온 뒤부터 듣는다
  return () => { if (t >= TIME.come[0]) rate = HURRY }
}

/** 오려 낸 뒤: 빛줄기가 돌고, 색종이 조각이 친구 뒤에서 흩어져 나와 살랑거린다 */
export function greet(view: View) {
  view.named('종이 빛줄기')?.g.classList.add('kid-rays')
  const { x, y, w, h } = view.named('살아난 그림')!.L
  view.items.filter((o) => o.L.n === '오리고 남은 종잇조각').forEach((o, i) => {
    const [dx, dy] = [x + w / 2 - o.L.x - o.L.w / 2, y + h / 2 - o.L.y - o.L.h / 2]
    o.m.play(o.g, [{ transform: `translate(${dx}px,${dy}px) scale(.2) rotate(${i % 2 ? 90 : -90}deg)` }, { transform: 'none' }], 760, 220 + i * 45, 'cubic-bezier(.3,1.35,.5,1)')
    o.m.twinkle(o.i, 1500 + i * 170, i * 310)
  })
}
