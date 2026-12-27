// 내 친구의 말풍선: 들어올 때 골라져 있던 친구는 인사나 자랑을 하고, 다른 친구를 고르면 그 친구가 묻는다. 고른 친구를 다시 누르면 말이 바뀐다. 말은 무작위로 고른다.
import type { Layer, ScreenDef } from '../../data/types'
import { DANCE, HOP, type Gesture } from './friends'

/** 글자까지 그려진 그림이라 말마다 한 장씩 있다. order는 그 친구를 누르면 차례로 하는 움직임이고, 말한 것을 먼저 한다 */
export const HELLOS: { k: string; txt: string; order: Gesture[] }[] = [
  { k: 'friend-say-dance', txt: '나 춤 잘 춰요!', order: [DANCE, HOP] },
  { k: 'friend-say-hop', txt: '나 높이 뛰어요!', order: [HOP, DANCE] },
  { k: 'friend-say-hello', txt: '와, 반가워요!', order: [HOP, DANCE] },
  { k: 'friend-say-happy', txt: '히히, 신나요!', order: [DANCE, HOP] },
]
/** 옆에 나온 "좋아!"로 대답할 수 있는 말만 둔다 */
export const ASKS = [
  { k: 'pa6e43181ab', txt: '같이 놀까요?' }, // Figma의 그림
  { k: 'friend-say-play', txt: '나랑 놀래요?' },
  { k: 'friend-say-go', txt: '내가 같이 갈까요?' },
  { k: 'friend-say-book', txt: '나랑 책 만들까요?' },
]

export const isBubble = (L: { n: string }) => L.n.startsWith('친구의 말풍선')
const talks = (layers: Layer[]) => layers.some(isBubble)
/** 어떤 말이 나올지 몰라 모두 받아 둔다 */
export const talkImages = (layers: Layer[]) => (talks(layers) ? [...HELLOS, ...ASKS].map(({ k }) => k) : [])

/** 부를 때마다 무작위로 하나를 준다. 바로 앞에 준 것은 거른다 */
function shuffled<T>(list: T[]) {
  let last: T | undefined
  return () => {
    const rest = list.filter((one) => one !== last)
    return (last = rest[Math.floor(Math.random() * rest.length)])
  }
}

export function createFriendTalk() {
  const nextHello = shuffled(HELLOS)
  const nextAsk = shuffled(ASKS)
  let hello = HELLOS[0]
  let asking = false
  return {
    /** 말풍선의 말을 정한다. 묻는 말은 고를 때마다 바뀌고, 들어올 때의 친구로 되돌리면 하던 인사를 한다 */
    say(def: ScreenDef, from?: ScreenDef): ScreenDef {
      if (!talks(def.layers)) return def
      if (!from || !talks(from.layers)) hello = nextHello()
      asking = def.layers.some((L) => L.n === '좋아!')
      const { k, txt } = asking ? nextAsk() : hello
      return { ...def, layers: def.layers.map((L) => (isBubble(L) ? { ...L, k, txt } : L)) }
    },
    /** 고른 친구를 다시 눌렀을 때의 새 말 */
    again(bubble: Layer): Layer {
      const { k, txt } = asking ? nextAsk() : (hello = nextHello())
      return { ...bubble, k, txt }
    },
    order: () => hello.order,
  }
}
