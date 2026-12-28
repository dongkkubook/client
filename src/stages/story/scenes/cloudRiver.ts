// 이야기의 구름과 장면 꾸미기(SCR-06A·B·C, SCR-07A): 구름을 문질러 걷으면 새 친구를 탄 주인공이 나타나고, 만질 때마다 강을 건너간다. 아이가 그린 친구는 주인공과 나란히 배를 탄다.
// 네 화면이 한 장면을 이어 쓴다. 손길에 따라 달라지므로 끝나는 때가 없고(duration: Infinity), 프레임마다 지금 모습을 셈한다. 좌표는 1194×834 기준이다.
import { paperMask } from './paperMask'
import type { LayerPose, StageLayer, StageScene } from '../stage'

const BASE = '/assets/kid/layers/'
/** 그림은 장면에 놓이는 크기의 1.5배다 */
const PX = 1.5
const TURN = Math.PI * 2

export type RiverStep = 'cloud' | 'last' | 'open' | 'play'
const STEPS: RiverStep[] = ['cloud', 'last', 'open', 'play']
/** 강을 건너는 이. 장면에 놓이는 자리와 크기, pixels는 그림 너비(px), foot은 발이나 배가 닿는 높이(0 위~1 아래) */
export type Actor = { url: string; x: number; y: number; w: number; h: number; pixels: number; foot: number }

/** 그림 키와 자리: x, y, 너비, 높이 */
type Art = [key: string, x: number, y: number, w: number, h: number]
const CLOUDS: Art[] = [
  ['p66c96c51fa', 0, 0, 498, 325], ['p7052d8db06', 312, 0, 716, 317], ['pab598da6a8', 782, 0, 412, 315], ['p822511c4bc', 0, 122, 408, 482],
  ['pd520bd68ba', 812, 122, 382, 449], ['pe45f6c7a13', 542, 62, 596, 392], ['p41bca8bdcb', 572, 277, 622, 424], ['p5fc7fc724f', 0, 382, 398, 417],
  ['p80acded376', 882, 412, 312, 405], ['p759ee41471', 232, 497, 556, 337], ['pcdb266ce91', 0, 582, 508, 252], ['p8b40ff5921', 312, 632, 676, 202],
  ['p626210f678', 782, 582, 412, 252],
]
/** 일반 구름이 모두 걷혀야 실에 매달린 마지막 구름이 내려온다 */
const BEHIND_CAPTION = 11 // 구름 12는 대사와 종이 틀 아래에 완전히 가려진다.
export const ENOUGH = CLOUDS.length - 1
/** 강은 화면보다 이만큼 더 넓다. 나아간 만큼 배경과 물결이 뒤로 흐르고, 다 건너면 건너편이 보인다 */
export const FAR = 816
const WAVES: Art[] = [['river-wave-0', 150, 564, 643 + FAR, 270], ['river-wave-1', 150, 569, 643 + FAR, 265], ['river-wave-2', 150, 604, 643 + FAR, 230], ['river-wave-3', 150, 638, 643 + FAR, 196]]
/** 한 번 만질 때 더해지는 빠르기(px/초)와, 1초마다 느려지는 정도 */
const PUSH = 270
const DRAG = 1.25
/** 만지지 않아도 흘러가는 빠르기. 3초 넘게 만지지 않으면 1초마다 GUST씩, 6초까지 빨라진다 */
const DRIFT = 55
const GUST = 12
/** 처음 떠나기 전에 쉬는 때와, 닿은 뒤 책으로 넘어가기 전에 기뻐하는 때(초) */
const REST = 1.2
const CHEER = 2.6
/** 닿으면 주인공이 내려서는 곳: 집 앞 풀밭 */
const SHORE = [975, 512]
/** 만질 때 배나 고래의 뒤와 앞에서 튀는 물(발치에 놓일 x), 고래가 뿜는 물 */
const SPLASHES = { boat: { stern: 200, bow: 770 }, whale: { stern: 345, bow: 770 } }
const SPOUT: Art = ['river-spout', 475, 285, 170, 170]
const LAST: Art = ['p3e5766a353', 139, 80, 936, 617]
const STRING: Art = ['pb18c0e2f29', 497, 0, 276, 256]
/** 마지막 구름이 매달린 곳 */
const HOOK: [number, number] = [635, 0]
const BURST: [number, number] = [607, 378]
/** 마지막 구름이 걷힐 때 흩어지는 작은 구름. 앞에서 걷은 구름 셋(순서 → 가는 곳)도 함께 흩어진다 */
const PUFF: Art = ['p85f9eec39b', 244, 162, 226, 157]
const PUFFS: Record<number, [number, number]> = { 5: [1225, 270], 6: [1235, 600], 9: [-20, 480] }
/** 폴짝 뛸 때 함께 나오는 것 */
const MARK: Art = ['p6f7f22cfb9', 616, 352, 154, 70]
const WORD: Art = ['pa8855c29c2', 799, 155, 202, 102]
const SPARKS: Art[] = [['p924d44ab4f', 552, 151, 52, 56], ['p217232019a', 539, 281, 42, 44], ['pfc41a36206', 609, 118, 38, 41]]

