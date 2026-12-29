// 내 친구 담당: 친구의 말풍선과 몸짓, 그린 친구를 오려 내고 인사시키는 화면을 맡는다. 화면 바꾸는 쪽(screen-player)이 시키는 대로 한다.
import type { Command } from '../../drawing-engine'
import type { Desk, ScreenPart } from '../../screen-player/part'
import { FRIEND_DRAW } from '../drawing'
import type { FriendArtMaker } from './art'
import { CUT_FADE, greet, openCut } from './cut'
import { CUT, HELLO } from './draw'
import { isChosenFriend, isMoving, respond } from './gestures'
import { isBubble } from './picks'
import { createFriendTalk, talkImages } from './talk'

export type FriendsPartOptions = {
  /** 친구 그리기에서 오려 낸 친구 */
  made: FriendArtMaker
  /** 도화지에 그려진 것. 빈 도화지면 null */
  drawn: () => Command[] | null
}

export function createFriendsPart(desk: Desk, { made, drawn }: FriendsPartOptions) {
  const chat = createFriendTalk()
  const lastLine = () => drawn()?.at(-1) ?? null
  /** 친구를 오려 낸 때의 마지막 획. 더 그렸으면 다시 오린다 */
  let cutLine: ReturnType<typeof lastLine> | undefined
  const isCut = () => !!made.art() && cutLine === lastLine()

  return {
    images: (layers) => talkImages(layers),
    ready: (id) => (id !== CUT || isCut()) && (id !== HELLO || !!made.art()),
    prepare(id) {
      if (id === CUT && !isCut()) {
        cutLine = lastLine()
        made.take(drawn())
      }
      if ((id !== CUT && id !== HELLO) || made.art()) return
      // 오릴 그림이 없으면 도화지로 간다
      desk.go(FRIEND_DRAW.blank)
      return false
    },
    shown: (def, from) => chat.say(def, from ? desk.screens[from] : undefined),
    // 오리기는 바탕이 같아도 새로 띄운다. 스스로 그리고 스스로 움직인다
    alone: (next) => next === CUT,
    mount(view, { next, def }) {
      if (next !== CUT) return false
      desk.plays((ended) => openCut(view, def, made.art()!, () => desk.go(HELLO, ended())))
      return true
    },
    attach(view, id) {
      if (id === HELLO) greet(view)
    },
    // 오리기는 그리던 종이와 같은 자리에서 시작하므로, 줄어들기 전에 다 나타나게 한다
    appear: ({ next }) => (next === CUT ? { fade: CUT_FADE } : undefined),
    press(hot) {
      const view = desk.view()
      const friend = isChosenFriend(hot.n) && view?.find(hot.layer!)
      if (!view || !friend || isMoving(friend)) return
      const bubble = view.items.find((o) => isBubble(o.L))
      if (bubble) view.reword(bubble, chat.again(bubble.L))
      respond(friend, chat.order())
    },
  } satisfies ScreenPart
}
