// 아이가 그린 친구 한 명: 오려 낸 그림, 가위가 지나갈 길, 뒤에 둘 크레파스 종이의 색.
import { PAPER, replay, type Command } from '../../../drawing-engine'
import { FRIEND_ART, HELLO_SPOT, type FriendArt } from '../data/drawFriend'
import { PARTS } from '../data/drawScreens'
import { cutOut, fitIn, sheet, toBlob, type Cutout } from './cutout'

const [SKY, YELLOW, APRICOT, GREEN] = ['p65664150fc', 'friend-light-yellow', 'friend-light-apricot', 'friend-light-green']
/** 그림에 가장 많은 색과 잘 구별되는 크레파스 종이. 여기 없는 색과 고르기 어려울 때는 노랑 */
const LIGHTS: Record<string, string> = { 빨강: SKY, 주황: SKY, 분홍: SKY, 살구: SKY, 초록: APRICOT, 노랑: GREEN, 갈색: GREEN }
const PENS = PARTS.filter(({ id }) => id.startsWith('draw:color:')).map(({ id, n }) => ({ light: LIGHTS[n.slice(4)] ?? YELLOW, rgb: [1, 3, 5].map((at) => parseInt(id.split('#')[1].slice(at - 1, at + 1), 16)) }))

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
