// 스케치북 로딩창에서 크레파스가 한 획씩 그리는 그림 세 장. 아이가 그린 것처럼 선이 떨리고, 끝이 안 맞고, 칠이 삐져나온다.
import { PAPER, type Command } from '../../drawing-engine'

const PENS = { red: '#E85A4F', orange: '#F39237', yellow: '#F9CE56', green: '#4DA151', blue: '#4A9FD8', purple: '#7B6AD1', pink: '#F28FB0', apricot: '#F7C6A0', brown: '#8A5A3C', black: '#3A3532' }
type Pen = keyof typeof PENS
type Spot = [x: number, y: number]
export const PEN_LIST = Object.values(PENS)

/** 아이의 손. seed가 같으면 늘 같은 그림이다 */
function hand(seed: number) {
  let s = seed
  /** -0.5~0.5 */
  const shaky = () => {
    s = (s * 16807) % 2147483647
    return s / 2147483647 - 0.5
  }
  const out: Command[] = []
  const line = (pen: Pen, width: number, spots: Spot[], shake = 5) => {
    const points: number[] = []
    let dx = 0
    let dy = 0
    spots.forEach((a, i) => {
      const b = spots[Math.min(i + 1, spots.length - 1)]
      const n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / 14))
      for (let k = 0; k < n; k++) {
        dx = dx * 0.8 + shaky() * shake
        dy = dy * 0.8 + shaky() * shake
        points.push((a[0] + ((b[0] - a[0]) * k) / n + dx) / PAPER.w, (a[1] + ((b[1] - a[1]) * k) / n + dy) / PAPER.h)
      }
    })
    out.push({ type: 'stroke', pen: 'crayon', color: PENS[pen], width: width / PAPER.w, points })
  }
  /** 조금 찌그러진 동그라미 */
  const ring = (pen: Pen, width: number, x: number, y: number, a: number, b: number) => {
    const from = shaky() * 2 - 1.5
    const spots = Array.from({ length: 31 }, (_, i): Spot => {
      const t = from + (i / 30) * 6.55
      const k = 1 + 0.05 * Math.sin(t * 2 + seed) + 0.03 * Math.sin(t * 3)
      return [x + a * k * Math.cos(t), y + b * k * Math.sin(t)]
    })
    line(pen, width, spots, 3)
  }
  /** 왔다 갔다 칠한다. 가끔 덜 칠하고 가끔 삐져나온다 */
  const fill = (pen: Pen, width: number, x: number, y: number, a: number, b: number, gap: number) => {
    const spots: Spot[] = []
    const lean = -0.9 + shaky() * 0.4
    const far = Math.max(a, b)
    const at = (d: number, e: number): Spot => [d * -Math.sin(lean) + e * Math.cos(lean), d * Math.cos(lean) + e * Math.sin(lean)]
    let side = 1
    for (let d = -far; d <= far; d += width * gap) {
      const inside: number[] = []
      for (let e = -far; e <= far; e += 4) {
        const [u, v] = at(d, e)
        if ((u / a) ** 2 + (v / b) ** 2 < 1) inside.push(e)
      }
      if (!inside.length) continue
      const [u, v] = at(d, (side > 0 ? inside.at(-1)! : inside[0]) * (0.94 + shaky() * 0.22))
      side = -side
      spots.push([x + u, y + v])
    }
    line(pen, width, spots, 4)
  }
  const dot = (pen: Pen, width: number, x: number, y: number) => line(pen, width, [[x, y], [x + 3, y + 2]], 1)
  return { out, line, ring, fill, dot }
}

