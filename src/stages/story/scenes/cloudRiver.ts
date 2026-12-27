// 이야기의 구름과 장면 꾸미기(SCR-06A·B·C, SCR-07A): 구름을 문질러 걷으면 새 친구를 탄 주인공이 나타나고, 만지면 움직인다. 아이가 그린 친구는 주인공과 나란히 배를 탄다.
// 네 화면이 한 장면을 이어 쓴다. 손길에 따라 달라지므로 끝나는 때가 없고(duration: Infinity), 프레임마다 지금 모습을 셈한다. 좌표는 1194×834 기준이다.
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
/** 이만큼 걷으면 다 걷은 것으로 본다. 남은 구름은 스스로 비켜난다 */
export const ENOUGH = 10
const WAVES: Art[] = [['p81714f3091', 150, 564, 643, 270], ['p7f5ab92186', 150, 569, 643, 265], ['pdee64ec91d', 150, 604, 643, 230], ['peb8fe28893', 150, 638, 643, 196]]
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

/** rider는 고른 동화의 주인공, friend는 도와주러 온 새 친구(고래나 아이가 그린 그림). boat가 있으면 둘이 나란히 타고, shift만큼 옮겨 선 주인공을 꾸밈이 따라간다. first는 처음 보여 줄 단계 */
export function cloudRiver({ rider, friend, boat, shift: [shiftX, shiftY] = [0, 0], first }: { rider: Actor; friend: Actor; boat?: Actor; shift?: number[]; first: RiverStep }) {
  const beside = ([key, x, y, w, h]: Art): Art => [key, x + shiftX, y + shiftY, w, h]
  let now = 0
  /** 단계마다 들어온 때. 지나온 단계는 오래전에 끝난 것으로 본다 */
  const entered = new Map(STEPS.slice(0, STEPS.indexOf(first) + 1).map((step) => [step, -99]))
  const since = (step: RiverStep) => now - (entered.get(step) ?? Infinity)
  /** 구름 순서 → 걷힌 때 */
  const swept = new Map<number, number>()
  const touched: Record<'rider' | 'friend', Touch> = { rider: { at: -99, count: 0 }, friend: { at: -99, count: 0 } }

  const layers: StageLayer[] = [
    place('back', ['p8f862a23ec', 0, 0, 1194, 834]),
    ...(boat ? [stand('boat', boat)] : []),
    stand('rider', rider),
    stand('friend', friend),
    ...WAVES.map((art, i) => place(`wave-${i}`, art)),
    place('mark', beside(MARK)),
    place('string', STRING, HOOK),
    place('last', LAST, HOOK),
    ...CLOUDS.map((art, i) => place(`cloud-${i}`, art)),
    place('puff', PUFF),
    place('word', beside(WORD)),
    ...SPARKS.map((art, i) => place(`spark-${i}`, beside(art))),
  ]
  const home = Object.fromEntries(layers.map(({ name, position }) => [name, position]))

  const pose = () => {
    const poses: Record<string, LayerPose> = {}
    const put = (name: string, dx = 0, dy = 0, rotation = 0, scale = 1, opacity = 1) => {
      poses[name] = { position: [home[name][0] + dx, home[name][1] + dy], rotation, scale, opacity }
    }
    const [last, open, play] = [since('last'), since('open'), since('play')]
    // 물결은 아래와 옆이 잘린 그림이라 위아래로만 출렁인다. 테두리(0)와 하늘 물결(1)은 한 장처럼 움직인다
    WAVES.forEach((_, i) => put(`wave-${i}`, 0, 4 * Math.sin(now * 1.6 + Math.max(0, i - 1) * 1.1)))

    // 새 친구나 배는 물 위에서 살랑이고, 위에 탄 이가 함께 움직인다. 친구를 만지면 고래는 주인공을 태운 채, 배에 탄 그림은 혼자 폴짝 뛴다
    const nod = part(now, touched.friend.at, HOP)
    const [nodTilt, nodLift] = [5 * Math.sin(nod * TURN), -arc(nod)]
    const tilt = 1.4 * Math.sin(now * 1.3) + (boat ? 0 : nodTilt)
    const lift = 5 * Math.sin(now * 1.7) + (boat ? 0 : 22 * nodLift) - 16 * arc(part(open, 0.25, 0.5))
    const float = boat ? 'boat' : 'friend'
    put(float, 0, lift, tilt)
    const turn = (tilt * TURN) / 360
    const seatOf = (name: string) => {
      const [sx, sy] = [home[name][0] - home[float][0], home[name][1] - home[float][1]]
      return [sx * Math.cos(turn) - sy * Math.sin(turn) - sx, sx * Math.sin(turn) + sy * Math.cos(turn) - sy + lift]
    }
    if (boat) {
      const [x, y] = seatOf('friend')
      put('friend', x, y + 46 * nodLift, tilt + nodTilt)
    }
    const [seatX, seatY] = seatOf('rider')

    // 주인공을 만지면 폴짝, 다시 만지면 춤을 춘다
    const { at, count } = touched.rider
    const hops = count % 2 === 1
    const hop = hops ? part(now, at, HOP) : 0
    const dance = hops ? 0 : part(now, at, DANCE)
    const beat = Math.sin(dance * TURN * 2)
    put('rider', seatX + 13 * beat, seatY - 62 * arc(hop) - 9 * Math.abs(beat), tilt + 5 * Math.sin(hop * TURN) + 6 * beat, 1 + 0.05 * arc(hop))
    // 소리말은 읽을 수 있게 뛰고 난 뒤에도 잠깐 남는다
    const word = hops ? now - at : -1
    put('word', 0, 0, -3, 0.5 + 0.5 * settle(part(word, 0.08, 0.3)), part(word, 0.08, 0.1) * (1 - part(word, 1.3, 0.25)))
    put('mark', 0, 0, 0, 0.8 + 0.2 * hop, hops ? arc(hop) : 0)
    SPARKS.forEach((_, i) => {
      const k = part(now - at, 0.15 + i * 0.12, 0.8)
      put(`spark-${i}`, 0, -14 * k, 40 * k, 0.5 + 0.6 * arc(k), arc(k))
    })

    CLOUDS.forEach((art, i) => {
      const gone = part(now, swept.get(i) ?? now - last + i * 0.04, 0.75)
      const [dx, dy] = away(art)
      const fly = gone * gone
      put(`cloud-${i}`, dx * fly + 4 * Math.sin(now * 0.9 + i * 1.7), dy * fly + 3 * Math.sin(now * 1.2 + i), 0, 1 + 0.08 * arc(gone), 1 - part(gone, 0.45, 0.55))
    })

    // 마지막 구름은 실에 매달려 내려오고, 누르면 퐁 사라지며 작은 구름으로 흩어진다
    const down = (settle(part(last, 0.05, 0.85)) - 1) * 760
    const swing = 1.2 * Math.sin(now * 1.4)
    put('string', 0, down - 320 * part(open, 0.05, 0.4), swing)
    put('last', 0, down, swing, 1 + 0.1 * part(open, 0, 0.3), 1 - part(open, 0, 0.3))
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
  const scene: StageScene = {
    width: 1194,
    height: 834,
    layers: layers.map((layer) => ({ ...layer, position: start[layer.name!]?.position ?? layer.position, opacity: start[layer.name!]?.opacity })),
    motion: {
      duration: Infinity,
      poseAt(seconds) {
        now = seconds
        return pose()
      },
    },
  }
  return {
    scene,
    /** 다음 단계로 간다. 이미 지난 단계면 그대로다 */
    enter(step: RiverStep) {
      for (const one of STEPS.slice(0, STEPS.indexOf(step) + 1)) if (!entered.has(one)) entered.set(one, now)
    },
    /** 그 자리의 맨 위 구름을 걷고 몇 번째 구름인지(1부터) 돌려준다. 구름이 없으면 0이고, nearest면 가장 가까운 구름을 걷는다 */
    sweep(x: number, y: number, nearest = false) {
      const far = CLOUDS.map(([, left, top, w, h], i) => (swept.has(i) ? Infinity : ((x - left - w / 2) / (w / 2)) ** 2 + ((y - top - h / 2) / (h / 2)) ** 2))
      const under = far.map((one) => one < 1.3).lastIndexOf(true)
      const at = under < 0 && nearest && swept.size < CLOUDS.length ? far.indexOf(Math.min(...far)) : under
      if (at >= 0) swept.set(at, now)
      return at + 1
    },
    /** 다 걷기까지 얼마나 걷었는지 0~1 */
    cleared: () => Math.min(1, swept.size / ENOUGH),
    /** 주인공이나 새 친구를 만졌다 */
    touch(who: 'rider' | 'friend') {
      const was = touched[who]
      if (now - was.at < (who === 'rider' && was.count % 2 === 0 ? DANCE : HOP)) return
      touched[who] = { at: now, count: was.count + 1 }
    },
  }
}
export type CloudRiver = ReturnType<typeof cloudRiver>
