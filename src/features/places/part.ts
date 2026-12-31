// 장소 고르기 담당: 넘길 때 무대가 옆으로 밀리고, 주인공이 뛰며 장소 이름과 함께 묻는다. "골라줘!"는 빠르게 넘기다가 한 곳에서 멈춘다.
import { FOREST, PLACE_ARRIVE, PLACE_SCREENS } from '../../figma/ids'
import { calm } from '../../screen-player/calm'
import { STAND } from '../../screen-player/motion'
import type { Desk, ScreenPart } from '../../screen-player/part'
import type { Layer, ScreenDef } from '../../screen-player/types'
import { sizeOf } from '../../screen-player/say'
import { TURN_MS, TURN_RISE, turnPage } from '../../screen-player/turn'
import type { Item, View } from '../../screen-player/view'
import { HERO, SAY, SHADE, withArrival } from './arrival'
import { floorOf } from './floor'
import { askAt, BUBBLE, DOOR_ID, isHero, isPlace, PICK, placeAt, PLACES, SIGN, skyOf, SLIDES, slotOf, startAt, TOGETHER, withPlaces, type Place } from './places'

/** 옆 문이 가운데로 와서 커지는 시간(ms)과 빠르기 */
const SLIDE_MS = 600
const EASE = 'cubic-bezier(.35, 0, .2, 1)'
const SLIDE = `${SLIDE_MS}ms ${EASE}`
/** "골라줘!"로 돌 때 한 칸에 걸리는 시간(ms). 남은 칸이 적을수록 느려지고, 마지막 칸은 STOP으로 멈춘다 */
const paceOf = (left: number) => [0, 320, 220, 150][left] ?? 110
const STOP = '.6s cubic-bezier(.3, .55, .4, 1)'
/** 누른 문은 바닥을 딛고 움츠렸다가 통 튀어 오른다 */
const POP = [{ scale: 1 }, { scale: 0.93, offset: 0.2 }, { scale: 1.06, offset: 0.55 }, { scale: 0.985, offset: 0.8 }, { scale: 1 }]
const FADE = [{ opacity: 0 }, { opacity: 1 }]
/** 넘어가기 시작해서 주인공이 일어설 때와 말할 때까지(ms) */
const HERO_AT = TURN_RISE + 460
const SAY_AT = HERO_AT + 500
/** 도착했다고 말하고 나서 이야기로 가기까지(ms) */
const NEXT_MS = 1200
const anyOrder = () => startAt(Math.floor(Math.random() * PLACES.length))

/** 그림에서 머리 꼭대기가 있는 높이의 비율. 친구마다, 아이 그림마다 키가 다르다 */
const headOf = (picture: HTMLElement) => {
  if (!(picture instanceof HTMLImageElement) || !picture.naturalWidth) return 0
  const [width, height] = [picture.naturalWidth / 4, picture.naturalHeight / 4].map(Math.round)
  const pen = Object.assign(document.createElement('canvas'), { width, height }).getContext('2d')!
  pen.drawImage(picture, 0, 0, width, height)
  const seen = pen.getImageData(0, 0, width, height).data.findIndex((v, i) => i % 4 === 3 && v > 128)
  return Math.max(0, Math.floor(seen / 4 / width) / height)
}

export type PlacesPartOptions = {
  /** 말풍선(bubble)이 머리에 붙은 채 뛰거나(hop) 춤춘다(dance) */
  move: (hero: Item, bubble: Item | undefined, how: 'hop' | 'dance') => void
  /** 소리 내어 읽는다 */
  speak: (text: string, signal: AbortSignal) => void | Promise<void>
}