/** 집과 나무 */
function town(): Command[] {
  const d = hand(71)
  d.fill('yellow', 30, 150, 150, 58, 58, 0.7)
  for (const [x, y, u, v] of [[245, 150, 290, 152], [225, 215, 258, 250], [150, 245, 150, 288]]) d.line('yellow', 18, [[x, y], [u, v]])
  d.line('green', 30, [[50, 600], [250, 590], [470, 602], [700, 590], [885, 600]])
  d.line('green', 30, [[70, 632], [450, 628], [870, 632]])
  d.line('apricot', 30, [[325, 390], [545, 390], [545, 416], [325, 416], [325, 442], [545, 442], [545, 468], [325, 468], [325, 494], [545, 494], [545, 520], [325, 520], [325, 546], [545, 546], [545, 565], [325, 565]])
  d.line('red', 30, [[285, 362], [440, 225], [590, 362], [320, 350], [440, 260], [545, 345], [380, 338], [440, 295], [500, 335]])
  d.line('brown', 16, [[308, 372], [306, 578], [562, 580], [564, 372]])
  d.line('brown', 30, [[420, 575], [420, 480], [446, 480], [446, 575]])
  d.line('blue', 24, [[485, 440], [520, 440], [520, 462], [485, 462]])
  d.line('brown', 30, [[738, 580], [735, 420]])
  d.fill('green', 30, 738, 325, 100, 95, 0.74)
  d.dot('red', 28, 700, 310)
  d.dot('red', 28, 765, 285)
  d.dot('red', 28, 760, 365)
  d.line('green', 14, [[180, 585], [180, 510]])
  d.ring('pink', 24, 180, 485, 22, 22)
  d.dot('yellow', 24, 180, 485)
  return d.out
}

/** 바다와 배 */
function sea(): Command[] {
  const d = hand(83)
  d.line('blue', 30, [[50, 520], [130, 495], [210, 522], [290, 497], [370, 522], [450, 497], [530, 522], [610, 497], [690, 522], [770, 497], [885, 520]])
  d.line('blue', 30, [[60, 575], [150, 552], [240, 577], [330, 552], [420, 577], [510, 552], [600, 577], [690, 552], [780, 577], [875, 556]])
  d.line('red', 30, [[270, 395], [650, 395], [635, 420], [290, 420], [305, 446], [615, 446], [595, 468], [330, 468]])
  d.line('brown', 20, [[455, 390], [452, 130]])
  d.line('yellow', 30, [[480, 160], [480, 345], [625, 345], [500, 200], [500, 325], [580, 325], [520, 250]])
  d.line('purple', 28, [[428, 200], [428, 345], [330, 345], [415, 235], [405, 328], [365, 328]])
  d.fill('orange', 26, 745, 635, 44, 24, 0.7)
  d.line('orange', 20, [[790, 635], [825, 612], [825, 658], [792, 637]])
  d.dot('black', 13, 722, 630)
  d.ring('blue', 12, 740, 165, 78, 38)
  d.ring('blue', 12, 690, 180, 40, 26)
  d.fill('yellow', 28, 150, 150, 55, 55, 0.7)
  return d.out
}

/** 로켓과 별 */
function space(): Command[] {
  const d = hand(97)
  d.line('blue', 28, [[425, 250], [535, 250], [535, 278], [420, 278], [418, 306], [542, 306], [543, 334], [416, 334], [416, 362], [544, 362], [543, 390], [418, 390], [422, 418], [538, 418], [535, 444], [428, 444]])
  d.line('red', 28, [[420, 228], [480, 115], [540, 228], [440, 222], [480, 150], [516, 212], [468, 204]])
  d.line('red', 28, [[402, 370], [345, 465], [408, 448], [390, 412]])
  d.line('red', 28, [[558, 370], [615, 465], [552, 448], [570, 412]])
  d.ring('brown', 12, 480, 312, 34, 34)
  d.fill('yellow', 24, 480, 312, 26, 26, 0.7)
  d.line('orange', 28, [[440, 478], [455, 560], [480, 490], [505, 565], [522, 478]])
  d.line('yellow', 22, [[468, 480], [480, 530], [494, 480]])
  for (const [x, y, k] of [[190, 170, 1], [745, 140, 0.8], [235, 480, 0.75]]) d.line('yellow', 17, [[0, -62], [38, 52], [-60, -18], [60, -18], [-38, 52], [0, -62]].map(([u, v]) => [x + u * k, y + v * k] as Spot))
  d.fill('purple', 30, 750, 420, 66, 62, 0.74)
  d.line('pink', 18, [[650, 452], [705, 470], [790, 440], [852, 385]])
  return d.out
}

export const pictures = () => [town(), sea(), space()]
