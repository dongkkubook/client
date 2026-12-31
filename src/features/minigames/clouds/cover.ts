// 구름 걷기(SCR-06A·B·C): 무대를 덮은 구름을 문질러 걷고, 마지막 구름을 터뜨린다. 뒤에 무엇이 있는지는 모른다. 좌표는 1194×834 기준이다.
import { arc, mix, part, settle } from '../../../stages/math'
import { place, type Art } from '../../../stages/story/place'
import type { LayerPose, StageLayer } from '../../../stages/story/stage'
import { CLOUD_COVER, CLOUD_STEPS, type CloudStep } from './names'
import { paperMask } from './paperMask'

const CLOUDS: Art[] = [
  ['p66c96c51fa', 0, 0, 498, 325], ['p7052d8db06', 312, 0, 716, 317], ['pab598da6a8', 782, 0, 412, 315], ['p822511c4bc', 0, 122, 408, 482],
  ['pd520bd68ba', 812, 122, 382, 449], ['pe45f6c7a13', 542, 62, 596, 392], ['p41bca8bdcb', 572, 277, 622, 424], ['p5fc7fc724f', 0, 382, 398, 417],
  ['p80acded376', 882, 412, 312, 405], ['p759ee41471', 232, 497, 556, 337], ['pcdb266ce91', 0, 582, 508, 252], ['p8b40ff5921', 312, 632, 676, 202],
  ['p626210f678', 782, 582, 412, 252],
]
/** 일반 구름이 모두 걷혀야 실에 매달린 마지막 구름이 내려온다 */
const BEHIND_CAPTION = 11 // 구름 12는 대사와 종이 틀 아래에 완전히 가려진다.
export const ENOUGH = CLOUDS.length - 1
const LAST: Art = ['p3e5766a353', 139, 80, 936, 617]
const STRING: Art = ['pb18c0e2f29', 497, 0, 276, 256]
/** 마지막 구름이 매달린 곳 */
const HOOK: [number, number] = [635, 0]
const BURST: [number, number] = [607, 378]
/** 마지막 구름이 걷힐 때 흩어지는 작은 구름. 앞에서 걷은 구름 셋(순서 → 가는 곳)도 함께 흩어진다 */
const PUFF: Art = ['p85f9eec39b', 244, 162, 226, 157]
const PUFFS: Record<number, [number, number]> = { 5: [1225, 270], 6: [1235, 600], 9: [-20, 480] }

/** 구름이 비켜나는 쪽: 화면 가운데에서 먼 쪽 */
const away = ([, x, y, w, h]: Art) => {
  const [dx, dy] = [x + w / 2 - 597, y + h / 2 - 417]
  const far = Math.hypot(dx, dy) || 1
  return [(dx / far) * 420, (dy / far) * 420]
}

/** first는 처음 보여 줄 단계. 흩어진 작은 구름은 puffUp만큼 위로 간다 */
export function createClouds({ first, puffUp = 0 }: { first: CloudStep; puffUp?: number }) {
  let now = 0
  /** 단계마다 들어온 때. 지나온 단계는 오래전에 끝난 것으로 본다 */
  const entered = new Map(CLOUD_STEPS.slice(0, CLOUD_STEPS.indexOf(first) + 1).map((step) => [step, -99]))
  const since = (step: CloudStep) => now - (entered.get(step) ?? Infinity)
  /** 구름 순서 → 걷힌 때 */
  const swept = new Map<number, number>()
  let popped: number | undefined
  const masks = new Map<string, ReturnType<typeof paperMask>>()
  const paper = (name: string, art: Art, pivot?: [number, number]): StageLayer => ({
    ...place(name, art, pivot),
    onBitmap: (bitmap) => masks.set(name, paperMask(bitmap, true)),
  })
  const layers: StageLayer[] = [
    // 구름 6·7을 겹쳐 만든 불투명한 바탕. 문지르기 판정은 앞쪽 CLOUDS만 받는다.
    place('cover', [CLOUD_COVER, 0, 0, 1194, 834]),
    place('string', STRING, HOOK),
    paper('last', LAST, HOOK),
    ...CLOUDS.map((art, i) => paper(`cloud-${i}`, art)),
    place('puff', PUFF),
  ]
  const home = Object.fromEntries(layers.map(({ name, position }) => [name, position]))

  const pose = () => {
    const poses: Record<string, LayerPose> = {}
    const put = (name: string, dx = 0, dy = 0, rotation = 0, scale = 1, opacity = 1) => {
      poses[name] = { position: [home[name][0] + dx, home[name][1] + dy], rotation, scale, opacity }
    }
    const [last, open, play] = [since('last'), since('open'), since('play')]
    CLOUDS.forEach((art, i) => {
      const gone = part(now, swept.get(i) ?? now - last + i * 0.04, 0.75)
      const [dx, dy] = away(art)
      const fly = gone * gone
      put(`cloud-${i}`, dx * fly + 4 * Math.sin(now * 0.9 + i * 1.7), dy * fly + 3 * Math.sin(now * 1.2 + i), 0, 1 + 0.08 * arc(gone), 1 - part(gone, 0.45, 0.55))
    })

    // 서버와 화면 준비가 끝나 open에 들어갈 때만 뒤를 드러낸다.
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
    scatter('puff', [home.puff[0], home.puff[1] - puffUp])
    if (open >= 0) for (const [i, to] of Object.entries(PUFFS)) scatter(`cloud-${i}`, to)
    return poses
  }

  let frame = pose()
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
  return {
    layers,
    poseAt(seconds: number) {
      now = seconds
      return (frame = pose())
    },
    /** 다음 단계로 간다. 이미 지난 단계면 그대로다 */
    enter(step: CloudStep) {
      // 서버 장면이 먼저 열리면 마지막 구름과 흩어지는 연출도 끝난 상태로 넘긴다.
      if (step === 'play' && !entered.has('open')) {
        swept.clear()
        popped = undefined
        for (const one of CLOUD_STEPS) entered.set(one, now - 99)
        return
      }
      for (const one of CLOUD_STEPS.slice(0, CLOUD_STEPS.indexOf(step) + 1)) if (!entered.has(one)) entered.set(one, now)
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
  }
}
export type Clouds = ReturnType<typeof createClouds>
