// 입체 홈: 책이 펼쳐지며 집과 가구가 일어선다. React를 모르는 three.js 무대다.
// 조각 그림은 public/assets/kid/home/<조각>.webp, 조각의 자리와 테두리 길은 pieces.json에 있다.
import {
  BufferGeometry,
  DirectionalLight,
  DoubleSide,
  Float32BufferAttribute,
  Group,
  LinearSRGBColorSpace,
  type Material,
  Mesh,
  MeshBasicMaterial,
  NoColorSpace,
  type Object3D,
  PerspectiveCamera,
  PlaneGeometry,
  RepeatWrapping,
  Scene,
  type ShaderMaterial,
  Texture,
  Vector3,
  WebGLRenderer,
} from 'three'
import { createPaperMaterial as paper, fadePaper, raw, WASH, WASH_MIX } from './paperMaterial'
import { badgeFont, shelfLook } from './shelfLook'
import { drawnTexture, readDrawing } from './drawnTexture'
import { createSmoothing } from './smoothing'
import { inviteAt, type InviteLook } from './invite'
import { mix } from '../math'
import piecesJson from './pieces.json'
import { createTouch, type TouchFeel, type TouchState } from './touch'
import { END, unfoldAt, type Shot, FRONT } from './unfold'

/** 조각의 자리(왼쪽 위 x·y, 크기)와 테두리 길(c), 길이 도는 방향(s) */
type PieceMeta = { x: number; y: number; w: number; h: number; c?: number[][][]; s?: number }
type Piece = {
  n: string
  /** 자리·방향·크기 */
  g: Group
  /** 눕히고 누르는 움직임 */
  q: Group
  /** 그림 면 */
  f: Mesh<BufferGeometry, ShaderMaterial>
  /** 바닥 그림자 */
  b: Mesh | null
  /** 골판지 옆면 */
  k?: Mesh
  s: number
  /** 눕힌 각도(라디안) */
  a?: number
  /** 키가 늘어난 정도 */
  e?: number
}
type StandOptions = { plain?: boolean; side?: string; shadow?: 0; sh?: number; foot?: boolean; y?: number }
type MeshOptions = { get?: 0; cast?: boolean; order?: number }
type Xyz = [number, number, number]

const M = piecesJson as unknown as Record<string, PieceMeta>
const W = 1194
const H = 834
const D = 3000
const TC = 82
const BADGE_FAMILY = '"Noto Sans KR", sans-serif'
/** 어두운 층 위에 따로 그리는 것들의 three.js 층 번호 */
const BRIGHT = 1
const R = Math.PI / 180
/** 그리는 배율의 상한 (ADR-01) */
const MAX_PIXEL_RATIO = 1.5
/** 그리는 간격: 초당 60장 (ADR-01, stages/story/stage.ts와 같은 방식) */
const FRAME_MS = 1000 / 60
/** 정한 친구의 그림을 기다리는 시간(ms) */
const FRIEND_TIMEOUT = 3000

// 누르면 통 하고 눌리는 물건 묶음
const TARGETS = {
  '이야기 고르기': ['l_table', 'pig', 'tree', 'house', 'star'],
  '내가 만들어요!': ['easel', 'l_easel'],
  '같이 만들어요!': ['sofa', 'l_sofa'],
  '내 책': ['shelf', 'badge', 'l_shelf'],
  '내 친구': ['frame', 'l_frame'],
} as const
export type HomeTarget = keyof typeof TARGETS
/** 자물쇠를 붙일 조각과 그 조각의 그림 안 자리: [조각, x, y, z, 크기]. 화면에서 전체의 가운데로 보이게 맞춘 값이다. 잠글 물건이 늘면 여기에 자리를 더한다 */
const LOCK_AT: Partial<Record<HomeTarget, [string, number, number, number, number]>> = {
  '같이 만들어요!': ['sofa', 12, 117, 18, 1.33],
}
/** 자물쇠의 색종이를 뒤에서부터: [조각, 앞으로 띄운 만큼, 두께, 옆면 색] */
const LOCK_PAPERS: [string, number, number, string][] = [
  ['lock-back', 0, 4, '#4A8F3D'],
  ['lock', 5, 5, '#CFC0A2'],
]

export type HomeStageOptions = {
  /** 조각 그림이 있는 자리 (끝에 / 포함) */
  base: string
  /** 완성한 책 수. "내 책" 책장의 모습과 숫자가 된다 */
  books?: number
  /** 움직임 줄이기 */
  calm?: boolean
  /** 받은 조각 그림을 고친다. 아이가 그린 친구를 그려 넣을 때 쓴다 */
  dress?: (file: string, load: () => Promise<Blob>) => Promise<Blob>
  /** 그림마다 모양이 다른 조각의 크기와 바깥 선 */
  piece?: (name: string) => PieceMeta | undefined
}

