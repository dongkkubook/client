// 이야기에 도와주러 온 새 친구: 아이가 그린 그림, 그린 것이 없으면 파란 고래(내 친구가 퐁이면 분홍 고래).
// 그림이 있으면 주인공과 나란히 배를 타고, 고래면 주인공이 고래를 탄다.
import type { Hot, Layer, ScreenDef } from '../../screen-player/types'

/** 아이 그림. n은 그림마다 다른 번호, box는 강을 건너는 장면에서의 자리(왼쪽, 위, 너비, 높이), said는 말로 답해서 AI가 그린 그림인지 */
export type GuestArt = { n: number; box: number[]; said?: boolean }
/** pink는 고래가 나올 때 분홍으로 바꿀지, pulled는 책장에서 꺼낸 책인지 */
export type Guest = { art?: GuestArt; pink?: boolean; pulled?: boolean }

/** 아이 그림의 그림 키. "~<번호>"가 붙은 그림은 파일 위에 아이 그림을 얹어 만든다 (guestArt.ts) */
export const ART_KEY = 'story-art'
/** 배 위에서 아이 그림이 서는 자리: 가운데 x, 가운데 y, 너비, 높이. 바닥이 배의 바닥이다 */
export const DECK: Spot['box'] = [340, 390, 300, 300]
const BOAT: Layer = { n: '배', id: 'story-boat', k: 'story-boat', p: '장면', x: 152, y: 505, w: 640, h: 110 }
/** 고래 위에 앉았던 주인공이 배에 설 때 옮겨 가는 거리 */
export const BOARD = [-54, 122]
const board = (L: Layer): Layer => ({ ...L, x: L.x + BOARD[0], y: L.y + BOARD[1], ...(L.b && { b: [L.b[0] + BOARD[0], L.b[1] + BOARD[1], L.b[2], L.b[3]] }) })

/** 책 그림(px)에서 아이 그림이 놓이는 곳. turn은 시계 방향으로 기운 정도(도), flat은 오리지 않고 종이에 그린 그대로 */
export type Spot = { box: [x: number, y: number, w: number, h: number]; turn?: number; flat?: boolean }
/** 뒤의 장면 카드, 둘째 장, "내가 그린 친구", 책 표지 */
export const SPOTS: Record<string, Spot[]> = {
  pc4b4b8f8aa: [{ box: [345, 232, 336, 262], turn: 7, flat: true }],
  p5c7f6b3fce: [{ box: [382, 469, 420, 356] }],
  p30cf561ad0: [{ box: [830, 482, 280, 336] }, { box: [360, 377, 430, 270], turn: -2, flat: true }],
  // 책 표지(book-art-*). 이야기의 장면으로 그림을 만들지 못했을 때만 쓴다 (bookPicture.ts)
  'book-art': [{ box: [350, 262, 260, 240] }],
}
export const spotsOf = (key: string) => SPOTS[key.startsWith('book-art-') ? 'book-art' : key.split('-')[0]]
/** 아이가 그린 그림이 없으면 건너뛰는 장 */
const MINE = 'p30cf561ad0'

/** 화면에 새 친구를 넣는다. 고른 동화의 그림으로 바꾼(withTale) 다음에 부른다 */
export function withGuest(def: ScreenDef, { art, pink }: Guest): ScreenDef {
  const rides = def.layers.some((L) => L.n.startsWith('아이 그림 / '))
  return {
    ...def,
    layers: def.layers.flatMap((L) => {
      if (L.n === '내 책' && L.k?.startsWith('shelf-cover-')) return [art ? { ...L, k: `${L.k}~${art.n}` } : L]
      if (L.k && spotsOf(L.k)) return [art ? { ...L, k: `${L.k}-boat~${art.n}` } : pink && !L.k.startsWith(MINE) ? { ...L, k: `${L.k}-pink` } : L]
      // "우리가 그렸어요" 장을 건너뛰면 쪽이 둘뿐이다
      if ((!art || art.said) && /^book-page-[12]$/.test(L.k ?? '')) return [{ ...L, k: L.k!.replace('page', 'half') }]
      if (!rides) return [L]
      if (L.n.startsWith('아이 그림 / ')) {
        if (!art) return [pink ? { ...L, k: 'story-whale-pink' } : L]
        const [x, y, w, h] = art.box
        return [{ ...L, k: `${ART_KEY}~${art.n}`, x, y, w, h, b: undefined }]
      }
      if (art && L.n.startsWith('주인공 / ')) return [BOAT, board(L)]
      return [art && L.n.startsWith('누르기 안내') ? board(L) : L]
    }),
  }
}

/** 새 친구에 따라 자리나 가는 곳이 다른 버튼. 지금 친구에 맞지 않는 것은 숨긴다 */
export const isFor = ({ guest }: Hot, { art, pulled }: Guest) => {
  const mine = art && !art.said ? 'mine' : 'none'
  return !guest || (pulled ? guest === 'pulled' : guest === mine || guest === (art ? 'art' : 'whale'))
}