const part = (t: number, from: number, length: number) => Math.min(1, Math.max(0, (t - from) / length))
const mix = (a: number, b: number, k: number) => a + (b - a) * k
/** 조금 지나쳤다가 돌아온다 */
const settle = (k: number) => 1 + 2.7 * (k - 1) ** 3 + 1.7 * (k - 1) ** 2
/** 0 → 1 → 0 */
const arc = (k: number) => Math.sin(k * Math.PI)

/** 그림을 놓는다. 기준점은 따로 정하지 않으면 그림 가운데다 */
const place = (name: string, [key, x, y, w, h]: Art, [px, py] = [x + w / 2, y + h / 2]): StageLayer => ({ url: `${BASE}${key}.webp`, name, pivotPx: [(px - x) * PX, (py - y) * PX], position: [px, py], height: h })
const stand = (name: string, { url, x, y, w, h, pixels, foot }: Actor): StageLayer => ({ url, name, pivotPx: [pixels / 2, ((h * pixels) / w) * foot], position: [x + w / 2, y + h * foot], height: h })

/** 구름이 비켜나는 쪽: 화면 가운데에서 먼 쪽 */
const away = ([, x, y, w, h]: Art) => {
  const [dx, dy] = [x + w / 2 - 597, y + h / 2 - 417]
  const far = Math.hypot(dx, dy) || 1
  return [(dx / far) * 420, (dy / far) * 420]
}

type Touch = { at: number; count: number }
/** 뛰기와 춤이 이어지는 때(초). 움직이는 동안 다시 만진 것은 세지 않는다 */
const HOP = 0.7
const DANCE = 1.1