const geo = (P: number[], U: number[], C?: number[]) => {
  const g = new BufferGeometry()
  g.setAttribute('position', new Float32BufferAttribute(P, 3))
  g.setAttribute('uv', new Float32BufferAttribute(U, 2))
  if (C) g.setAttribute('color', new Float32BufferAttribute(C, 3))
  g.computeVertexNormals()
  return g
}
/** 격자 면: f(s, t) → [x, y, z, u, v] */
const grid = (n: number, k: number, f: (s: number, t: number) => number[]) => {
  const P: number[] = []
  const U: number[] = []
  const q = (i: number, j: number) => {
    const a = f(i / n, j / k)
    P.push(a[0], a[1], a[2])
    U.push(a[3], a[4])
  }
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < k; j++) {
      q(i, j)
      q(i + 1, j)
      q(i + 1, j + 1)
      q(i, j)
      q(i + 1, j + 1)
      q(i, j + 1)
    }
  }
  return geo(P, U)
}
/** 길을 따라 세운 띠 (골판지 옆면) */
const strip = (pts: number[][], dy: number[], l = 0.9) => {
  const P: number[] = []
  const U: number[] = []
  const C: number[] = []
  let u = 0
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i]
    const b = pts[i + 1]
    const v = u + Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) / 13
    const A = a.map((q, k) => q + dy[k])
    const B = b.map((q, k) => q + dy[k])
    P.push(...a, ...b, ...B, ...a, ...B, ...A)
    U.push(u, 0, v, 0, v, 1, u, 0, v, 1, u, 1)
    for (let q = 0; q < 6; q++) C.push(l, l, l)
    u = v
  }
  return geo(P, U, C)
}
/** 조각 테두리를 따라 세운 옆면 (두께 t) */
const sides = (m: PieceMeta, t: number) => {
  const P: number[] = []
  const U: number[] = []
  const C: number[] = []
  const rep = Math.max(1, Math.round(t / 12))
  const dir = m.s ?? 1
  for (const r of m.c ?? []) {
    let u = 0
    for (let i = 0; i < r.length - 1; i++) {
      const [ax, ay] = r[i]
      const [bx, by] = r[i + 1]
      const len = Math.hypot(bx - ax, by - ay)
      if (!len) continue
      const nx = (dir * (by - ay)) / len
      const ny = (-dir * (bx - ax)) / len
      const l = 0.8 + 0.2 * (nx * -0.45 + ny * 0.89)
      const v = u + len / 13
      P.push(ax, ay, -0.6, bx, by, -0.6, bx, by, -t, ax, ay, -0.6, bx, by, -t, ax, ay, -t)
      U.push(u, 0, v, 0, v, rep, u, 0, v, rep, u, rep)
      for (let q = 0; q < 6; q++) C.push(l, l, l)
      u = v
    }
  }
  return geo(P, U, C)
}
const mesh = <M extends Material>(g: BufferGeometry, mat: M, par: Object3D, o: MeshOptions = {}) => {
  const q = new Mesh(g, mat)
  q.receiveShadow = o.get !== 0
  q.castShadow = !!o.cast
  if (o.order != null) q.renderOrder = o.order
  par.add(q)
  return q
}
/** 그린 뒤 점을 읽을 캔버스는 그래픽 장치 대신 메모리에 그려 빨리 읽는다 */
const canvas2d = (width: number, height: number, willReadFrequently = true) => {
  const c = document.createElement('canvas')
  c.width = width
  c.height = height
  return { c, g: c.getContext('2d', { willReadFrequently })! }
}

/** 홈을 짓는 동안 한 프레임에 쓰는 시간 */
const BUILD_SLICE_MS = 8
/** 다음 프레임까지 쉰다. 화면이 가려져 프레임이 오지 않으면 오래 기다리지 않는다 */
const nextFrame = () => new Promise<void>((ok) => {
  requestAnimationFrame(() => setTimeout(ok, 0))
  setTimeout(ok, 100)
})