export function createPlacesPart(desk: Desk, { move, speak }: PlacesPartOptions) {
  let order = anyOrder()
  let slot = -1
  let voice: AbortController | undefined
  /** "골라줘!"로 도는 중. to는 멈출 자리, left는 남은 칸, still은 떠나온 장소 */
  let spin: { to: number; left: number; still: Place } | undefined
  let timer: ReturnType<typeof setTimeout> | undefined
  /** 화면을 보고 있지 않다. 그동안 "골라줘!"가 멈춰도 말하지 않는다 */
  let away = false
  /** 도착해서 아직 다 하지 못한 말 */
  let greeting = ''
  const hush = () => { voice?.abort() }
  /** wait(ms) 뒤에 도착했다고 말한다. 숲은 말을 마치면 이야기가 이어진다 */
  const greet = (wait: number) => {
    timer = setTimeout(async () => {
      const mine = (voice = new AbortController())
      await speak(greeting, mine.signal)
      if (mine.signal.aborted) return
      if (order[slot]?.key === 'forest') timer = setTimeout(() => desk.go(FOREST.meet), NEXT_MS)
      else greeting = ''
    }, wait)
  }
  const act = (how: 'hop' | 'dance') => {
    const view = desk.view()
    const hero = view?.items.find((o) => isHero(o.L))
    if (hero) move(hero, view!.find(BUBBLE), how)
  }
  const turn = () => {
    if (!spin) return
    spin.left = calm ? 0 : spin.left - 1
    desk.go(PLACE_SCREENS.at((spin.to - spin.left) % PLACE_SCREENS.length)!)
  }
  const stop = () => {
    clearTimeout(timer)
    spin = undefined
  }
  /** 처음 놓인 자리에서 얼마나 옮기고 키울지만 바꾼다. 빠르게 거듭 넘겨도 지금 보이는 자리에서 이어진다 */
  const slides = (o: Item) => {
    const { x, y, w } = o.L
    Object.assign(o.g.style, { transformOrigin: '0 0', transition: calm ? '' : `transform ${SLIDE}` })
    o.change = (L) => { o.g.style.transform = `translate(${L.x - x}px, ${L.y - y}px) scale(${L.w / w})` }
  }

  /** 종이는 그대로 두고 말만 바꾼다. 흐려지지 않고 한 번에 바뀐다 */
  const rewrite = (o: Item, { k, txt, say }: Layer) => {
    const words = o.i.querySelector('p')!
    words.textContent = txt!
    words.style.fontSize = `${sizeOf(k!, txt!) * (typeof say === 'object' ? (say.scale ?? 1) : 1)}px`
  }
  /** 무대와 같은 빠르기로 비켜선다. 빠르게 거듭 넘겨도 지금 보이는 자리에서 이어진다 */
  const steps = (o: Item) => {
    o.change = (L) => {
      const [from, to] = [getComputedStyle(o.g).left, `${L.x}px`]
      o.g.style.left = to
      if (!calm && from !== to) o.g.animate([{ left: from }, { left: to }], { duration: SLIDE_MS, easing: EASE })
      if (L.say) rewrite(o, L)
    }
  }

  /** 책장이 넘어간 뒤 무대와 함께 주인공이 일어서고, 다 서면 주인공이 어디에 왔는지 말한다 */
  const arrive = (view: View) => {
    const [shade, hero, say] = [view.find(SHADE)!, view.find(HERO)!, view.named(SAY)!]
    const show = ({ g }: Item, frames: Keyframe[], delay: number, duration = 600) => g.animate(frames, { duration, delay, easing: 'ease-out', fill: 'backwards' })
    show(shade, FADE, HERO_AT)
    hero.g.style.transformOrigin = '50% 100%'
    show(hero, STAND, HERO_AT)
    show(say, FADE, SAY_AT, 250)
    greeting = say.L.txt!.replace(' / ', ' ')
    if (!away) greet(SAY_AT)
    const before = view.root.previousElementSibling
    if (before) turnPage(before as HTMLElement, view.root, view.named('종이 틀')?.g)
  }

  return {
    dress: (def: ScreenDef) => withArrival(withPlaces(def, order, spin?.still), order[slot] ?? order[0]),
    // 멈출 곳의 하늘과 바닥은 도는 동안 받아 둔다
    images(_, id) {
      if (!spin || !isPlace(id)) return []
      const { key } = placeAt(order, spin.to)
      return [skyOf(key), floorOf(key)]
    },
    enter(next: string, from: string | null) {
      hush()
      greeting = ''
      if (isPlace(next)) {
        const pace = !spin ? SLIDE : spin.left ? `${paceOf(spin.left) + 40}ms linear` : STOP
        for (const o of desk.view()?.items ?? []) if (o.L.p === SLIDES) o.g.style.transition = calm ? '' : `transform ${pace}`
        if (spin && !spin.left) stop()
        return
      }
      stop()
      // 도착한 무대는 떠나온 장소의 것이다
      if (next === PLACE_ARRIVE) return
      slot = -1
      // 다음에 들어올 때는 다른 곳에서 시작한다. 그 그림을 미리 받게 떠날 때 정해 둔다
      if (isPlace(from) || from === PLACE_ARRIVE) order = anyOrder()
    },
    // 책장이 넘어가는 동안 앞 화면을 치우지 않는다
    appear: ({ next, from }) => (next === PLACE_ARRIVE && from ? { whole: true, fade: TURN_MS } : undefined),
    attach(view, id, fresh) {
      if (id === PLACE_ARRIVE && fresh) arrive(view)
      if (!isPlace(id)) return
      for (const o of view.items) if (o.L.p === SLIDES && !o.change) slides(o)
      for (const one of TOGETHER) {
        const o = view.find(one)
        if (o && !o.change) steps(o)
      }
      // 말꼬리를 주인공의 머리에 붙인다
      const [hero, bubble] = [view.items.find((o) => isHero(o.L)), view.find(BUBBLE)]
      if (fresh && hero && bubble) bubble.g.style.top = `${bubble.L.y + headOf(hero.i) * hero.L.h}px`
      const sign = view.find(SIGN)!
      sign.change = (L) => rewrite(sign, L)
      const was = slot
      slot = slotOf(id)
      // 빈 종이에서 "가자!"를 눌렀다가 돌아온 것은 넘긴 것이 아니다
      if (was === slot) return
      if (spin) {
        timer = setTimeout(turn, paceOf(spin.left))
        return
      }
      if (bubble) bubble.g.style.visibility = ''
      if (!fresh) act('hop')
      if (away) return
      voice = new AbortController()
      speak(askAt(id, order), voice.signal)
    },
    press(hot) {
      // 계속 돌면 화면이 바뀌어, 홈을 누른 것이 버려진다 (guide.ts의 still)
      if (hot.n.startsWith('홈')) stop()
      if (isHero(hot)) act('dance')
      if (hot.id === DOOR_ID) {
        const door = desk.view()?.find(`문 / ${placeAt(order, slot).key}`)
        if (door && !calm) {
          door.i.style.transformOrigin = '50% 100%'
          door.i.animate(POP, { duration: 480, easing: 'ease-out' })
        }
        act('hop')
      }
      if (hot.id !== PICK.id) return
      hush()
      const others = PLACES.map((_, i) => i).filter((i) => i !== slot)
      const to = others[Math.floor(Math.random() * others.length)]
      // 한 바퀴를 다 돌고 나서 멈춘다
      spin = { to, left: PLACE_SCREENS.length + ((to - slot + PLACE_SCREENS.length) % PLACE_SCREENS.length), still: placeAt(order, slot) }
      const bubble = desk.view()?.find(BUBBLE)
      if (bubble) bubble.g.style.visibility = 'hidden'
      act('dance')
      turn()
    },
    // 도는 동안에는 홈과 음악만 눌린다
    shuts: (hot) => !!spin && !/^(홈|음악)/.test(hot.n),
    pause(on) {
      away = on
      if (!on) {
        if (greeting) greet(0)
        return
      }
      hush()
      if (!spin) clearTimeout(timer)
    },
    dispose() {
      hush()
      stop()
    },
  } satisfies ScreenPart & { dress(def: ScreenDef): ScreenDef }
}
