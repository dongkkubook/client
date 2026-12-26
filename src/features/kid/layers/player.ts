// 화면 바꾸기: 길잡이(flow/guide.ts)가 시키는 대로 층을 그리고, 손길 느낌을 얹는다. React를 모른다.
import type { ShelfEntry } from '../data/books'
import type { ShelfBook } from '../../parent/BookShelf'
import { withFriend, type HomeFriend } from '../data/friendPicks'
import type { Hot, ScreenDef } from '../data/types'
import type { Guide, GuideHost } from '../flow/guide'
import { calm } from './calm'
import type { ImageCache } from './images'
import { bindFeel } from './input'
import { feelOf, kindOf, sameScene } from './kind'
import { dressMusic, musicOffImages } from './music'
import { bookImages, makeBooks } from './screens/books'
import { isChosenFriend, respond } from './screens/friends'
import type { HomeScreen } from './screens/home'
import { barOnly, loadedScreen, loadingScreen, LOADING_IMAGES, playLoading, startScreen } from './screens/loading'
import { mountShelf, SHELF, shelfImages } from './screens/shelf'
import { openStory, storyImages, STORY_STARTS } from './screens/storyOpen'
import { View, type Item } from './view'

export type PlayerOptions = {
  screens: Record<string, ScreenDef>
  images: ImageCache
  /** 층 대신 three.js로 그리는 홈. 이 화면만 스스로 그리고 스스로 움직인다 */
  home: HomeScreen
  /** 정한 친구 */
  friend: () => HomeFriend
  /** 내 책장에 꽂힌 책 */
  books: ShelfEntry[]
  /** 음악을 켰는지 */
  music: () => boolean
  resting: Guide['resting']
  /** 책장의 책을 눌렀다 */
  openBook: (title: string) => void
  onReadBook?: (book: ShelfBook) => void
  /** 스스로 움직이던 화면이 자리를 잡았다. 이제 누를 곳을 놓는다 */
  arrive: (id: string, hurried: boolean) => void
}

/** 톡 치고 바로 떼어도 눌린 모습이 이만큼(ms)은 보인다 */
const PRESS_MIN = 90
/** 새 장면이 눈에 보일 만큼 나타날 때까지(ms) 누르기를 막는다. 다 나타날 때까지 기다리지 않는다 */
const SHOW_LOCK = 100

