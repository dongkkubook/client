// 홈 담당: three.js로 그리는 홈과, 홈이 준비되기를 기다리는 로딩 화면을 맡는다. 화면 바꾸는 쪽(screen-player)이 시키는 대로 한다.
import { kindOf } from '../../screen-player/kind'
import type { Desk, ScreenPart } from '../../screen-player/part'
import type { ScreenDef } from '../../screen-player/types'
import type { View } from '../../screen-player/view'
import type { HomeScreen } from './home'
import { barOnly, loadedScreen, LOADING_IMAGES, loadingScreen, playLoading, startScreen } from './loading'

export type HomePartOptions = {
  /** 층 대신 three.js로 그리는 홈. 이 화면만 스스로 그리고 스스로 움직인다 */
  home: HomeScreen
  /** 이야기 안의 화면인지. 그동안에는 홈을 치워 두고 다시 짓지 않는다 */
  inStory: (id: string) => boolean
}

export function createHomePart(desk: Desk, { home, inStory }: HomePartOptions) {
  const { screens, images } = desk
  const isHome = (id = desk.id()) => home.ids.includes(id)
  /** 홈이 준비되어야 띄우는 화면 */
  const usesHome = (id: string) => id === loadedScreen || isHome(id)
  /** 로딩 막대를 끝까지 채운다 */
  let fillBar = () => {}

  /** 막대부터 보여 주고, 마을 그림이 다 오면 그 뒤에 나타나게 한다 */
  const showLoading = (fresh: View, def: ScreenDef) => {
    fresh.fill(barOnly(def))
    fillBar = playLoading(fresh, images.take)
    images.ensure(desk.needs(loadingScreen)).then(() => {
      if (!desk.live(loadingScreen) || desk.view() !== fresh) return
      fresh.morph(def, 300)
      for (const o of fresh.items) if (kindOf(o.L) === 'still') o.m.fade(o, 0)
    })
  }

  return {
    // 홈은 층을 그리지 않는다. 층의 그림 대신 홈이 쓰는 그림만 받는다
    needs: (id) => (isHome(id) ? home.images() : undefined),
    images: (_layers, id) => (id === loadingScreen ? LOADING_IMAGES : []),
    waits(id) {
      // 처음에는 막대만 오면 바로 띄우고, 막대가 다 차는 것은 시작 화면까지 준비된 뒤다
      if (id === loadingScreen && !desk.view()) return [barOnly(screens[id]).layers.flatMap((L) => (L.k ? [L.k] : [])).concat(LOADING_IMAGES)]
      if (id === loadedScreen) return [desk.needs(loadedScreen), desk.needs(startScreen)]
    },
    ready: (id) => !usesHome(id) || home.ready(),
    prepare(id) {
      if (!usesHome(id)) return
      // 로딩 중에는 화면에 보일 그림이 먼저다
      if (id === loadedScreen) return images.ensure(desk.needs(id)).then(() => home.prepare())
      return home.prepare()
    },
    settled(now, _near, busy) {
      const story = inStory(now)
      // 책이 펼쳐지는 동안에는 홈을 치우지 않는다. 다 펼쳐지면 다시 불린다
      if (story && !busy) home.release()
      // 이야기 화면에서는 홈을 다시 짓지 않고, 그 밖의 화면(나가기 확인 포함)에서만 뒤에서 준비한다. 멈춤 커튼(SCR-67)은 나가기 확인을 거쳐야 홈에 가므로 뺀다
      if (story || screens[now].code === 'SCR-67') return
      return () => images.ensure(desk.needs(now)).then(() => { if (desk.live(now)) void home.prepare(!!screens[now].code?.startsWith('SCR-66')) })
    },
    alone: (next) => isHome(next),
    mount(view, { next, def }) {
      if (isHome(next)) home.mount(view, next)
      else if (next === loadingScreen) showLoading(view, def)
      else return false
      return true
    },
    attach(_view, id, fresh) {
      if (!fresh && id === loadedScreen) fillBar()
    },
    inert: (name) => isHome() && home.inert(name),
    hover(layer) {
      if (isHome()) home.hover(layer)
    },
    // 손을 떼는 것은 홈을 떠난 뒤에도 알린다
    hold(layer) {
      if (!layer || isHome()) home.hold(layer)
    },
    press(hot) {
      if (isHome()) home.press(hot.n)
    },
  } satisfies ScreenPart
}
