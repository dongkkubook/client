// 이야기 멈춤(SCR-67)의 커튼. 천을 가로로 얇게 나눈 줄마다 용수철을 하나씩 두고, 아래로 갈수록 늦게 따라오게 해 밑단이 찰랑인다.
import { CURTAIN } from '../../data/rest'
import type { Layer } from '../../../../screen-player/types'
import type { View } from '../../../../screen-player/view'

const [CLOTH, VALANCE, FLOOR] = ['rest-curtain', 'rest-valance', 'rest-floor']
/** 커튼이 있는 화면이 층 말고 더 쓰는 그림 */
export const curtainImages = (layers: Layer[]) => (layers.some((L) => L.n === CURTAIN) ? [CLOTH, VALANCE, FLOOR] : [])

// 그림은 무대의 두 배 크기다. 왼쪽 천 한 장을 뒤집어 오른쪽에도 쓴다
const [STAGE_W, STAGE_H, CLOTH_W] = [2388, 1668, 1240]
const ROWS = 104
/** 용수철을 이만큼 느리게 돌린다. 바닥·윗장식·조명의 시간(kid.css의 .kid-rest)도 여기에 맞췄다 */
const SLOW = 2
/** 커튼이 이만큼(ms) 열린 뒤에 이야기 글과 위쪽 버튼이 돌아온다 */
export const OPENING = 550
const ROW_H = STAGE_H / ROWS

/** 줄마다 x는 닫힌 정도(0 열림, 1 닫힘), v는 빠르기, w는 용수철의 세기, z는 출렁임을 막는 힘 */
const makeRows = () => Array.from({ length: ROWS }, (_, i) => ({ x: 0, v: 0, w: 11.5 - (3.5 * i) / ROWS, z: 0.94 - (0.1 * i) / ROWS }))
type Rows = ReturnType<typeof makeRows>

/** dt(초)만큼 움직인다. 아직 움직이는 중이면 true, 다 왔으면 제자리에 맞추고 false */
function moveRows(rows: Rows, closed: boolean, dt: number): boolean {
  const to = closed ? 1 : 0
  for (const r of rows) {
    for (let n = 0; n < 4; n++) {
      r.v += ((r.w * r.w * (to - r.x) - 2 * (closed ? r.z : 1) * r.w * r.v) * dt) / 4
      r.x += (r.v * dt) / 4
      // 두 짝이 맞닿으면 더 나아가지 않는다
      if (r.x > 1.012) Object.assign(r, { x: 1.012, v: 0 })
    }
  }
  if (rows.some((r) => Math.abs(to - r.x) > 0.0008 || Math.abs(r.v) > 0.004)) return true
  for (const r of rows) Object.assign(r, { x: to, v: 0 })
  return false
}

/** 멈춘 화면이면 커튼을 달아 닫는다. 화면을 떠나면 스스로 열리고 사라진다 */
export function hangCurtain(view: View) {
  const o = view.named(CURTAIN)
  if (!o || o.leave) return
  const add = (el: HTMLElement, className = '') => {
    el.className = className
    return o.g.appendChild(el)
  }
  const cloth = view.pic(CLOTH)
  add(view.pic(FLOOR), 'kid-rest-floor')
  const canvas = add(Object.assign(document.createElement('canvas'), { width: STAGE_W, height: STAGE_H })) as HTMLCanvasElement
  add(view.pic(VALANCE), 'kid-rest-valance')
  add(document.createElement('div'), 'kid-rest-light')
  o.g.classList.add('kid-rest')

  const pen = canvas.getContext('2d')
  const rows = makeRows()
  const draw = () => {
    // 천 그림을 못 받았으면 커튼 없이 말과 버튼만 보인다
    if (!pen || !cloth.naturalWidth) return
    pen.setTransform(1, 0, 0, 1, 0, 0)
    pen.clearRect(0, 0, STAGE_W, STAGE_H)
    for (const right of [false, true]) {
      if (right) pen.setTransform(-1, 0, 0, 1, STAGE_W, 0)
      rows.forEach(({ x }, i) => {
        if (x < 0.003) return
        // 접혀 있다가 퍼지며 나온다
        const wide = x < 1 ? 0.35 + 0.65 * x : x
        pen.drawImage(cloth, 0, i * ROW_H, CLOTH_W, ROW_H, CLOTH_W * (x - wide), i * ROW_H, CLOTH_W * wide, ROW_H + 0.6)
      })
    }
  }

  let closed = true
  let last = performance.now()
  let running = false
  const tick = (now: number) => {
    if (!o.g.isConnected) return
    running = moveRows(rows, closed, Math.max(0, Math.min((now - last) / 1000, 0.05)) / SLOW)
    last = now
    draw()
    if (running) requestAnimationFrame(tick)
    else if (!closed) o.g.remove()
  }
  const run = () => {
    if (running) return
    running = true
    last = performance.now()
    requestAnimationFrame(tick)
  }

  const hero = view.items.find(({ L }) => L.n.startsWith('주인공 / '))
  hero?.m.hold(true)
  o.leave = () => {
    closed = false
    o.g.classList.remove('on')
    // 다음 화면에서는 종이 틀의 순서가 하나 앞당겨진다. 열리는 동안에도 틀 뒤에 있게 한다
    o.g.style.zIndex = String(Number(o.g.style.zIndex) - 1)
    hero?.m.hold(false)
    run()
  }
  // 처음 모습을 한 번 그려야 .on으로 바뀌는 것이 움직임으로 보인다
  void o.g.offsetWidth
  o.g.classList.add('on')
  run()
}
