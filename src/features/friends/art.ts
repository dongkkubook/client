// 아이가 그린 친구 한 명: 오려 낸 그림, 가위가 지나갈 길, 뒤에 둘 크레파스 종이의 색.
import { PAPER, replay, type Command } from '../../drawing-engine'
import { DRAWN_SPOTS, FRIEND_ART, HELLO_SPOT, type DrawnSpot, type FriendArt } from './draw'
import { cutOut, evenly, fitIn, PEN_COLORS, sheet, toBlob, type Cutout } from '../drawing'
import { drawnId } from './picks'

const [SKY, YELLOW, APRICOT, GREEN] = ['p65664150fc', 'friend-light-yellow', 'friend-light-apricot', 'friend-light-green']
/** 그림에 가장 많은 색과 잘 구별되는 크레파스 종이. 빨강·주황·분홍·살구에는 하늘, 초록에는 살구, 노랑·갈색에는 초록, 나머지와 고르기 어려울 때는 노랑 */
const LIGHTS: Partial<Record<(typeof PEN_COLORS)[number][0], string>> = { '#E85A4F': SKY, '#F39237': SKY, '#F28FB0': SKY, '#F7C6A0': SKY, '#4DA151': APRICOT, '#F9CE56': GREEN, '#8A5A3C': GREEN }
const PENS = PEN_COLORS.map(([hex, color]) => ({ color, light: LIGHTS[hex] ?? YELLOW, rgb: [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16)) }))

/** 그림에 가장 많은 색의 이름과 그 색에 맞는 크레파스 종이. 진하게 칠한 곳일수록 많이 센다. 아무것도 없으면 이름이 비어 있다 */
export function mostOf(data: Uint8ClampedArray): { color: string; light: string } {
  const count = PENS.map(() => 0)
  for (let i = 0; i < data.length; i += 4) {
    if (!data[i + 3]) continue
    const far = PENS.map(({ rgb }) => rgb.reduce((sum, v, axis) => sum + (v - data[i + axis]) ** 2, 0))
    count[far.indexOf(Math.min(...far))] += data[i + 3]
  }
  const most = Math.max(...count)
  return most ? PENS[count.indexOf(most)] : { color: '', light: YELLOW }
}

/** 입체 홈의 바닥에 서는 그림. 뒤에 "~<그림 번호>"가 붙는다 */
const FLOOR_ART = 'friend-mine'
/** 색을 셀 때 도화지를 이만큼 줄여서 본다 */
const PEEK = 0.15

export type MadeFriend = FriendArt & { cut: Cutout; commands: Command[] }

/** 떨어진 조각까지 한 장으로 오린다. 어느 화면에서나 같은 모습이다 */
const cutWhole = (commands: readonly Command[]) => cutOut([...commands], undefined, true)

/** 친구를 뺀 그림이나 빈 바탕에 아이 그림을 세운다 */
export function put(cut: Cutout, { box, size = [0, 0], flat }: DrawnSpot, page?: ImageBitmap) {
  const { canvas, pen } = sheet(page?.width ?? size[0], page?.height ?? size[1])!
  if (page) pen.drawImage(page, 0, 0)
  pen.drawImage(cut.image, ...fitIn(cut, box, flat))
  return canvas
}
/** 엔진 밖에서 쓰는 그린 친구의 그림 주소 */
const urlAt = (spot: DrawnSpot) => (commands: readonly Command[]) => {
  const cut = cutWhole(commands)
  return cut ? put(cut, spot).toDataURL('image/webp') : ''
}
/** 세로 회전 안내에 서는 그림 */
export const standUrl = urlAt(DRAWN_SPOTS['friend-stand'])
/** 빈 대화창(say-bubble-mine)과 크기가 같아 그대로 겹치면 되는 그림 */
export const bubbleUrl = urlAt({ ...DRAWN_SPOTS['say-bubble-mine'], size: [1512, 482] })

/** 입체 홈의 바닥에 선 콩이만 한 크기(장면의 단위): 가운데 x, 가운데 y, 너비, 높이. 바닥은 y가 0인 곳이다 */
const FLOOR: DrawnSpot['box'] = [0, -112, 205, 206]
/** 입체 홈에서 종이 옆면을 두르는 점의 수 */
const EDGE = 120

/** 그림 번호. 엔진을 새로 만들어도 앞의 그림과 겹치지 않게 이어서 센다 */
let count = 0

/** drawings는 지금 아이가 그린 친구들과 주인공의 그림, keep은 새로 오린 그림과 그림에 가장 많은 색의 이름을 적어 두는 곳이다. hero면 이젤에서 그린 주인공이라 내 친구가 되지 않는다 */
export function createFriendArt({ drawings, keep }: { drawings: () => ReadonlyMap<string, readonly Command[]>; keep: (id: string, commands: Command[], hero: boolean, color: string) => void }) {
  let made: MadeFriend | undefined
  const cuts = new Map<string, Cutout | null>()
  const cutOf = (id: string) => {
    const commands = drawings().get(id)
    if (commands && !cuts.has(id)) cuts.set(id, cutWhole(commands))
    return cuts.get(id)
  }
  return {
    art: () => made,
    /** 그림을 오려 낸다. 빈 도화지이거나 캔버스를 못 쓰면 비운다 */
    take(commands: Command[] | null, hero = false) {
      made = undefined
      const cut = commands && cutWhole(commands)
      const small = sheet(PAPER.w * PEEK, PAPER.h * PEEK)
      if (!cut || !small) return
      replay(small.pen, commands, small.canvas.width, small.canvas.height)
      const { color, light } = mostOf(small.pen.getImageData(0, 0, small.canvas.width, small.canvas.height).data)
      made = { n: ++count, box: fitIn(cut, HELLO_SPOT, true), light, cut, commands: [...commands] }
      keep(drawnId(count), made.commands, hero, color)
      // 액자에 걸리지 않고 버린 그림은 오린 것도 버린다
      for (const id of cuts.keys()) if (!drawings().has(id)) cuts.delete(id)
      cuts.set(drawnId(count), cut)
    },
    /** 그림 파일을 받을 때 끼어든다 (images.ts, 입체 홈) */
    async dress(key: string, load: () => Promise<Blob>) {
      const [file, n] = key.split('~')
      const cut = n && cutOf(drawnId(n))
      if (!cut) return load()
      if (file === FRIEND_ART || file === FLOOR_ART) return toBlob(cut.image)
      const spot = DRAWN_SPOTS[file]
      if (!spot) return load()
      const page = spot.size ? undefined : await createImageBitmap(await load())
      const canvas = put(cut, spot, page)
      page?.close()
      return toBlob(canvas)
    },
    /** 입체 홈의 바닥에 세울 때의 크기와, 종이 옆면을 두르는 선. 위로 갈수록 y가 크다 */
    piece(name: string) {
      const [file, n] = name.split('~')
      const cut = file === FLOOR_ART && cutOf(drawnId(n))
      if (!cut) return undefined
      const [x, y, w, h] = fitIn(cut, FLOOR)
      const ring = evenly(cut.joined!.edge, EDGE).map(([px, py]) => [x + (px / cut.image.width) * w, -y - (py / cut.image.height) * h]).reverse()
      return { x, y: -y, w, h, c: [[...ring, ring[0]]] }
    },
  }
}
export type FriendArtMaker = Pick<ReturnType<typeof createFriendArt>, 'art' | 'take'>
