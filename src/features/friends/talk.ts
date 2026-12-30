// 내 친구의 말풍선: 들어올 때 골라져 있던 친구는 인사나 자랑을 하고, 다른 친구를 고르면 그 친구가 묻는다. 고른 친구를 다시 누르면 말이 바뀐다. 말은 무작위로 고른다.
import { isBubble } from './picks'
import { FRAME } from './swap'
import type { Layer, ScreenDef } from '../../screen-player/types'
import { DANCE, HOP, type Gesture } from './gestures'

/** order는 그 친구를 누르면 차례로 하는 움직임이고, 말한 것을 먼저 한다 */
export const HELLOS: { txt: string; order: Gesture[] }[] = [
  { txt: '나 춤 잘 춰요!', order: [DANCE, HOP] },
  { txt: '나 높이 뛰어요!', order: [HOP, DANCE] },
  { txt: '와, 반가워요!', order: [HOP, DANCE] },
  { txt: '히히, 신나요!', order: [DANCE, HOP] },
]
/** 친구를 바꾸고 왔을 때의 인사 */
export const WELCOME = HELLOS[2]
/** 옆에 나온 "좋아!"로 대답할 수 있는 말만 둔다 */
export const ASKS = ['같이 놀까요?', '나랑 놀래요?', '내가 같이 갈까요?', '나랑 책 만들까요?']

const talks = (layers: Layer[]) => layers.some(isBubble)
const put = (bubble: Layer, txt: string): Layer => ({ ...bubble, txt, say: txt })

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
      if (!from || !talks(from.layers)) hello = from?.layers.some((L) => L.n.startsWith(FRAME)) ? WELCOME : nextHello()
      asking = def.layers.some((L) => L.n === '좋아!')
      const txt = asking ? nextAsk() : hello.txt
      return { ...def, layers: def.layers.map((L) => (isBubble(L) ? put(L, txt) : L)) }
    },
    /** 고른 친구를 다시 눌렀을 때의 새 말 */
    again(bubble: Layer): Layer {
      return put(bubble, asking ? nextAsk() : (hello = nextHello()).txt)
    },
    order: () => hello.order,
  }
}