export function createPlayer(root: HTMLElement, { screens, images, home, friend, books, music, openBook, onReadBook, resting, arrive }: PlayerOptions) {
  let view: View | null = null
  let id = ''
  let disposed = false
  const isHome = () => home.ids.includes(id)
  /** 정한 친구가 말하는 화면 */
  const defOf = (screenId: string) => withFriend(screens[screenId], friend())
  /** 로딩 막대를 끝까지 채운다 */
  let fillBar = () => {}
  /** 책이 열리는 동안에만 있다. 부르면 빨라진다 */
  let hurry: (() => void) | null = null
  let hurried = false

  /** 그 화면을 그리는 데 드는 그림 키 */
  const needs = (screenId: string): string[] => {
    if (home.ids.includes(screenId)) return home.images()
    const { layers } = defOf(screenId)
    return [...layers.flatMap((L) => (L.k ? [L.k] : [])), ...bookImages(layers), ...musicOffImages(layers), ...storyImages(screenId), ...(screenId === SHELF ? shelfImages(books) : []), ...(screenId === loadingScreen ? LOADING_IMAGES : [])]
  }

  /** 화면을 띄우기 전에 다 와 있어야 하는 그림. 화면마다 따로 센다 */
  const waitsFor = (screenId: string): string[][] => {
    // 처음에는 막대만 오면 바로 띄우고, 막대가 다 차는 것은 시작 화면까지 준비된 뒤다
    if (screenId === loadingScreen && !view) return [barOnly(screens[screenId]).layers.flatMap((L) => (L.k ? [L.k] : [])).concat(LOADING_IMAGES)]
    if (screenId === loadedScreen) return [needs(loadedScreen), needs(startScreen)]
    return [needs(screenId)]
  }
  const usesHome = (screenId: string) => screenId === loadedScreen || home.ids.includes(screenId)

  /** 막대부터 보여 주고, 마을 그림이 다 오면 그 뒤에 나타나게 한다 */
  const showLoading = (fresh: View, def: ScreenDef) => {
    fresh.fill(barOnly(def))
    fillBar = playLoading(fresh, images.take)
    images.ensure(needs(loadingScreen)).then(() => {
      if (disposed || view !== fresh || id !== loadingScreen) return
      fresh.morph(def, 300)
      for (const o of fresh.items) if (kindOf(o.L) === 'still') o.m.fade(o, 0)
    })
  }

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
    o.g.style.setProperty('--kid-lift', String(feel.lift))
    o.g.style.setProperty('--kid-sink', String(feel.sink))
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

  const joins = (next: string) => !!view && !home.ids.includes(next) && !!screens[id] && !!screens[next] && sameScene(screens[id], screens[next])

  return {
    joins,
    show(next: string, from: string | null, duration: number) {
      const def = defOf(next)
      const before = view
      id = next
      root.style.background = def.bg ?? ''
      if (before && from && !isHome() && sameScene(screens[from], def)) {
        before.morph(def, duration)
        // 숨었다가 다시 나온 음악 버튼도 꺼진 모습으로 보인다
        if (!music() && !before.named('음악')?.kept) dressMusic(before, false, false)
        if (next === loadedScreen) fillBar()
        // 이어 그리는 화면은 바뀌는 중에도 누를 수 있다. 책을 빠르게 바꿔 눌러도 놓치지 않는다
        return 0
      }
      // 다른 장면: 새 화면이 겹쳐 나타난 뒤에 앞 화면을 치운다
      const fresh = (view = new View(root, images.take))
      if (isHome()) home.mount(fresh, next)
      else if (next === loadingScreen) showLoading(fresh, def)
      else if (STORY_STARTS.includes(next)) {
        hurried = false
        hurry = openStory(fresh, def, from ? screens[from] : undefined, () => {
          hurry = null
          if (!music()) dressMusic(fresh, false, false)
          arrive(next, hurried)
        })
      } else fresh.fill(def)
      if (next === SHELF) mountShelf(fresh, books, (book) => {
        if (typeof book === 'string') openBook(book)
        else onReadBook?.(book)
      })
      makeBooks(fresh)
      if (!music()) dressMusic(fresh, false, false)
      const fade = calm ? 0 : Math.max(duration, 280)
      const done = () => before?.destroy()
      if (before && fade) fresh.root.animate([{ opacity: 0 }, { opacity: 1 }], { duration: fade, easing: 'ease-out' }).finished.then(done, done)
      else done()
      return Math.min(fade, SHOW_LOCK)
    },
    /** 책이 열리는 중인지. 그동안에는 누를 곳이 없다 */
    opening: () => !!hurry,
    hurry() {
      hurried = true
      hurry?.()
    },
    setMusic(on: boolean) {
      if (view) dressMusic(view, on, true)
    },
    appears: (layer) => {
      const o = view?.find(layer)
      return o?.kept ? null : (o?.wait ?? 0)
    },
    arrive(next) {
      id = next
    },
    settled(now, around) {
      const near = [now, ...around]
      images.keep(near.flatMap(needs))
      // 한꺼번에 받으면 서로 늦어지므로, 지금 화면부터 누를 곳의 순서대로 받는다. 화면이 바뀌면 남은 것은 부르지 않는다
      void (async () => {
        for (const one of near) {
          if (disposed || id !== now) return
          await images.ensure(needs(one))
        }
      })()
      setTimeout(() => {
        if (disposed) return
        // 누를 곳이 새로 놓인 다음에, 멈춰 있는 마우스 아래에 무엇이 있는지 다시 본다
        feel.refresh()
        // 지금 화면의 그림이 다 온 뒤에 홈을 뒤에서 준비해 둔다
        images.ensure(needs(now)).then(() => { if (!disposed) home.prepare(!!screens[now].code?.startsWith('SCR-66')) })
      }, 0)
    },
    pressed(hot: Hot) {
      // 손가락과 마우스는 누르는 순간(bindFeel) 이미 눌렸다. 키보드로 눌렀을 때만 여기서 눌렀다 뗀다
      if (hot.layer && !feel.touched()) {
        pushDown(hot.layer)
        letGo()
      }
      if (isHome()) home.press(hot.n)
      const friend = isChosenFriend(hot.n) && view?.find(hot.layer!)
      if (friend) respond(friend)
    },
    ready: (one) => (!usesHome(one) || home.ready()) && waitsFor(one).every(images.ready),
    async prepare(one) {
      // 로딩 중에는 화면에 보일 그림이 먼저다
      if (one === loadedScreen) await images.ensure(needs(one))
      if (usesHome(one)) await home.prepare()
      await Promise.all(waitsFor(one).map(images.ensure))
    },
    dispose() {
      disposed = true
      feel.dispose()
      view?.destroy()
      root.replaceChildren()
      images.clear()
    },
  } satisfies Omit<GuideHost, 'toast' | 'toggle' | 'open'> & { opening(): boolean; hurry(): void; setMusic(on: boolean): void; dispose(): void }
}
