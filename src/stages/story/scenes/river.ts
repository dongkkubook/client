// 강 건너기(SCR-07A): 새 친구를 탄 주인공을 만질 때마다 강을 건너간다. 아이가 그린 친구는 주인공과 나란히 배를 탄다.
// 손길에 따라 달라지므로 끝나는 때가 없고(duration: Infinity), 프레임마다 지금 모습을 셈한다. 좌표는 1194×834 기준이다.
import { arc, mix, part, settle } from '../../math'
import { place, type Art } from '../place'
import type { LayerPose, StageLayer, StageMotion, StageScene } from '../stage'

const TURN = Math.PI * 2

/** 가려져 있다 → 드러난다 → 건넌다 */
export type RiverStep = 'covered' | 'open' | 'play'
const STEPS: RiverStep[] = ['covered', 'open', 'play']
/** 강이 드러날 때까지 앞을 가리는 것. 무엇이 어떻게 가리고 걷히는지 강은 모른다 */
export type Cover = { layers: StageLayer[]; poseAt: StageMotion['poseAt'] }
/** 강을 건너는 이. 장면에 놓이는 자리와 크기, pixels는 그림 너비(px), foot은 발이나 배가 닿는 높이(0 위~1 아래) */
export type Actor = { url: string; x: number; y: number; w: number; h: number; pixels: number; foot: number }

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
/** 폴짝 뛸 때 함께 나오는 것 */
const MARK: Art = ['p6f7f22cfb9', 616, 352, 154, 70]
const WORD: Art = ['pa8855c29c2', 799, 155, 202, 102]
const SPARKS: Art[] = [['p924d44ab4f', 552, 151, 52, 56], ['p217232019a', 539, 281, 42, 44], ['pfc41a36206', 609, 118, 38, 41]]

const stand = (name: string, { url, x, y, w, h, pixels, foot }: Actor): StageLayer => ({ url, name, pivotPx: [pixels / 2, ((h * pixels) / w) * foot], position: [x + w / 2, y + h * foot], height: h })

type Touch = { at: number; count: number }
/** 뛰기와 춤이 이어지는 때(초). 움직이는 동안 다시 만진 것은 세지 않는다 */
const HOP = 0.7
const DANCE = 1.1

/** rider는 고른 동화의 주인공, friend는 도와주러 온 새 친구(고래나 아이가 그린 그림). boat가 있으면 둘이 나란히 타고, shift만큼 옮겨 선 주인공을 꾸밈이 따라간다. first는 처음 보여 줄 단계, cover는 앞을 가리는 것, onLand는 다 건너고 기뻐한 뒤에 부른다 */
export function createRiver({ rider, friend, boat, shift: [shiftX, shiftY] = [0, 0], first, cover, onLand }: { rider: Actor; friend: Actor; boat?: Actor; shift?: number[]; first: RiverStep; cover?: Cover; onLand?: () => void }) {
  const beside = ([key, x, y, w, h]: Art): Art => [key, x + shiftX, y + shiftY, w, h]
  let now = 0
  /** 단계마다 들어온 때. 지나온 단계는 오래전에 끝난 것으로 본다 */
  const entered = new Map(STEPS.slice(0, STEPS.indexOf(first) + 1).map((step) => [step, -99]))
  const since = (step: RiverStep) => now - (entered.get(step) ?? Infinity)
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

  const layers: StageLayer[] = [
    place('back', ['river-wide', 0, 0, 1194 + FAR, 834]),
    boat ? stand('boat', boat) : place('spout', SPOUT, [560, 455]),
    stand('rider', rider),
    stand('friend', friend),
    ...WAVES.slice(0, 2).map((art, i) => place(`wave-${i}`, art)),
    ...splashes.map(([name, x]) => place(name, ['river-splash', x - 80, 500, 160, 120], [x, 610])),
    ...WAVES.slice(2).map((art, i) => place(`wave-${i + 2}`, art)),
    place('mark', beside(MARK)),
    ...(cover?.layers ?? []),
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
    const poses: Record<string, LayerPose> = { ...cover?.poseAt(now) }
    const put = (name: string, dx = 0, dy = 0, rotation = 0, scale = 1, opacity = 1) => {
      poses[name] = { position: [home[name][0] + dx, home[name][1] + dy], rotation, scale, opacity }
    }
    const open = since('open')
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
        sail(Math.min(0.1, Math.max(0, seconds - now)))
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
      // 다 건너고 책을 기다리다 홈에 다녀왔으면 다시 알린다
      if (told) [told, landed] = [false, now - CHEER + 1]
    },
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
export type River = ReturnType<typeof createRiver>
