// 화면 바꾸기: 길잡이(flow/guide.ts)가 시키는 대로 층을 그리고, 손길 느낌을 얹는다. React를 모른다.
import type { Hot, ScreenDef } from '../data/types'
import type { GuideHost } from '../flow/guide'
import { calm } from './calm'
import type { ImageCache } from './images'
import { bindFeel } from './input'
import { feelOf, sameScene } from './kind'
import type { HomeScreen } from './screens/home'
import { loadingScreen, LOADING_IMAGES, playLoading } from './screens/loading'
import { View, type Item } from './view'

export type PlayerOptions = {
  screens: Record<string, ScreenDef>
  images: ImageCache
  /** 층 대신 three.js로 그리는 홈. 이 화면만 스스로 그리고 스스로 움직인다 */
  home: HomeScreen
  resting: (index: number) => boolean
}

/** 톡 치고 바로 떼어도 눌린 모습이 이만큼(ms)은 보인다 */
const PRESS_MIN = 90

export function createPlayer(root: HTMLElement, { screens, images, home, resting }: PlayerOptions) {
  let view: View | null = null
  let id = ''
  let disposed = false
  const isHome = () => home.ids.includes(id)

  /** 그 화면을 그리는 데 드는 그림 키 */
  const needs = (screenId: string): string[] =>
    home.ids.includes(screenId)
      ? home.images()
      : screens[screenId].layers.flatMap((L) => (L.k ? [L.k] : [])).concat(screenId === loadingScreen ? LOADING_IMAGES : [])

  // 손길 느낌은 층의 겉에 scale·translate로 건다. transform은 등장 움직임이 쓰므로 서로 부딪히지 않는다 (kid.css의 .kid-feel)
  let hovered: Item | undefined
  let pressed: { layer: string; o?: Item; at: number } | null = null
  const feelable = (layer: string | null): Item | undefined => {
    const o = layer && !calm ? view?.find(layer) : undefined
    if (!o || (isHome() && home.inert(o.L.n))) return undefined
    const feel = feelOf(o.L)
    o.g.classList.add('kid-feel')
    o.g.style.setProperty('--kid-press', feel.press.toFixed(3))
    o.g.style.setProperty('--kid-hover', feel.hover.toFixed(3))
    return o
  }
  const letGo = () => {
    if (!pressed) return
    const was = pressed
    pressed = null
    const up = () => {
      if (disposed) return
      if (pressed?.o !== was.o) was.o?.g.classList.remove('kid-down')
      if (!pressed) home.hold(null)
    }
    const left = PRESS_MIN - (performance.now() - was.at)
    if (left > 0) setTimeout(up, left)
    else up()
  }
  const pushDown = (layer: string) => {
    letGo()
    if (isHome()) home.hold(layer)
    pressed = { layer, o: feelable(layer), at: performance.now() }
    pressed.o?.g.classList.add('kid-down')
  }
  const hover = (layer: string | null) => {
    if (isHome()) home.hover(layer)
    const o = feelable(layer)
    if (o === hovered) return
    hovered?.g.classList.remove('kid-hover')
    hovered = o
    o?.g.classList.add('kid-hover')
  }
  const feel = bindFeel(root.parentElement ?? root, { hover, press: (layer) => (layer ? pushDown(layer) : letGo()), resting })

  return {
    show(next: string, from: string | null, duration: number) {
      const def = screens[next]
      const before = view
      id = next
      root.style.background = def.bg ?? ''
      if (before && from && !isHome() && sameScene(screens[from], def)) {
        before.morph(def, duration)
        return duration + 150
      }
      // 다른 장면: 새 화면이 겹쳐 나타난 뒤에 앞 화면을 치운다
      const fresh = (view = new View(root, images.take))
      if (isHome()) home.mount(fresh, next)
      else fresh.fill(def)
      if (next === loadingScreen) playLoading(fresh, images.take)
      const fade = calm ? 0 : Math.max(duration, 280)
      const done = () => before?.destroy()
      if (before && fade) fresh.root.animate([{ opacity: 0 }, { opacity: 1 }], { duration: fade, easing: 'ease-out' }).finished.then(done, done)
      else done()
      return fade + 150
    },
    appears: (layer) => view?.find(layer)?.wait ?? 0,
    arrive(next) {
      id = next
    },
    settled(now, around) {
      const near = [now, ...around]
      images.keep(near.flatMap(needs))
      for (const one of near) images.ensure(needs(one))
      setTimeout(() => {
        if (disposed) return
        // 누를 곳이 새로 놓인 다음에, 멈춰 있는 마우스 아래에 무엇이 있는지 다시 본다
        feel.refresh()
        // 첫 화면이 뜬 뒤에 홈을 뒤에서 준비해 둔다
        home.prepare()
      }, 0)
    },
    pressed(hot: Hot) {
      // 손가락과 마우스는 누르는 순간(bindFeel) 이미 눌렸다. 키보드로 눌렀을 때만 여기서 눌렀다 뗀다
      if (hot.layer && !feel.touched()) {
        pushDown(hot.layer)
        letGo()
      }
      if (isHome()) home.press(hot.n)
    },
    ready: (one) => (!home.ids.includes(one) || home.ready()) && images.ready(needs(one)),
    async prepare(one) {
      if (home.ids.includes(one)) await home.prepare()
      await images.ensure(needs(one))
    },
    dispose() {
      disposed = true
      feel.dispose()
      view?.destroy()
      root.replaceChildren()
      images.clear()
    },
  } satisfies Omit<GuideHost, 'toast' | 'toggle' | 'open'> & { dispose(): void }
}
