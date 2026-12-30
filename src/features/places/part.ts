// 장소 고르기 담당: 넘길 때 무대가 옆으로 밀리고, 주인공이 뛰며 장소 이름과 함께 묻는다.
import { calm } from '../../screen-player/calm'
import type { Desk, ScreenPart } from '../../screen-player/part'
import type { ScreenDef } from '../../screen-player/types'
import { sizeOf } from '../../screen-player/say'
import type { Item } from '../../screen-player/view'
import { askAt, BUBBLE, isHero, isPlace, PLACES, SIGN, SLIDES, slotOf, startAt, withPlaces } from './places'

/** 옆 문이 가운데로 와서 커지는 시간과 빠르기 */
const SLIDE = '.6s cubic-bezier(.35, 0, .2, 1)'
const anyOrder = () => startAt(Math.floor(Math.random() * PLACES.length))

export type PlacesPartOptions = {
  /** 말풍선(bubble)이 머리에 붙은 채 뛰거나(hop) 춤춘다(dance) */
  move: (hero: Item, bubble: Item | undefined, how: 'hop' | 'dance') => void
  /** 소리 내어 읽는다 */
  speak: (text: string, signal: AbortSignal) => void
}

export function createPlacesPart(desk: Desk, { move, speak }: PlacesPartOptions) {
  let order = anyOrder()
  let slot = -1
  let voice: AbortController | undefined
  const hush = () => { voice?.abort() }
  const act = (how: 'hop' | 'dance') => {
    const view = desk.view()
    const hero = view?.items.find((o) => isHero(o.L))
    if (hero) move(hero, view!.find(BUBBLE), how)
  }
  /** 처음 놓인 자리에서 얼마나 옮기고 키울지만 바꾼다. 빠르게 거듭 넘겨도 지금 보이는 자리에서 이어진다 */
  const slides = (o: Item) => {
    const { x, y, w } = o.L
    Object.assign(o.g.style, { transformOrigin: '0 0', transition: calm ? '' : `transform ${SLIDE}` })
    o.change = (L) => { o.g.style.transform = `translate(${L.x - x}px, ${L.y - y}px) scale(${L.w / w})` }
  }

  return {
    dress: (def: ScreenDef) => withPlaces(def, order),
    enter(next: string, from: string | null) {
      hush()
      if (isPlace(next)) return
      slot = -1
      // 다음에 들어올 때는 다른 곳에서 시작한다. 그 그림을 미리 받게 떠날 때 정해 둔다
      if (isPlace(from)) order = anyOrder()
    },
    attach(view, id, fresh) {
      if (!isPlace(id)) return
      for (const o of view.items) if (o.L.p === SLIDES && !o.change) slides(o)
      // 이름은 흐려지지 않고 한 번에 바뀐다
      const sign = view.find(SIGN)!
      sign.change = ({ txt }) => {
        const words = sign.i.querySelector('p')!
        words.textContent = txt!
        words.style.fontSize = `${sizeOf(SIGN, txt!)}px`
      }
      const was = slot
      slot = slotOf(id)
      // 빈 종이에서 "가자!"를 눌렀다가 돌아온 것은 넘긴 것이 아니다
      if (was === slot) return
      if (!fresh) act('hop')
      voice = new AbortController()
      speak(askAt(id, order), voice.signal)
    },
    press(hot) { if (isHero(hot)) act('dance') },
    pause(on) { if (on) hush() },
    dispose: hush,
  } satisfies ScreenPart & { dress(def: ScreenDef): ScreenDef }
}
