// 오린 종이의 바깥 선: 가위가 지나갈 길을 그림의 투명도에서 뽑고, 떨어진 조각을 이을 곳을 찾는다. 캔버스를 모른다.
export type Spot = [x: number, y: number]

/** 바깥 선을 따라가는 네 방향: 오른쪽, 아래, 왼쪽, 위. 안쪽을 늘 오른손에 둔다 */
const STEPS = [[1, 0], [0, 1], [-1, 0], [0, -1]]

/** 조각마다 바깥 선 하나: 맨 위에서 시작해 시계 방향으로 돈다(px의 모서리). 속에 구멍이 없는 그림(fillPaper)에 쓴다 */
export function edgesOf(data: Uint8ClampedArray, W: number): Spot[][] {
  const H = data.length / 4 / W
  const inside = (x: number, y: number) => x >= 0 && y >= 0 && x < W && y < H && data[(y * W + x) * 4 + 3] > 127
  const seen = new Uint8Array(W * H)
  const edges: Spot[][] = []
  for (let i = 0; i < W * H; i++) {
    const [left, top] = [i % W, Math.floor(i / W)]
    if (seen[i] || !inside(left, top) || inside(left, top - 1)) continue
    const edge: Spot[] = []
    let [x, y, turn] = [left, top, 0]
    do {
      if (!turn) seen[y * W + x] = 1
      edge.push([x, y])
      const [dx, dy] = STEPS[turn]
      x += dx
      y += dy
      // 앞의 두 칸 가운데 왼쪽이 차 있으면 왼쪽으로, 오른쪽도 비었으면 오른쪽으로 꺾는다
      const at = (side: number) => inside(x + (dx + side * dy - 1) / 2, y + (dy - side * dx - 1) / 2)
      if (at(1)) turn = (turn + 3) % 4
      else if (!at(-1)) turn = (turn + 1) % 4
    } while (x !== left || y !== top || turn)
    edges.push(edge)
  }
  return edges
}

/** 떨어진 조각을 가장 가까운 곳끼리 잇는 선들. 다 이으면 한 장이 된다 */
export function bridgesOf(edges: Spot[][], step = 6): [Spot, Spot][] {
  const parts = edges.map((edge) => edge.filter((_, i) => i % step === 0))
  /** 아직 떨어져 있는 조각마다, 이어진 쪽에서 가장 가까운 두 점 */
  const near = parts.map(() => ({ far: Infinity, line: undefined as [Spot, Spot] | undefined }))
  const left = new Set(parts.keys())
  const lines: [Spot, Spot][] = []
  let last = 0
  left.delete(last)
  while (left.size) {
    for (const one of left) {
      for (const a of parts[last]) {
        for (const b of parts[one]) {
          const far = Math.hypot(a[0] - b[0], a[1] - b[1])
          if (far < near[one].far) near[one] = { far, line: [a, b] }
        }
      }
    }
    last = [...left].reduce((a, b) => (near[b].far < near[a].far ? b : a))
    left.delete(last)
    lines.push(near[last].line!)
  }
  return lines
}

/** px 계단을 펴고, 같은 간격의 점 count개로 다시 나눈 길. 한 바퀴 돌아 처음으로 이어진다 */
export function evenly(edge: Spot[], count: number, blur = 6): Spot[] {
  const n = edge.length
  const at = (list: Spot[], i: number) => list[((i % n) + n) % n]
  const soft = edge.map((_, i): Spot => {
    const near = Array.from({ length: blur * 2 + 1 }, (_, k) => at(edge, i + k - blur))
    return [0, 1].map((axis) => near.reduce((sum, spot) => sum + spot[axis], 0) / near.length) as Spot
  })
  const far = [0]
  for (let i = 0; i < n; i++) far.push(far[i] + Math.hypot(at(soft, i + 1)[0] - soft[i][0], at(soft, i + 1)[1] - soft[i][1]))
  let i = 0
  return Array.from({ length: count }, (_, k): Spot => {
    const want = (far[n] * k) / count
    while (far[i + 1] < want) i++
    const u = (want - far[i]) / (far[i + 1] - far[i] || 1)
    const [a, b] = [soft[i], at(soft, i + 1)]
    return [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u]
  })
}
