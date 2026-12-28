// 아이가 그린 친구 한 명: 오려 낸 그림, 가위가 지나갈 길, 뒤에 둘 크레파스 종이의 색.
import { PAPER, replay, type Command } from '../../../drawing-engine'
import { FRIEND_ART, HELLO_SPOT, type FriendArt } from '../data/drawFriend'
import { PEN_COLORS } from '../data/drawScreens'
import { cutOut, fitIn, sheet, toBlob, type Cutout } from './cutout'

const [SKY, YELLOW, APRICOT, GREEN] = ['p65664150fc', 'friend-light-yellow', 'friend-light-apricot', 'friend-light-green']
/** 그림에 가장 많은 색과 잘 구별되는 크레파스 종이. 빨강·주황·분홍·살구에는 하늘, 초록에는 살구, 노랑·갈색에는 초록, 나머지와 고르기 어려울 때는 노랑 */
const LIGHTS: Partial<Record<(typeof PEN_COLORS)[number][0], string>> = { '#E85A4F': SKY, '#F39237': SKY, '#F28FB0': SKY, '#F7C6A0': SKY, '#4DA151': APRICOT, '#F9CE56': GREEN, '#8A5A3C': GREEN }
const PENS = PEN_COLORS.map(([hex]) => ({ light: LIGHTS[hex] ?? YELLOW, rgb: [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16)) }))

/** 그림에 가장 많은 색을 보고 크레파스 종이를 고른다 */
export function lightOf(data: Uint8ClampedArray): string {
  const count = PENS.map(() => 0)
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] < 128) continue
    const far = PENS.map(({ rgb }) => rgb.reduce((sum, v, axis) => sum + (v - data[i + axis]) ** 2, 0))
    count[far.indexOf(Math.min(...far))]++
  }
  const most = Math.max(...count)
  return most ? PENS[count.indexOf(most)].light : YELLOW
}

/** 색을 셀 때 도화지를 이만큼 줄여서 본다 */
const PEEK = 0.15

export type MadeFriend = FriendArt & { cut: Cutout; commands: Command[] }

export function createFriendArt() {
  let made: MadeFriend | undefined
  let count = 0
  return {
    art: () => made,
    /** 그림을 오려 낸다. 빈 도화지이거나 캔버스를 못 쓰면 비운다 */
    take(commands: Command[] | null) {
      made = undefined
      const cut = commands && cutOut(commands, undefined, true)
      const small = sheet(PAPER.w * PEEK, PAPER.h * PEEK)
      if (!cut || !small) return
      replay(small.pen, commands, small.canvas.width, small.canvas.height)
      const light = lightOf(small.pen.getImageData(0, 0, small.canvas.width, small.canvas.height).data)
      made = { n: ++count, box: fitIn(cut, HELLO_SPOT, true), light, cut, commands: [...commands] }
    },
    /** 그림 파일을 받을 때 끼어든다 (images.ts) */
    dress: (key: string, load: () => Promise<Blob>) => (made && key === `${FRIEND_ART}~${made.n}` ? toBlob(made.cut.image) : load()),
  }
}
export type FriendArtMaker = ReturnType<typeof createFriendArt>