/** rider는 고른 동화의 주인공, friend는 도와주러 온 새 친구(고래나 아이가 그린 그림). boat가 있으면 둘이 나란히 타고, shift만큼 옮겨 선 주인공을 꾸밈이 따라간다. first는 처음 보여 줄 단계, onLand는 다 건너고 기뻐한 뒤에 부른다 */
export function cloudRiver({ rider, friend, boat, shift: [shiftX, shiftY] = [0, 0], first, onLand }: { rider: Actor; friend: Actor; boat?: Actor; shift?: number[]; first: RiverStep; onLand?: () => void }) {
  const beside = ([key, x, y, w, h]: Art): Art => [key, x + shiftX, y + shiftY, w, h]
  let now = 0
  /** 단계마다 들어온 때. 지나온 단계는 오래전에 끝난 것으로 본다 */
  const entered = new Map(STEPS.slice(0, STEPS.indexOf(first) + 1).map((step) => [step, -99]))
  const since = (step: RiverStep) => now - (entered.get(step) ?? Infinity)
  /** 구름 순서 → 걷힌 때 */
  const swept = new Map<number, number>()
  const touched: Record<'rider' | 'friend', Touch> = { rider: { at: -99, count: 0 }, friend: { at: -99, count: 0 } }
  const splashes = Object.entries(SPLASHES[boat ? 'boat' : 'whale'])
  /** 나아간 거리와 빠르기, 화면이 뒤따라간 거리 */
  let sailed = 0
  let speed = 0
  let seen = 0
  /** 마지막으로 만지고 지난 때와, 그때 */
  let idle = 0
  let pushed = -99
  /** 건너편에 닿은 때와, 닿았다고 알렸는지 */
  let landed = Infinity
  let told = false

  let popped: number | undefined
  const masks = new Map<string, ReturnType<typeof paperMask>>()
  const paper = (name: string, art: Art, pivot?: [number, number]): StageLayer => ({
    ...place(name, art, pivot),
    onBitmap: (bitmap) => masks.set(name, paperMask(bitmap, true)),
  })
  const layers: StageLayer[] = [
    place('back', ['river-wide', 0, 0, 1194 + FAR, 834]),
    boat ? stand('boat', boat) : place('spout', SPOUT, [560, 455]),
    stand('rider', rider),
    stand('friend', friend),
    ...WAVES.slice(0, 2).map((art, i) => place(`wave-${i}`, art)),
    ...splashes.map(([name, x]) => place(name, ['river-splash', x - 80, 500, 160, 120], [x, 610])),
    ...WAVES.slice(2).map((art, i) => place(`wave-${i + 2}`, art)),
    place('mark', beside(MARK)),
    // 구름 6·7을 겹쳐 만든 불투명한 바탕. 문지르기 판정은 앞쪽 CLOUDS만 받는다.
    place('cover', ['cloud-cover', 0, 0, 1194, 834]),
    place('string', STRING, HOOK),
    paper('last', LAST, HOOK),
    ...CLOUDS.map((art, i) => paper(`cloud-${i}`, art)),
    place('puff', PUFF),
    place('word', beside(WORD)),
    ...SPARKS.map((art, i) => place(`spark-${i}`, beside(art))),
  ]
  const home = Object.fromEntries(layers.map(({ name, position }) => [name, position]))

  /** 지난 프레임부터 dt초만큼 나아간다 */
  const sail = (dt: number) => {
    if (!entered.has('play')) return
    idle += dt
    const drift = sailed || idle > REST ? DRIFT + GUST * Math.min(6, Math.max(0, idle - 3)) : 0
    speed = Math.max(drift, speed * Math.exp(-DRAG * dt))
    // 건너편에 가까워지면 느려져 살며시 닿는다
    sailed = Math.min(FAR, sailed + Math.min(speed, (FAR - sailed) * 2.6 + 14) * dt)
    seen += (sailed - seen) * (1 - Math.exp(-2.6 * dt))
    if (sailed === FAR) landed = Math.min(landed, now)
    if (told || now - landed < CHEER) return
    told = true
    onLand?.()
  }

  const pose = () => {
    const poses: Record<string, LayerPose> = {}
    const put = (name: string, dx = 0, dy = 0, rotation = 0, scale = 1, opacity = 1) => {
      poses[name] = { position: [home[name][0] + dx, home[name][1] + dy], rotation, scale, opacity }
    }
    const [last, open, play] = [since('last'), since('open'), since('play')]
    // 물결은 아래와 옆이 잘린 그림이라 위아래로만 출렁인다. 테두리(0)와 하늘 물결(1)은 한 장처럼 움직인다
    put('back', -seen)
    WAVES.forEach((_, i) => put(`wave-${i}`, -seen, 4 * Math.sin(now * 1.6 + Math.max(0, i - 1) * 1.1)))

    // 새 친구나 배는 물 위에서 살랑이고, 위에 탄 이가 함께 움직인다. 친구를 만지면 고래는 주인공을 태운 채, 배에 탄 그림은 혼자 폴짝 뛴다
    const nod = part(now, touched.friend.at, HOP)
    const [nodTilt, nodLift] = [5 * Math.sin(nod * TURN), -arc(nod)]
    // 힘차게 나아갈 때는 앞이 들리고 화면보다 조금 앞서간다
    const run = landed < Infinity ? 0 : Math.min(1, Math.max(0, speed - DRIFT) / PUSH)
    const surge = sailed - seen
    const tilt = 1.4 * Math.sin(now * 1.3) - 4 * run + (boat ? 0 : nodTilt)
    const lift = 5 * Math.sin(now * 1.7) + 4 * run * Math.sin(now * 7) + (boat ? 0 : 22 * nodLift) - 16 * arc(part(open, 0.25, 0.5))
    const float = boat ? 'boat' : 'friend'
    put(float, surge, lift, tilt)
    const turn = (tilt * TURN) / 360
    const seatOf = (name: string) => {
      const [sx, sy] = [home[name][0] - home[float][0], home[name][1] - home[float][1]]
      return [sx * Math.cos(turn) - sy * Math.sin(turn) - sx + surge, sx * Math.sin(turn) + sy * Math.cos(turn) - sy + lift]
    }
    if (boat) {
      const [x, y] = seatOf('friend')
      // 닿으면 그림도 두 번 기뻐 뛴다
      put('friend', x, y + 46 * nodLift - 34 * Math.abs(arc(2 * part(now, landed + 0.9, 1.25))), tilt + nodTilt)
    }
    const [seatX, seatY] = seatOf('rider')

    // 주인공을 만지면 폴짝, 다시 만지면 춤을 춘다
    const { at, count } = touched.rider
    const hops = count % 2 === 1
    const hop = hops ? part(now, at, HOP) : 0
    const dance = hops ? 0 : part(now, at, DANCE)
    const beat = Math.sin(dance * TURN * 2)
    // 닿으면 건너편으로 폴짝 내려 한 번 더 뛴다
    const off = part(now, landed + 0.15, 0.75)
    const x = mix(seatX, SHORE[0] - home.rider[0], off)
    const y = mix(seatY, SHORE[1] - home.rider[1], off) - 120 * arc(off) - 50 * arc(part(now, landed + 1.15, 0.55))
    put('rider', x + 13 * beat, y - 62 * arc(hop) - 9 * Math.abs(beat), tilt * (1 - off) + 8 * Math.sin(off * TURN) + 5 * Math.sin(hop * TURN) + 6 * beat, 1 + 0.05 * arc(hop))
    // 만질 때마다 뒤와 앞에서 물이 튀고, 고래를 만지거나 다 건너면 고래가 물을 뿜는다
    splashes.forEach(([name], i) => {
      const k = part(now - pushed, 0.08 * i, 0.75)
      const to = [-70, 40][i]
      put(name, surge + to * k, 40 - 78 * arc(k), to * 0.12 * k, 0.5 + 0.5 * arc(Math.min(k, 0.5)), Math.min(1, 6 * k, 3 * (1 - k)))
    })
    if (!boat) {
      const up = Math.min(1, 1.6 * Math.max(arc(part(now, touched.friend.at, 1.3)), arc(part(now, landed + 0.9, 1.6))))
      put('spout', surge, lift + 120 * (1 - up), tilt, 0.7 + 0.3 * up, Math.min(1, up * 3))
    }
    // 소리말은 읽을 수 있게 뛰고 난 뒤에도 잠깐 남는다
    const word = hops ? now - at : -1
    put('word', x - seatX + surge, y - seatY, -3, 0.5 + 0.5 * settle(part(word, 0.08, 0.3)), part(word, 0.08, 0.1) * (1 - part(word, 1.3, 0.25)))
    put('mark', x - seatX + surge, y - seatY, 0, 0.8 + 0.2 * hop, hops ? arc(hop) : 0)
    SPARKS.forEach((_, i) => {
      const k = part(now - at, 0.15 + i * 0.12, 0.8)
      put(`spark-${i}`, x - seatX + surge, y - seatY - 14 * k, 40 * k, 0.5 + 0.6 * arc(k), arc(k))
    })

    CLOUDS.forEach((art, i) => {
      const gone = part(now, swept.get(i) ?? now - last + i * 0.04, 0.75)
      const [dx, dy] = away(art)
      const fly = gone * gone
      put(`cloud-${i}`, dx * fly + 4 * Math.sin(now * 0.9 + i * 1.7), dy * fly + 3 * Math.sin(now * 1.2 + i), 0, 1 + 0.08 * arc(gone), 1 - part(gone, 0.45, 0.55))
    })

    // 서버와 화면 준비가 끝나 open에 들어갈 때만 강을 드러낸다.
    put('cover', 0, 0, 0, 1, 1 - part(open, 0, 0.3))

    // 마지막 구름은 실에 매달려 내려오고, 누르면 퐁 사라지며 작은 구름으로 흩어진다
    const down = (settle(part(last, 0.05, 0.85)) - 1) * 760
    const swing = 1.2 * Math.sin(now * 1.4)
    const pop = popped === undefined ? open : now - popped
    put('string', 0, down - 320 * part(pop, 0.05, 0.4), swing)
    put('last', 0, down, swing, 1 + 0.1 * part(pop, 0, 0.3), 1 - part(pop, 0, 0.3))
    const spread = settle(part(open, 0, 0.7))
    const out = part(play, 0, 0.9) ** 2
    const scatter = (name: string, [x, y]: number[]) => {
      const [fromX, fromY] = [BURST[0] - home[name][0], BURST[1] - home[name][1]]
      const [toX, toY] = [x - home[name][0], y - home[name][1]]
      const side = Math.sign(toX - fromX) * 260 * out
      put(name, mix(fromX, toX, spread) + side, mix(fromY, toY, spread) + 4 * Math.sin(now * 1.2 + x), 0, mix(0.4, 0.95, spread), part(open, 0, 0.15) * (1 - out))
    }
    // 배에 선 그림은 고래보다 키가 커서, 얼굴을 가리지 않게 더 위로 간다
    scatter('puff', [home.puff[0], home.puff[1] - (boat ? 100 : 0)])
    if (open >= 0) for (const [i, to] of Object.entries(PUFFS)) scatter(`cloud-${i}`, to)
    return poses
  }

  const start = pose()
  let frame = start
  // 무대에서 실제로 그린 위치를 기준으로 종이의 불투명한 부분만 받는다.
  const hits = (name: string, art: Art, x: number, y: number, flat?: HTMLImageElement) => {
    const [, left, top, w, h] = art
    if (flat) {
      if (!flat.naturalWidth) return false
      if (!masks.has(name)) masks.set(name, paperMask(flat, false))
      return masks.get(name)!((x - left) / w, (y - top) / h)
    }
    const { position: [px, py], rotation } = frame[name]
    const angle = rotation * Math.PI / 180
    const dx = x - px
    const dy = y - py
    const u = dx * Math.cos(angle) + dy * Math.sin(angle) + home[name][0] - left
    const v = dy * Math.cos(angle) - dx * Math.sin(angle) + home[name][1] - top
    return masks.get(name)?.(u / w, v / h) ?? false
  }
  /** 안내와 입력이 같은 맨 앞 종이를 찾도록, 찾기와 걷기를 분리한다. */
  const cloudAt = (x: number, y: number, still = false, flat?: (index: number) => HTMLImageElement | undefined) => {
    for (let i = CLOUDS.length - 1; i >= 0; i--) {
      if (i === BEHIND_CAPTION || swept.has(i)) continue
      const image = flat?.(i + 1)
      if (still && !image) continue
      if (hits(`cloud-${i}`, CLOUDS[i], x, y, image)) return i + 1
    }
    return 0
  }
  const scene: StageScene = {
    width: 1194,
    height: 834,
    layers: layers.map((layer) => ({ ...layer, position: start[layer.name!]?.position ?? layer.position, opacity: start[layer.name!]?.opacity })),
    motion: {
      duration: Infinity,
      poseAt(seconds) {
        sail(Math.min(0.1, Math.max(0, seconds - now)))
        now = seconds
        frame = pose()
        return frame
      },
    },
  }
  return {
    scene,
    /** 다음 단계로 간다. 이미 지난 단계면 그대로다 */
    enter(step: RiverStep) {
      for (const one of STEPS.slice(0, STEPS.indexOf(step) + 1)) if (!entered.has(one)) entered.set(one, now)
      // 다 건너고 책을 기다리다 홈에 다녀왔으면 다시 알린다
      if (told) [told, landed] = [false, now - CHEER + 1]
    },
    cloudAt,
    /** 실제 종이를 우선하고 빗나간 경우에만 가장자리 5px 이내에서 한 장을 찾는다. */
    sweep(x: number, y: number, still = false, flat?: (index: number) => HTMLImageElement | undefined) {
      let cloud = cloudAt(x, y, still, flat)
      if (!cloud) {
        for (const [dx, dy] of [[5, 0], [-5, 0], [0, 5], [0, -5], [3, 3], [-3, 3], [3, -3], [-3, -3]]) {
          cloud = cloudAt(x + dx, y + dy, still, flat)
          if (cloud) break
        }
      }
      if (cloud) swept.set(cloud - 1, now)
      return cloud
    },
    pop(x: number, y: number, flat?: HTMLImageElement) {
      if (popped !== undefined || !hits('last', LAST, x, y, flat)) return false
      popped = now
      return true
    },
    progress: () => (popped !== undefined ? 1 : (entered.has('last') ? ENOUGH : swept.size) / (ENOUGH + 1)),
    /** 다 걷기까지 얼마나 걷었는지 0~1 */
    cleared: () => Math.min(1, swept.size / ENOUGH),
    /** 주인공이나 새 친구를 만졌다. 건너는 중이면 그만큼 힘차게 나아간다 */
    touch(who: 'rider' | 'friend') {
      const was = touched[who]
      if (now - was.at < (who === 'rider' && was.count % 2 === 0 ? DANCE : HOP)) return
      // 건너편으로 내리는 중에는 뛰지 않는다
      if (who === 'rider' && now > landed && now < landed + 1.7) return
      touched[who] = { at: now, count: was.count + 1 }
      if (landed < Infinity) return
      speed += PUSH
      idle = 0
      pushed = now
    },
  }
}
export type CloudRiver = ReturnType<typeof cloudRiver>