export function createHomeStage({ base, books = 0, calm = false, dress = (_, load) => load(), piece = () => undefined }: HomeStageOptions) {
  const canvas = document.createElement('canvas')
  canvas.style.cssText = `position:absolute;left:0;top:0;width:${W}px;height:${H}px;display:block`
  let renderer: WebGLRenderer | null
  try {
    renderer = new WebGLRenderer({ canvas, alpha: true, powerPreference: 'high-performance' })
    renderer.outputColorSpace = LinearSRGBColorSpace
    renderer.shadowMap.enabled = true
    renderer.shadowMap.autoUpdate = false
  } catch {
    renderer = null
  }
  const smoothing = renderer && createSmoothing(renderer)
  const scene = new Scene()
  scene.background = raw('#BFE3F1')
  const cam = new PerspectiveCamera((2 * Math.atan(H / 2 / D)) / R, W / H, 700, 9500)
  scene.add(cam)
  const sun = new DirectionalLight('#fff', 1)
  sun.position.set(-440, 1240, 1240)
  sun.target.position.set(40, 60, -160)
  sun.castShadow = true
  Object.assign(sun.shadow.camera, { left: -820, right: 820, top: 760, bottom: -640, near: 400, far: 3000 })
  sun.shadow.mapSize.set(2048, 2048)
  sun.shadow.radius = 5
  sun.shadow.bias = -0.0032
  scene.add(sun, sun.target)

  // 골판지 옆면
  const flute = (() => {
    const { g } = canvas2d(64, 64)
    g.fillStyle = '#B98650'
    g.fillRect(0, 0, 64, 64)
    g.strokeStyle = '#E3C08F'
    g.lineWidth = 7
    g.beginPath()
    for (let x = -4; x <= 68; x += 2) g.lineTo(x, 32 + Math.sin((x / 64) * Math.PI * 2) * 17)
    g.stroke()
    g.fillStyle = '#EBCD9F'
    g.fillRect(0, 0, 64, 9)
    g.fillRect(0, 55, 64, 9)
    const t = drawnTexture(g)
    t.wrapS = t.wrapT = RepeatWrapping
    t.anisotropy = 8
    return t
  })()
  const kraft = new MeshBasicMaterial({ map: flute, vertexColors: true, side: DoubleSide })
  // 잠근 물건의 옆면: 같은 골판지를 종이색으로 흐리게
  const kraftFaded = (() => {
    const { g } = canvas2d(64, 64)
    g.putImageData(flute.image, 0, 0)
    g.globalAlpha = WASH_MIX
    g.fillStyle = WASH
    g.fillRect(0, 0, 64, 64)
    const t = drawnTexture(g)
    t.wrapS = t.wrapT = RepeatWrapping
    t.anisotropy = 8
    return new MeshBasicMaterial({ map: t, vertexColors: true, side: DoubleSide })
  })()
  // 캐릭터 옆면은 크림색
  const colored = (color: string) => new MeshBasicMaterial({ color: raw(color), vertexColors: true, side: DoubleSide })
  const plain = colored('#FFF6E2')
  // 바닥 그림자
  const blob = (() => {
    const { g } = canvas2d(64, 64)
    const r = g.createRadialGradient(32, 32, 0, 32, 32, 32)
    r.addColorStop(0, 'rgba(62,44,28,1)')
    r.addColorStop(0.5, 'rgba(62,44,28,.62)')
    r.addColorStop(1, 'rgba(62,44,28,0)')
    g.fillStyle = r
    g.fillRect(0, 0, 64, 64)
    const t = drawnTexture(g)
    return new MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, opacity: 0.5 })
  })()

  let writeBadge = () => {}
  /** 숫자 없는 동그라미에 책 수를 쓴다. 글꼴 파일이 커서 기다리지 않고, 늦게 오면 그때 다시 쓴다 */
  const numbered = (badge: ImageBitmap) => {
    const { width, height } = badge
    const { g } = canvas2d(width, height)
    const t = drawnTexture(g)
    const fontOf = () => `800 ${width * badgeFont(books)}px ${BADGE_FAMILY}`
    const write = () => {
      if (!renderer) return
      const font = fontOf()
      g.clearRect(0, 0, width, height)
      g.drawImage(badge, 0, 0)
      Object.assign(g, { font, fillStyle: '#3D2819', textAlign: 'center', textBaseline: 'alphabetic' })
      // 글꼴의 여백이 아니라 숫자의 키로 가운데를 맞춘다
      g.fillText(String(books), width / 2, height / 2 + g.measureText('0').actualBoundingBoxAscent / 2)
      t.image = readDrawing(g)
      t.needsUpdate = true
      wake = 2
    }
    writeBadge = write
    write()
    document.fonts?.load(fontOf(), '0').then(write, () => {})
    return t
  }

  const T: Record<string, Texture> = {}
  /** 내려받는 중인 조각 그림을 dispose 때 취소한다 */
  const abort = new AbortController()
  /** WebGL 컨텍스트가 돌아오면 다시 올려야 하므로 dispose 때까지 열어 둔다 */
  const bitmaps = new Set<ImageBitmap>()
  /** 지금 서 있는 책장 그림(shelf-N)의 N */
  let look = shelfLook(books)
  const loadBitmap = async (file: string, flipY: boolean) => {
    const blob = await dress(file, async () => {
      const res = await fetch(`${base}${file.split('~')[0]}.webp`, { signal: abort.signal })
      if (!res.ok) throw new Error(`홈 조각을 불러오지 못함: ${file}`)
      return res.blob()
    })
    if (abort.signal.aborted || !renderer) throw new Error(`홈 조각을 불러오지 못함: ${file}`)
    // badge는 2D 캔버스에 다시 그리므로 뒤집지 않고, 나머지는 texSubImage2D의 메인 스레드 디코딩을 피하려고 미리 뒤집어 푼다
    const options: ImageBitmapOptions = { ...(flipY && { imageOrientation: 'flipY' }), premultiplyAlpha: 'none', colorSpaceConversion: 'none' }
    const bitmap = await createImageBitmap(blob, options)
    if (abort.signal.aborted || !renderer) {
      bitmap.close()
      throw new Error(`홈 조각을 불러오지 못함: ${file}`)
    }
    bitmaps.add(bitmap)
    return bitmap
  }

  const load = async (n: string) => {
    const bitmap = await loadBitmap(n === 'shelf' ? `shelf-${look}` : n, n !== 'badge')
    const t = n === 'badge' ? numbered(bitmap) : new Texture(bitmap)
    if (n !== 'badge') t.flipY = false
    t.colorSpace = NoColorSpace
    t.anisotropy = renderer!.capabilities.getMaxAnisotropy()
    t.needsUpdate = true
    T[n] = t
  }

  /** 책장 그림을 책 수에 맞춘다. 재질들이 함께 쓰는 텍스처의 그림만 갈아 끼우고, 받지 못하면 앞의 그림을 둔다 */
  const fitShelf = async () => {
    const next = shelfLook(books)
    if (next === look) return
    const bitmap = await loadBitmap(`shelf-${next}`, true).catch(() => null)
    if (!bitmap) return
    // 받는 사이에 책 수가 또 바뀌었거나 같은 그림이 먼저 왔으면 쓰지 않는다
    const late = next !== shelfLook(books) || next === look
    const old = late ? bitmap : (T.shelf.image as ImageBitmap)
    if (!late) {
      look = next
      // 크기가 다를 수 있어 GPU에 올린 것을 비우고 새로 올린다
      T.shelf.dispose()
      T.shelf.image = bitmap
      T.shelf.needsUpdate = true
      wake = 2
    }
    bitmaps.delete(old)
    old.close()
  }

  // ---- 조각 세우기 ----
  const pieces: Piece[] = []
  const stand = (n: string, par: Object3D, x: number, y: number, z: number, s: number, yaw: number, t: number, o: StandOptions = {}): Piece => {
    const m = piece(n) ?? M[n]
    const g = new Group()
    const q = new Group()
    g.position.set(x, y, z)
    g.rotation.y = yaw * R
    g.scale.setScalar(s)
    g.add(q)
    par.add(g)
    let k: Mesh | undefined
    if (m.c && t) {
      k = new Mesh(sides(m, t / s), o.side ? colored(o.side) : o.plain ? plain : kraft)
      k.castShadow = t >= 14 && o.shadow !== 0
      q.add(k)
    }
    const f = mesh(new PlaneGeometry(m.w, m.h), paper(T[n], { sh: o.sh ?? 0.3 }), q)
    f.position.set(m.x + m.w / 2, m.y - m.h / 2, 0)
    if (o.shadow !== 0) {
      const c = new Mesh(f.geometry, new MeshBasicMaterial({ map: T[n], alphaTest: 0.5, colorWrite: false, depthWrite: false, side: DoubleSide }))
      c.position.copy(f.position)
      c.position.z = -Math.min(4, (t || 4) / 2)
      c.castShadow = true
      q.add(c)
    }
    let b: Mesh | null = null
    if (o.foot && m.c) {
      const low = Math.min(...m.c.flat().map((p) => p[1]))
      const v = m.c.flat().filter((p) => p[1] < (low < 7 ? 7 : low + 7)).map((p) => p[0])
      const l = Math.min(...v)
      const w = Math.max(...v) - l
      b = new Mesh(new PlaneGeometry(w * 1.2 + 22, (t + 34) / s), blob)
      b.rotation.x = -Math.PI / 2
      b.position.set(l + w / 2 + 4, 1.4, -t / s / 2)
      b.renderOrder = 2
      g.add(b)
    }
    const p: Piece = { n, g, q, f, b, s, k }
    pieces.push(p)
    return p
  }

  // ---- 장면 ----
  const world = new Group()
  const brighten = (group: Object3D) => group.traverse((o) => { if (!(o instanceof Mesh && o.material === blob)) o.layers.enable(BRIGHT) })
  /** 바닥에 세운 친구들. 정한 친구만 보인다. 이름은 'friend'(콩이) 또는 'friend-<친구>' */
  const friends: Record<string, Piece> = {}
  const standFriend = (n: string) => {
    const p = stand(n, world, -151, 0, 246, 0.6, -20, 7, { foot: true, plain: true, sh: 0.14 })
    brighten(p.g)
    return p
  }
  const friendImages = (key?: string) => (key ? [`friend-${key}`, `frame-${key}`] : [])
  const asked: Record<string, Promise<void>> = {}
  /** 다 받았거나, 받지 못했거나, FRIEND_TIMEOUT 안에 오지 않은 친구 그림. 홈은 더 기다리지 않는다 */
  const tried = new Set<string>()
  const left = new Group()
  const right = new Group()
  const house = new Group()
  const table = new Group()
  scene.add(world)
  world.add(right, left, house, table)
  house.matrixAutoUpdate = false
  const P: Record<string, Piece> = {}
  const clouds: (Piece & { sp: number; o: number })[] = []
  let sky: Mesh
  let stick: Mesh
  const gut = (x: number) => -17 * (1 - Math.min(1, Math.abs(x) / 130)) ** 2
  const xE = 490
  const zC = -540
  const zE = -250
  const hC = 492
  const hE = 342
  const YAW = Math.atan2(zE - zC, xE) / R
  // 벽 위의 자리: g = 왼쪽(-1)·오른쪽(1), t = 가운데(0) → 바깥(1)
  const wall = (g: number, t: number, y: number, m = 0): Xyz => [g * xE * t, y, zC + (zE - zC) * t + m]

  const build = () => {
    // 책(2) → 책상(3) → 하늘(4) 순서로 그려, 앞에 가려지는 곳은 칠하지 않는다
    sky = mesh(new PlaneGeometry(1, 1), new MeshBasicMaterial({ map: T.sky, depthWrite: false }), cam, { order: 4, get: 0 })
    {
      const m = M.hills
      const f = mesh(new PlaneGeometry(m.w, m.h), new MeshBasicMaterial({ map: T.hills, transparent: true }), scene, { order: 1, get: 0 })
      f.position.set(m.x + m.w / 2, -60 + m.y - m.h / 2, -881)
    }
    mesh(grid(1, 1, (s, t) => [-1450 + 2900 * s, -63, -880 + 1780 * t, s, 1 - t]), paper(T.desk, { solid: true, sh: 0.4 }), scene, { order: 3 })
    // 책: 오른쪽은 그대로, 왼쪽은 책등을 축으로 넘어온다
    const rim = (() => {
      const { g } = canvas2d(8, 32)
      g.fillStyle = '#A93F2A'
      g.fillRect(0, 0, 8, 32)
      g.fillStyle = '#FFF6E2'
      g.fillRect(0, 26, 8, 6)
      g.fillRect(0, 0, 8, 3)
      const t = drawnTexture(g)
      return paper(t, { solid: true, sh: 0 })
    })()
    const cov = paper(T.cover, { solid: true })
    const pg = paper(T.page, { solid: true, back: true, sh: 0.3 })
    const ed = paper(T.edge, { solid: true, sh: 0.25 })
    const out = paper(T.out, { solid: true, sh: 0.2 })
    for (const [G, d] of [[left, -1], [right, 1]] as [Group, number][]) {
      mesh(grid(1, 1, (s, t) => [d * 536 * s, -46, -554 + 874 * t, 0.5 + (d * s) / 2, 1 - t]), cov, G, { cast: true, order: 2 })
      mesh(grid(1, 1, (s, t) => [d * 536 * s, -62, -554 + 874 * t, s, 1 - t]), out, G, { cast: true, order: 2 })
      mesh(grid(1, 1, (s, t) => [d * 536 * s, -46 - 16 * t, 320, s, 1 - t]), rim, G)
      mesh(grid(1, 1, (s, t) => [d * 536, -46 - 16 * t, -554 + 874 * s, s, 1 - t]), rim, G)
      mesh(grid(26, 8, (s, t) => { const x = d * 512 * s * s; const z = -520 + 810 * t; return [x, gut(x) * t ** 12, z, (x + 512) / 1024, 1 - t] }), pg, G)
      mesh(grid(26, 6, (s, t) => { const x = d * 512 * s * s; const y = -46 * t; return [x, y + gut(x) * (1 + y / 46), 290, (x + 512) / 1024, 1 - t] }), ed, G)
      mesh(grid(1, 1, (s, t) => [d * 512, -46 * t, -520 + 810 * s, s, 1 - t]), ed, G)
    }
    // 집: 가운데가 뒤로 접힌 두 벽
    for (const g of [-1, 1]) {
      const top = (t: number) => hC + (hE - hC) * t
      mesh(grid(8, 1, (s, t) => { const p = wall(g, s, top(s) * (1 - t)); return [...p, s * 0.996, p[1] / 492] }), paper(T.wall, { solid: true, dark: g < 0 ? 0.12 : 0, sh: 0.32 }), house, { cast: true })
      const e = wall(g, 1, 0)
      const y = Array.from({ length: 2 }, (_, i) => [e[0], hE * i, e[2]])
      mesh(strip(y.map((p) => [p[0] - g * 1.5, p[1], p[2] - 0.5]), [g * 15.5, 0, -6], g < 0 ? 1 : 0.86), kraft, house, { get: 0 })
      // 지붕: 바깥 → 가운데
      const A = [g * 516, hE - 8, zE + 34]
      const B = [0, hC - 6, zC + 30]
      const RA = [A[0] * 0.985, A[1] + 62, A[2] - 60]
      const RB = [0, B[1] + 62, B[2] - 60]
      const m = M.roof
      mesh(grid(10, 1, (s, t) => {
        const a = (m.x + (613 - m.x) * s) / 613
        const b = (m.y - m.h * t) / 86
        const p = [0, 1, 2].map((k) => mix(mix(A[k], B[k], a), mix(RA[k], RB[k], a), b))
        return [...p, (s * (613 - m.x)) / m.w, 1 - t]
      }), paper(T.roof, { dark: g < 0 ? 0.1 : 0, sh: 0.2 }), house, { cast: true, order: 900 })
      mesh(strip([A, B], [0, -9, -2], 0.95), kraft, house, { get: 0 })
    }
    P.window = stand('window', house, ...wall(1, 0.6, 240, 8), 0.76, -YAW, 6)
    P.frame = stand('frame', house, ...wall(-1, 0.6, 244, 8), 0.77, YAW, 6)
    P.l_frame = stand('l_frame', house, ...wall(-1, 0.6, 244 - 46 * 0.77, 26), 1.17, 23, 5)
    // 바닥 물건
    const floor = (n: string, x: number, z: number, s: number, yaw: number, t: number, o?: StandOptions) => (P[n] = stand(n, world, x, o?.y || 0, z, s, yaw, t, { foot: true, ...o }))
    floor('easel', -326, 90, 0.765, 30, 16)
    floor('sofa', 270, 40, 0.75, -30, 20)
    floor('shelf', 456, 60, 0.755, -36, 34)
    P.friend = friends.friend = standFriend('friend')
    floor('l_easel', -322, 262, 0.84, 15, 7)
    floor('l_sofa', 266, 262, 0.84, -15, 7)
    floor('l_shelf', 460, 268, 0.84, -18, 7)
    floor('l_table', 0, -95, 0.98, 0, 7)
    P.badge = stand('badge', P.shelf.q, 74, 192, 7, 1.12, 0, 6 / 0.755)
    P.badge.q.visible = books > 0
    // 이야기 고르기 탁자
    table.position.z = TC * (1 - 0.98) - 330
    const ty = 132
    const onTable = (n: string, x: number, y: number, z: number, t: number, o?: StandOptions) => stand(n, table, x, y, z, 1, 0, t, o)
    for (const g of [-1, 1]) {
      onTable('legB', g * 118, 0, 30, 12)
      onTable('legF', g * 122, 0, 146, 14, { foot: true })
    }
    onTable('topF', 0, ty - 20, 150, 130)
    {
      const m = M.topU
      mesh(grid(1, 1, (s, t) => [m.x + m.w * s, ty + 0.5, 150 - m.y + m.h * t, s, 1 - t]), paper(T.topU), table, { order: 910 })
      mesh(grid(1, 1, (s, t) => [-82 + 164 * s, ty + 1.5, 18 + 134 * t, 0, 0]), paper(null, { color: '#76C156', solid: true }), table)
    }
    const cloth = onTable('cloth', 0, ty - 78, 153, 4)
    cloth.q.scale.y = 0.86
    const book = new Group()
    table.add(book)
    book.position.set(0, ty + 3, 142)
    mesh(grid(1, 1, (s, t) => [-130 + 260 * s, (1 - t) * 118 * 0.52, -118 + 118 * t, s, 1 - t]), paper(T.tbook, { solid: true, sh: 0.28 }), book, { cast: true })
    mesh(strip([[-130, 61.4, -118], [-130, 0, 0], [130, 0, 0], [130, 61.4, -118]], [0, -6, 0], 0.9), kraft, book, { get: 0 })
    const pop = (n: string, x: number, z: number, s: number, yaw: number) => { P[n] = stand(n, table, x, ty + 12 + (142 - z) * 0.4, z, s, yaw, 6) }
    pop('house', 62, 62, 1.02, -26)
    pop('tree', -68, 74, 1.16, 24)
    pop('pig', 0, 116, 1, 0)
    P.star = stand('star', table, -6, 282, 48, 1.2, 0, 6)
    stick = mesh(new PlaneGeometry(5, 150), paper(null, { color: '#F3DDB4' }), table, { order: 905 })
    stick.position.set(-6, ty + 77, 45)
    // 구름: 확정 화면의 자리에 매단다
    for (const [sx, sy, s, sp, offset] of [[150, 190, 0.98, 0.72, 0], [900, 206, 0.74, 0.86, 2.1]]) {
      const d = 3180 + 770
      const k = d / D
      const c = stand('cloud', scene, (sx - W / 2) * k, 520 + (180 - sy) * k, -770, s * k, 0, 10, { shadow: 0, sh: 0 })
      const len = 900
      c.g.position.y += len
      c.q.position.y = -len / (s * k)
      for (const x of [-34, 34]) {
        const l = mesh(new PlaneGeometry(2.4 / s, len / s), new MeshBasicMaterial({ color: raw('#FFFDF6') }), c.q, { get: 0 })
        l.position.set(x, 20 + len / s / 2, -2)
      }
      clouds.push({ ...c, sp, o: offset })
    }
    // 안내할 때 밝게 남는 것: 이젤, 탁자, 안내 친구. 바닥 그림자는 어두운 층 아래에 둔다
    sun.layers.enable(BRIGHT)
    for (const group of [table, P.l_table.g, P.easel.g, P.l_easel.g]) brighten(group)
  }

  // ---- 펼쳐지는 움직임 (순서와 시간은 unfold.ts) ----
  const V: Shot = { ...FRONT }
  const pose = (t: number) => {
    const u = unfoldAt(t)
    left.rotation.z = -Math.PI * (1 - u.book)
    world.position.x = -268 * (1 - u.book)
    house.visible = u.house.visible
    house.matrix.set(1, 0, 0, 0, 0, Math.max(0.02, Math.sin(u.house.angle)), 0, 0, 0, -0.35 * Math.cos(u.house.angle), 1, 0, 0, 0, 0, 1)
    house.matrixWorldNeedsUpdate = true
    for (const [n, fold] of Object.entries(u.folds)) {
      const p = P[n]
      p.g.visible = fold.visible
      if (!fold.visible) continue
      p.a = fold.tilt * R
      p.e = fold.stretch
      if (p.b) p.b.scale.setScalar(fold.shadow)
    }
    for (const [n, grow] of Object.entries(u.grows)) {
      P[n].g.visible = grow.visible
      P[n].g.scale.setScalar(P[n].s * grow.scale)
    }
    table.visible = u.table.visible
    table.scale.set(0.98, 0.98 * u.table.scale, 0.98)
    P.star.g.visible = u.star.visible
    stick.visible = u.star.visible
    stick.scale.y = u.star.scale
    stick.position.y = 134 + 75 * u.star.scale
    P.star.g.position.y = 134 + 148 * u.star.scale
    Object.assign(V, u.shot)
    api.onHud?.(u.hud)
  }

  // ---- 누르기 ----
  const pressed = {} as Record<HomeTarget, { x: number; v: number }>
  const locked = new Set<HomeTarget>()
  const touches = {} as Record<HomeTarget, ReturnType<typeof createTouch>>

  // ---- 안내 (순서와 시간은 invite.ts) ----
  let invite: { from: number; until: number } | null = null
  /** 끝낸 뒤에도 하던 움직임을 마저 하도록 이만큼(ms) 더 그린다 */
  const LINGER = 1400
  /** 어두운 층 위에 얹는 캔버스. 같은 장면에서 밝게 남길 것만 한 번 더 그린다 */
  const bright = canvas2d(W, H, false)
  bright.c.style.cssText = canvas.style.cssText
  const poseInvite = ({ easel, table: desk, friend }: InviteLook) => {
    for (const [p, look] of [[P.easel, easel], [P.l_easel, easel], [P.l_table, desk]] as const) {
      p.q.rotation.z = look.tilt * R
      p.q.position.y += look.lift / p.s
    }
    table.rotation.z = desk.tilt * R
    table.position.y += desk.lift
    P.friend.q.scale.x *= friend.x
    P.friend.q.scale.y *= friend.y
    P.friend.q.position.y = friend.lift / P.friend.s
  }
  const drawBright = () => {
    if (!renderer) return
    const { background } = scene
    const { needsUpdate } = renderer.shadowMap
    if (bright.c.width !== canvas.width) Object.assign(bright.c, { width: canvas.width, height: canvas.height })
    // 그림자는 장면 전체를 그릴 때만 다시 계산한다
    renderer.shadowMap.needsUpdate = false
    scene.background = null
    cam.layers.set(BRIGHT)
    smoothing!.render(scene, cam)
    bright.g.clearRect(0, 0, canvas.width, canvas.height)
    bright.g.drawImage(canvas, 0, 0)
    cam.layers.set(0)
    scene.background = background
    renderer.shadowMap.needsUpdate = needsUpdate
  }

  // ---- 매 프레임 ----
  const ptr = { x: 0, y: 0 }
  const cur = { x: 0, y: 0 }
  const st = { move: !calm, t: calm ? END : 0, play: !calm }
  let last = -9999
  let prev = 0
  let phase = 0
  let rate = 0
  let idle = 0
  let wake = 2
  let next = -Infinity
  // 컨텍스트가 돌아오면 그림자 맵이 비어 있으므로 다시 그린다
  canvas.addEventListener('webglcontextrestored', () => { wake = 3 })
  let scale = 1
  const tmp = new Vector3()
  // 느린 컴퓨터에서는 그림을 조금 거칠게 그려 5초쯤에 펼친다
  let slow = 0.016
  let seen = 0
  let fine = 1
  const size = () => {
    if (!renderer) return
    renderer.setPixelRatio(Math.min(devicePixelRatio * (scale || 1), MAX_PIXEL_RATIO) * fine)
    renderer.setSize(W, H, false)
    wake = 3
  }
  const view = (px: number, py: number) => {
    const p = (V.pitch + py) * R
    const y = px * R
    const d = V.dist
    cam.position.set(Math.sin(y) * Math.cos(p) * d, V.ty + Math.sin(p) * d, V.tz + Math.cos(y) * Math.cos(p) * d)
    cam.lookAt(0, V.ty, V.tz)
    cam.setViewOffset(W, H, 0, H / 2 - V.cy, W, H)
    cam.updateMatrixWorld()
    const f = 9000 / D
    const m = M.sky
    sky.scale.set(m.w * f, m.h * f, 1)
    sky.position.set((-W / 2 + m.x + m.w / 2) * f - px * 14, (V.cy + m.y - m.h / 2) * f, -9000)
  }
  const render = () => {
    if (!renderer) return
    renderer.shadowMap.needsUpdate = true
    smoothing!.render(scene, cam)
  }
  const draw = (now: number) => {
    if (!renderer) return
    if (now < next - 1) return
    next = (now - next >= FRAME_MS ? now : Math.min(next, now)) + FRAME_MS
    const dt = Math.min(0.05, (now - prev) / 1000)
    const real = (now - prev) / 1000
    const f = (r: number) => 1 - Math.exp(-dt * r)
    prev = now
    if (st.play) {
      st.t = Math.min(END, st.t + Math.min(0.15, real))
      if (real < 0.4) {
        slow += (real - slow) * 0.25
        if (++seen > 8 && slow > 0.045 && fine > 0.4) {
          fine *= 0.6
          seen = 0
          size()
        }
      }
      pose(st.t)
      wake = 3
      if (st.t >= END) st.play = false
    }
    // 펼침이 끝나면 낮췄던 해상도를 되돌린다
    if (!st.play && fine < 1) {
      fine = 1
      size()
    }
    // 가리키는 쪽으로 살짝 돌아본다. 가만히 두면 정면으로 돌아온다
    let tx = 0
    let ty = 0
    if (st.move && !st.play) {
      idle += ((now - last > 2500 ? 1 : 0) - idle) * f(1.2)
      tx = ptr.x * (1 - idle)
      ty = ptr.y * (1 - idle)
    }
    cur.x += (tx - cur.x) * f(3.7)
    cur.y += (ty - cur.y) * f(3.7)
    view(cur.x * 6, 1.2 * cur.y + 1.2 * Math.abs(cur.y))
    rate += ((st.move ? 1 : 0) - rate) * f(3)
    phase += dt * rate
    for (const q of clouds) q.g.rotation.z = 0.035 * rate * Math.sin(phase * q.sp + q.o) * 0.35
    for (const k of Object.keys(pressed) as HomeTarget[]) {
      const q = pressed[k]
      if (calm) {
        q.x = 0
        q.v = 0
      } else {
        q.v += (-q.x * 150 - q.v * 6.5) * dt
        q.x += q.v * dt
      }
      if (Math.abs(q.v) > 0.002 || Math.abs(q.x) > 0.0005) wake = 2
      const s = 1 + Math.max(-0.08, Math.min(0.12, q.x))
      // 손길: 발치를 축으로 커지거나 작아지고 살짝 들린다. 바닥 그림자는 그대로 있다
      const { grow, lift } = touches[k].at(now)
      if (touches[k].moving(now)) wake = 2
      for (const n of TARGETS[k]) {
        const p = P[n]
        const e = p.e || 0
        if (n === 'badge') continue
        // 탁자 위의 것은 탁자(table)와 한 덩어리로 움직인다
        const own = p.g.parent === table ? 0 : 1
        const z = s * (1 + grow * own)
        p.q.scale.set(z * (1 - e * 0.3), z * (1 + e * 0.55), z)
        p.q.position.y = (lift * own) / p.s
      }
      if (k === '이야기 고르기' && !st.play) {
        table.scale.setScalar(0.98 * (1 + (s - 1) * 0.4 + grow))
        table.position.y = lift
      }
    }
    for (const p of pieces) {
      if (p.a != null) p.q.rotation.x = p.a
      if (p === P.friend) p.q.scale.set(1 - (p.e || 0) * 0.3, 1 + (p.e || 0) * 0.55, 1)
      if (p === P.friend && !st.play) p.q.rotation.z = Math.sin(phase * 1.3) * 0.012 * rate
      p.g.getWorldPosition(tmp).applyMatrix4(cam.matrixWorldInverse)
      p.f.renderOrder = 5000 + tmp.z
    }
    // 움직임 줄이기에서는 바뀐 것이 없으면 그리지 않는다
    if (!st.move && wake <= 0) return
    if (wake > 0) {
      renderer.shadowMap.needsUpdate = true
      wake--
    }
    if (invite) {
      const t = now - invite.from
      if (!calm) poseInvite(inviteAt(t, invite.until))
      wake = 2
      if (t > invite.until + LINGER) invite = null
      drawBright()
    }
    smoothing!.render(scene, cam)
  }

  const api = {
    canvas,
    END,
    /** 위쪽 줄을 보이거나 숨길 때 부른다 */
    onHud: null as ((on: boolean) => void) | null,
    /** 조각 그림을 불러 장면을 짓는다. WebGL 을 못 쓰거나 그림을 못 불러오면 실패한다 */
    async init() {
      if (!renderer) throw new Error('WebGL을 쓸 수 없음')
      await Promise.all(Object.keys(M).filter((n) => !n.startsWith('friend-')).map(load))
      build()
      for (const k of Object.keys(TARGETS) as HomeTarget[]) {
        pressed[k] = { x: 0, v: 0 }
        touches[k] = createTouch(calm)
      }
      size()
      // 그림과 셰이더를 한꺼번에 준비하면 앞 화면이 멈칫하므로 나눠 한다. 가려진 동안에는 타이머가 느려져 쉬지 않는다
      let from = performance.now()
      for (const t of Object.values(T)) {
        renderer.initTexture(t)
        if (document.hidden || performance.now() - from < BUILD_SLICE_MS) continue
        await nextFrame()
        if (!renderer) return
        from = performance.now()
      }
      await renderer.compileAsync(scene, cam)
      // 다 펼친 모습과 덮인 모습을 한 번씩 그려 재질을 미리 준비한다
      pose(END)
      view(0, 0)
      render()
      pose(0)
      view(0, 0)
      render()
    },
    /** 친구의 그림을 받아 둔다. 제때 받지 못한 친구 자리에는 콩이가 서고, 늦게라도 오면 다음에 홈에 올 때 바뀐다 */
    async loadFriends(keys: (string | undefined)[]) {
      await Promise.all(keys.flatMap(friendImages).map((n) => (asked[n] ??= Promise.race([load(n).catch(() => {}), new Promise<void>((ok) => { setTimeout(ok, FRIEND_TIMEOUT) })]).then(() => { tried.add(n) }))))
    },
    hasFriend: (key?: string) => friendImages(key).every((n) => tried.has(n)),
    /** 바닥과 액자의 친구를 바꾼다. init 뒤, start 앞에 부른다 */
    setFriend(key?: string) {
      const suffix = key && friendImages(key).every((n) => T[n]) ? `-${key}` : ''
      P.friend.g.visible = false
      P.friend = friends[`friend${suffix}`] ??= standFriend(`friend${suffix}`)
      P.frame.f.material.uniforms.uMap.value = T[`frame${suffix}`]
    },
    /** 완성한 책 수에 맞춰 책장 그림과 숫자를 바꾼다. init 뒤에 부른다 */
    setBooks(count: number) {
      if (!renderer) return
      books = count
      writeBadge()
      P.badge.q.visible = books > 0
      wake = 2
      void fitShelf()
    },
    /** 무대 좌표로 본 가리키는 자리 */
    look(x: number, y: number) {
      ptr.x = Math.max(-1, Math.min(1, (x / W) * 2 - 1))
      ptr.y = Math.max(-1, Math.min(1, 1 - (y / H) * 2))
      last = performance.now()
    },
    /** 창에 맞춘 배율. 그리는 해상도를 여기에 맞춘다 */
    setScale(next: number) {
      scale = next
      size()
    },
    /** t 초 시점의 모습으로 그리기를 시작한다 (0 = 덮인 책, END = 다 펼친 홈) */
    start(t: number) {
      for (const touch of Object.values(touches)) touch.reset()
      invite = null
      poseInvite(inviteAt(0))
      st.play = false
      st.t = t
      pose(t)
      wake = 3
      prev = performance.now()
      renderer?.setAnimationLoop(draw)
    },
    /** 펼치기 시작 */
    open() {
      if (calm) return api.finish()
      prev = performance.now()
      st.play = true
    },
    /** 바로 다 펼친다 */
    finish() {
      st.play = false
      st.t = END
      pose(END)
      wake = 3
    },
    done: () => st.t >= END,
    /** 마우스를 올렸거나(hover) 누르고 있는(down) 물건. 잠근 물건과 펼쳐지는 동안에는 반응하지 않는다 */
    touch(target: HomeTarget, state: TouchState, feel: TouchFeel) {
      if (state !== 'rest' && (locked.has(target) || st.t < END)) return
      touches[target].set(state, feel, performance.now())
    },
    /** 물건이 통 하고 눌린다 */
    press(target: HomeTarget) {
      pressed[target].v = calm ? 0 : 1.9
    },
    /** 아직 열지 않은 물건: 흐리게 하고 자물쇠 표시를 붙인다. init 뒤에 부른다 */
    lock(target: HomeTarget) {
      if (locked.has(target)) return
      locked.add(target)
      for (const n of TARGETS[target]) {
        const p = P[n]
        fadePaper(p.f.material)
        if (p.k && p.k.material === kraft) p.k.material = kraftFaded
      }
      const at = LOCK_AT[target]
      if (at) {
        const [n, x, y, z, s] = at
        for (const [sheet, dz, t, side] of LOCK_PAPERS) stand(sheet, P[n].q, x, y, z + dz, s, 0, t, { side })
      }
      wake = 3
    },
    /** 안내를 시작한다. 어두운 층 위에 얹을 캔버스를 돌려준다 */
    startInvite() {
      invite = { from: performance.now(), until: Infinity }
      return bright.c
    },
    /** 안내를 끝낸다. 하던 움직임만 마저 한다 */
    stopInvite() {
      if (invite) invite.until = performance.now() - invite.from
    },
    stop() {
      renderer?.setAnimationLoop(null)
    },
    dispose() {
      if (!renderer) return
      renderer.setAnimationLoop(null)
      // 내려받던 그림은 멈춘다. 남겨 두면 그림으로 된 홈이 쓸 연결을 붙잡는다
      abort.abort()
      for (const t of Object.values(T)) t.dispose()
      for (const b of bitmaps) b.close()
      bitmaps.clear()
      smoothing!.dispose()
      renderer.dispose()
      renderer.forceContextLoss()
      renderer = null
    },
  }
  return api
}

export type HomeStage = ReturnType<typeof createHomeStage>
