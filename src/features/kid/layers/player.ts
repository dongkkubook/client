// 화면 바꾸기: 길잡이(flow/guide.ts)가 시키는 대로 층을 그리고, 손길 느낌을 얹는다. React를 모른다.
import type { ShelfBook } from '../../../api/booksClient'
import { insideOf, type ShelfEntry } from '../data/myBooks'
import { cloudNext, cloudStepOf, LAST_LANDS, staticLayers } from '../data/clouds'
import { CUT, HELLO, withFriendArt } from '../data/drawFriend'
import { drawOf, FRIEND_DRAW, withNote } from '../data/drawScreens'
import { isEaselLocked } from '../data/easelLock'
import { withFriend, type HomeFriend } from '../data/friendPicks'
import { leaveAskOf } from '../data/leaveAsk'
import { isLive } from '../data/live'
import { restOf } from '../data/rest'
import { FIRST, isNewOnly, SHELF, withTale } from '../data/storyBook'
import { turnBefore } from '../data/talk'
import { isFor, withGuest, type Guest } from '../data/guest'
import type { Hot, Layer, ScreenDef } from '../data/types'
import type { Guide, GuideHost, GuideOptions } from '../flow/guide'
import { createTimers } from '../flow/timers'
import { calm } from './calm'
import type { FriendArtMaker } from './friendArt'
import type { GuestArtMaker } from './guestArt'
import type { ImageCache } from './images'
import { bindFeel } from './input'
import { feelOf, kindOf, sameScene } from './kind'
import type { Microphone } from './microphone'
import { dressMusic, musicOffImages } from './music'
import { bookImages, makeBooks } from './screens/storyPick'
import { dismiss, fillCloudBar, isHint } from './screens/cloudPlay'
import { curtainImages, hangCurtain, OPENING } from './screens/curtain'
import { CUT_FADE, greet, openCut } from './screens/cutFriend'
import { createDrawBoard } from './screens/drawBoard'
import { isChosenFriend, isMoving, respond } from './screens/friends'
import { createFriendTalk, isBubble, talkImages } from './screens/friendTalk'
import { HOME, type HomeScreen } from './screens/home'
import { makeMic, micImages } from './screens/mic'
import { barOnly, loadedScreen, loadingScreen, LOADING_IMAGES, playLoading, startScreen } from './screens/loading'
import { bindBook, bindBookDrag, openPulled, spreadImages } from './screens/storyBook'
import { BARE_SHELF, mountShelf, pulledCover, shelfImages, type ShelfSpot } from './screens/shelf'
import { openStory, storyImages, STORY_STARTS } from './screens/storyOpen'
import { isOver, isScenery, sceneOf, TALK_DELAY, uncover, type StoryStageControl } from './screens/storyStageControl'
import { View, type Item } from './view'

export type PlayerOptions = {
  screens: Record<string, ScreenDef>
  images: ImageCache
  /** 층 대신 three.js로 그리는 홈. 이 화면만 스스로 그리고 스스로 움직인다 */
  home: HomeScreen
  /** 정한 친구 */
  friend: () => HomeFriend
  /** 고른 동화의 주인공 */
  hero: () => string
  /** 화면에 서버의 글을 담는다. 서버와 만드는 이야기가 아니면 그대로다 */
  tell?: (def: ScreenDef) => ScreenDef
  /** 아이 그림을 이야기와 책에 넘겨주는 곳 */
  art: GuestArtMaker
  /** 친구 그리기에서 오려 낸 친구 */
  made: FriendArtMaker
  /** 그림에 맞는 그리기 화면으로 간다 */
  draw: (id: string) => void
  /** 마이크를 못 쓸 때 갈 그리기 화면 */
  draws: () => string
  /** 진짜 마이크 */
  mic: Microphone
  /** 마이크를 못 쓸 때 알린다 */
  noMic: () => void
  /** "다 했어요!"가 나오거나 숨었다 */
  refresh: () => void
  /** 이야기의 사건과 질문에서 배경과 주인공을 그리는 무대 */
  story: StoryStageControl
  /** 내 책장에 꽂힌 책 */
  books: () => readonly ShelfEntry[]
  /** 음악을 켰는지 */
  music: () => boolean
  resting: Guide['resting']
  /** 누르지 않고 다음 화면으로 간다 (구름을 다 걷었을 때) */
  go: (id: string, hurried?: boolean) => void
  /** 책장의 책을 눌렀다 */
  openBook: (book: ShelfEntry) => void
  /** 서버의 책을 받아 온다. 펼칠 수 있으면 true */
  loadBook?: (book: ShelfBook) => Promise<boolean>
  /** 스스로 움직이던 화면이 자리를 잡았다. 이제 누를 곳을 놓는다 */
  arrive: (id: string, hurried: boolean) => void
}

/** 톡 치고 바로 떼어도 눌린 모습이 이만큼(ms)은 보인다 */
const PRESS_MIN = 90
/** 새 장면이 눈에 보일 만큼 나타날 때까지(ms) 누르기를 막는다. 다 나타날 때까지 기다리지 않는다 */
const SHOW_LOCK = 100

/** 문지를 때 다음 자리를 볼 때까지의 거리(px): 구름을 하나 걷은 뒤, 아직 걷은 것이 없을 때. 브라우저는 15px 넘게 밀린 것을 누르기로 보지 않아 그보다 짧게 둔다 */
const RUB_STEP = 120
const RUB_NEAR = 14
/** 구름이 없는 곳만 이만큼(px) 문지르면 가장 가까운 구름을 걷는다. 가운데만 문지르는 아이도 막히지 않는다 */
const RUB_EMPTY = 110

/** 표지 주소는 읽을 때마다 바뀌므로, 책장이 달라졌는지는 책과 제목으로만 본다 */
const shelfKey = (books: readonly ShelfEntry[]) => JSON.stringify(books.map((book) => (typeof book === 'string' ? book : [book.id, book.title])))

export function createPlayer(root: HTMLElement, { screens, images, home, friend, hero, tell = (def) => def, art, made, draw, draws, mic, noMic, refresh, story, books, music, openBook, loadBook, resting, go, arrive }: PlayerOptions) {
  let view: View | null = null
  let id = ''
  let disposed = false
  const board = createDrawBoard(draw, refresh)
  /** 떠 있는 책장에 꽂힌 책과, 그 책장을 치우는 함수 */
  let shelved = ''
  let clearShelf = () => {}
  const spot: ShelfSpot = { left: null }
  /** 책장에서 꺼내 읽고 있는 책의 표지. 꺼내는 동안부터 책장이나 홈으로 돌아갈 때까지 있다 */
  let pulled: Layer | undefined
  const isHome = () => home.ids.includes(id)
  const chat = createFriendTalk()
  /** 꺼낸 책은 이미 완성한 책이라 지금 그린 그림을 얹지 않는다 */
  const guest = (): Guest => (pulled ? { pulled: true } : { art: art.art(), pink: friend().key === 'whale' })
  /** 정한 친구가 말하고, 도화지의 쪽지와 완성 책에는 고른 동화가, 이야기에는 새 친구가 담긴 화면 */
  const defOf = (screenId: string) => tell(withFriendArt(withGuest(withNote(withTale(withFriend(screens[screenId], friend()), hero()), hero()), guest()), made.art()))
  /** 새 이야기의 구름으로 처음 들어가는지. 이때 도화지의 그림을 넘겨받는다 */
  const starts = (screenId: string) => !!cloudStepOf(screenId) && !cloudStepOf(sceneOf(id))
  /** 넘겨받은 그림의 마지막 획. 넘겨받은 뒤 화면이 바뀌기 전에 더 그으면 달라지므로 다시 넘겨받는다 */
  const lastLine = () => board.drawn()?.at(-1) ?? null
  let handing: { line: ReturnType<typeof lastLine>; done: boolean; wait: Promise<void> } | undefined
  /** 도화지의 그림을 넘겨받는다. 기다리는 사이에 또 눌러도 처음부터 다시 오리지 않는다 */
  const hand = () => {
    const line = lastLine()
    if (handing && handing.line === line) return handing.wait
    const mine = { line, done: false, wait: art.take(board.drawn()).then(() => { mine.done = true }) }
    handing = mine
    return mine.wait
  }
  /** 친구를 오려 낸 때의 마지막 획. 더 그렸으면 다시 오린다 */
  let cutLine: ReturnType<typeof lastLine> | undefined
  const isCut = () => !!made.art() && cutLine === lastLine()
  /** 로딩 막대를 끝까지 채운다 */
  let fillBar = () => {}
  /** 책이 열리는 동안에만 있다. 부르면 빨라진다 */
  let hurry: (() => void) | null = null
  let hurried = false
  /** 다리가 무너진 뒤에 글을 띄우는 타이머와, 아직 글을 띄우지 않은 화면 */
  const talk = createTimers()
  let silent = ''
  /** 화면을 보고 있지 않다 */
  let away = false
  /** 멈췄던 커튼이 아직 열리는 중이다 */
  let shut = false
  /** 이 화면을 띄운 때 */
  let shownAt = 0
  /** 구름이 없는 곳만 문지른 거리(px) */
  let emptied = 0
  /** 보고 있고, 나가기 확인도 커튼도 없을 때만 무대를 움직인다 */
  const playStory = () => { if (screens[id] && story.draws(defOf(id))) story.play(!away && !shut && !isOver(id)) }
  /** 기기가 마이크를 가져가면 내 차례 화면으로 돌아간다 */
  const lost = () => {
    const turn = turnBefore(id)
    if (disposed || !turn) return
    mic.close()
    go(turn)
  }

  /** 층으로 그릴 것. 무대가 그리는 배경과 주인공은 뺀다 */
  const drawn = (screenId: string): ScreenDef => {
    const def = defOf(screenId)
    return { ...def, layers: story.draws(def) ? def.layers.filter((L) => !isScenery(L.p)) : staticLayers(def.layers) }
  }

  /** 무대가 다음 장면을 준비하는 동안 지금 장면을 같은 모습의 그림으로 가려 둔다. 다음 화면이 뜨면 앞 화면과 함께 사라진다 */
  const cover = async () => {
    const at = view
    if (!at || !screens[id] || !story.draws(defOf(id))) return
    const scene = staticLayers(defOf(id).layers).filter((L) => L.k && isScenery(L.p))
    await images.ensure(scene.map((L) => L.k!))
    if (view !== at || at.root.querySelector(':scope > .kid-story-fill')) return
    const fill = document.createElement('div')
    fill.className = 'kid-story-fill'
    fill.append(...scene.map((L) => at.make(L).g))
    at.root.prepend(fill)
  }

  const putBooks = (at: View) => {
    shelved = shelfKey(books())
    clearShelf = mountShelf(at, books(), spot, (book) => {
      openBook(book)
      if (!insideOf(book)) return
      pulled = pulledCover(book)
      void images.ensure(needs(FIRST))
    }, () => go(FIRST), loadBook)
  }

  /** 그 화면을 그리는 데 드는 그림 키 */
  const needs = (screenId: string): string[] => {
    if (home.ids.includes(screenId)) return home.images()
    // 그리는 도중에 화면이 바뀌어도 그림을 기다리지 않게 그리기 화면은 모두 함께 받는다
    const layers = Object.values(drawOf(screenId) ?? [screenId]).flatMap((one) => drawn(one).layers)
    return [...layers.flatMap((L) => (L.k ? [L.k] : [])), ...bookImages(layers), ...micImages(layers), ...musicOffImages(layers), ...storyImages(screenId), ...talkImages(layers), ...curtainImages(layers), ...spreadImages(layers), ...(screenId === SHELF ? shelfImages(books()) : []), ...(screenId === loadingScreen ? LOADING_IMAGES : [])]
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
    if (!o || o.g.hasAttribute('data-off') || isEaselLocked(o.L.n) || (isHome() && home.inert(o.L.n))) return undefined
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
  const unbindDrag = bindBookDrag(root.parentElement ?? root, (name) => view?.named(name))
  const feel = bindFeel(root.parentElement ?? root, { hover, press: (layer) => (layer ? pushDown(layer) : letGo()), resting })

  /** 책장에서 꺼낸 책이 펼쳐지는 때. 배경이 같아도 이어 그리지 않고, 새 화면 위에서 책을 연다 */
  const pulls = (from: string | null, next: string) => from === SHELF && next === FIRST && !!pulled
  // 오리기는 바탕이 같아도 새로 띄운다. 스스로 그리고 스스로 움직인다
  const joins = (next: string) => !!view && next !== CUT && !pulls(id, next) && !home.ids.includes(next) && !!screens[id] && !!screens[next] && sameScene(screens[id], screens[next])

  return {
    joins,
    show(next: string, from: string | null, duration: number) {
      const cover = pulls(from, next) ? pulled : undefined
      if (next === SHELF || home.ids.includes(next)) pulled = undefined
      const def = chat.say(drawn(next), from ? screens[from] : undefined)
      const before = view
      id = next
      if (!turnBefore(next)) mic.close()
      handing = undefined
      shownAt = performance.now()
      const step = cloudStepOf(next)
      if (step) story.river()?.enter(step)
      talk.clear()
      const staged = story.draws(defOf(next))
      /** 첫 장면에서 사건으로: 뒤에 준비해 둔 무대가 같은 그림에서 이어 간다 */
      const opens = staged && !!from && STORY_STARTS.includes(from)
      // 내 책장은 빈 책장과 배경이 같아도 새로 띄운다. 이어 쓰면 배경의 층 번호가 책을 덮는다
      // 첫 장면의 입체 마을은 층 밖에 있다. 서버 배경이 달라지면 새 화면으로 함께 교체한다.
      const changedPlace = isLive(next) && before?.named('무대 배경')?.L.k !== def.layers.find(L => L.n === '무대 배경')?.k
      const same = !changedPlace && !!from && next !== SHELF && next !== CUT && !cover && sameScene(screens[from], screens[next])
      // 커튼이 열린 뒤에 이어 간다. 커튼에 가려 못 보는 장면이 없게 한다
      shut = from === restOf(next)
      const late = shut ? OPENING : 0
      if (shut) talk.after(late, () => {
        shut = false
        playStory()
      })
      playStory()
      // 무대는 이 바탕 뒤에 있다. 무대에서 떠날 때는 새 화면이 다 덮은 뒤에 칠한다
      const paint = () => {
        root.style.background = staged ? '' : (def.bg ?? '')
        if (!story.keeps(screens[next])) story.drop()
      }
      if (staged || !from || !story.draws(defOf(from))) paint()
      if (before && from && !isHome() && (same || opens)) {
        const sound = before.named('음악')?.L.k
        if (opens) {
          uncover(before, duration)
          silent = next
        }
        if (silent === next) {
          before.morph({ ...def, layers: def.layers.filter((L) => !L.n.endsWith('내레이션')) }, duration, late)
          talk.after(TALK_DELAY + late, () => {
            silent = ''
            before.morph(def, 300)
          })
        } else before.morph(def, duration, late)
        if (from === leaveAskOf(next)) before.returnTop()
        makeMic(before, mic)
        hangCurtain(before)
        bindBook(before)
        fillCloudBar(before, step === 'cloud' ? (story.river()?.cleared() ?? 0) : 1)
        board.enter(before, next)
        if (next === HELLO) greet(before)
        // 숨었다가 다시 나왔거나 그림이 바뀐 음악 버튼도 꺼진 모습으로 보인다
        if (!music() && before.named('음악')?.L.k !== sound) dressMusic(before, false, false)
        if (next === loadedScreen) fillBar()
        // 이어 그리는 화면은 바뀌는 중에도 누를 수 있다. 책을 빠르게 바꿔 눌러도 놓치지 않는다
        return 0
      }
      silent = ''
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
      } else if (next === CUT) {
        hurried = false
        hurry = openCut(fresh, def, made.art()!, () => {
          hurry = null
          go(HELLO, hurried)
        })
      } else fresh.fill(def)
      if (next === SHELF) putBooks(fresh)
      makeBooks(fresh)
      makeMic(fresh, mic)
      bindBook(fresh)
      fillCloudBar(fresh, step === 'cloud' ? (story.river()?.cleared() ?? 0) : 1)
      board.enter(fresh, next)
      if (next === HELLO) greet(fresh)
      if (!music()) dressMusic(fresh, false, false)
      // 오리기는 그리던 종이와 같은 자리에서 시작하므로, 줄어들기 전에 다 나타나게 한다
      const fade = calm ? 0 : next === CUT ? CUT_FADE : Math.max(duration, 280)
      const done = () => {
        before?.destroy()
        if (view === fresh) paint()
      }
      // 무대는 층 뒤에 있으므로, 앞 화면이 걷혀야 보인다
      if (before && fade && staged) before.root.animate([{ opacity: 1 }, { opacity: 0 }], { duration: fade, fill: 'forwards' })
      if (cover) {
        const out = before?.root.querySelector<HTMLElement>('.kid-pulled')
        out?.remove()
        openPulled(fresh, cover, out)
      }
      if (before && fade) fresh.root.animate([{ opacity: cover ? 1 : 0 }, { opacity: 1 }], { duration: fade, easing: 'ease-out' }).finished.then(done, done)
      else done()
      return Math.min(fade, SHOW_LOCK)
    },
    /** 책이 열리는 중인지. 그동안에는 누를 곳이 없다 */
    opening: () => !!hurry,
    hurry() {
      hurried = true
      hurry?.()
    },
    /** 화면을 보고 있지 않은 동안(true) 이야기를 멈춘다 */
    hold(on: boolean) {
      away = on
      talk.hold(on)
      playStory()
      if (!on) return
      mic.close()
      const turn = turnBefore(id)
      if (turn) go(turn)
    },
    setMusic(on: boolean) {
      if (view) dressMusic(view, on, true)
    },
    /** 책장 화면이 떠 있을 때 책 목록이 달라졌으면 다시 그리고, 비었으면 홈으로 돌아간다. 빈 책장에 책이 도착하면 내 책장으로 간다 */
    syncShelf() {
      if (id === BARE_SHELF && books().length) return go(SHELF)
      if (id !== SHELF || !view || pulled || shelved === shelfKey(books())) return
      if (!books().length) return go(HOME)
      clearShelf()
      putBooks(view)
    },
    appears: (layer) => {
      const o = view?.find(layer)
      // 무대가 그리는 것(마지막 구름)은 층이 없다
      return o?.kept ? null : (o?.wait ?? screens[id]?.layers.find((L) => L.id === layer)?.after ?? 0)
    },
    arrive(next) {
      id = next
    },
    settled(now, around) {
      const inStory = (story.keeps(screens[now]) || isLive(now)) && !isOver(now)
      const near = [now, ...around].filter((one) => !pulled || !isNewOnly(one))
      // 이야기 밖에서는 준비하지 않는다. 그리기의 뒤로는 동화마다 다른 질문으로 가서 어느 무대가 필요할지 모른다
      const soon = story.keeps(screens[now]) && near.find((one) => screens[one] && story.isStaged(screens[one]))
      // 책이 펼쳐지는 동안에는 홈을 치우거나 무대를 준비하지 않는다. 다 펼쳐지면 다시 불린다
      if (!hurry) {
        if (inStory) home.release()
        if (soon) void story.prepare(defOf(soon))
      }
      images.keep(near.flatMap(needs))
      // 한꺼번에 받으면 서로 늦어지므로, 지금 화면부터 누를 곳의 순서대로 받는다. 화면이 바뀌면 남은 것은 부르지 않는다
      void (async () => {
        for (const one of near) {
          if (disposed || id !== now) return
          await images.ensure(needs(one))
        }
      })()
      setTimeout(() => {
        if (disposed || id !== now) return
        // 누를 곳이 새로 놓인 다음에, 멈춰 있는 마우스 아래에 무엇이 있는지 다시 본다
        feel.refresh()
        // 이야기 화면에서는 홈을 다시 짓지 않고, 그 밖의 화면(나가기 확인 포함)에서만 뒤에서 준비한다. 멈춤 커튼(SCR-67)은 나가기 확인을 거쳐야 홈에 가므로 뺀다
        if (!inStory && screens[now].code !== 'SCR-67') images.ensure(needs(now)).then(() => { if (!disposed && id === now) void home.prepare(!!screens[now].code?.startsWith('SCR-66')) })
      }, 0)
    },
    pressed(hot: Hot) {
      // 손가락과 마우스는 누르는 순간(bindFeel) 이미 눌렸다. 키보드로 눌렀을 때만 여기서 눌렀다 뗀다
      if (hot.layer && !feel.touched()) {
        pushDown(hot.layer)
        letGo()
      }
      if (isHome()) home.press(hot.n)
      board.press(hot)
      const friend = isChosenFriend(hot.n) && view?.find(hot.layer!)
      if (view && friend && !isMoving(friend)) {
        const bubble = view.items.find((o) => isBubble(o.L))
        if (bubble) view.reword(bubble, chat.again(bubble.L))
        respond(friend, chat.order())
      }
      if (cloudStepOf(id) !== 'play' || !hot.layer) return
      const rider = hot.n.startsWith('주인공 / ')
      if (!rider && !hot.n.startsWith('아이 그림 / ')) return
      story.river()?.touch(rider ? 'rider' : 'friend')
      // 무대를 열지 못했으면 층이 움직인다
      const flat = view?.find(hot.layer)
      if (flat) respond(flat)
      dismiss(view?.items.find(({ L }) => isHint(L.n)))
    },
    /** 문지르기를 받지 않는 위쪽 버튼인지 */
    isTop: (layer?: string) => {
      const o = layer ? view?.find(layer) : undefined
      return !!o && kindOf(o.L) === 'top'
    },
    /** 문지르는 화면이 떠 있는지 */
    rubs: () => !!story.river(),
    /** 구름을 문지른다. 다음 소식을 들을 때까지 문지를 거리를 돌려주고, 손길을 그만 들으려면 0이다 */
    rub(x: number, y: number, start: boolean) {
      const [river, step] = [story.river(), cloudStepOf(id)]
      // 확인 화면에서도 문지르던 손이 남아 있을 수 있다. 듣기만 하고 아무 일도 하지 않는다
      if (isOver(id)) return RUB_NEAR
      if (!step || !river || !view || away) return 0
      // 마지막 구름은 다 내려온 뒤에 콕 누르거나 조금이라도 문지르면 걷힌다. 누른 것은 길잡이가 받는다
      if (step === 'last' && !start && performance.now() - shownAt > LAST_LANDS) go(cloudNext(id))
      if (step !== 'cloud') return RUB_NEAR
      // 빈 곳은 콕 누르면 바로, 문지르면 구름 위보다 천천히 가까운 구름이 걷힌다
      if (!start) emptied += RUB_NEAR
      const cloud = river.sweep(x, y, start || emptied > RUB_EMPTY)
      if (cloud) {
        emptied = 0
        dismiss(view.named(`구름 ${cloud}`))
        dismiss(view.items.find(({ L }) => isHint(L.n)))
        fillCloudBar(view, river.cleared())
      }
      // 다 걷고 다음 그림을 기다리다 홈에 다녀왔으면, 다시 만질 때 넘어간다
      if (river.cleared() === 1 && (cloud || start)) go(cloudNext(id))
      return cloud ? RUB_STEP : RUB_NEAR
    },
    shuts: (hot: Hot) => (id === SHELF && !!pulled) || board.shuts(hot),
    hides: (hot: Hot) => board.hides(hot) || !isFor(hot, guest()),
    ready: (one) => (!turnBefore(one) || mic.on()) && (one !== CUT || isCut()) && (one !== HELLO || !!made.art()) && (!starts(one) || (!!handing?.done && handing.line === lastLine())) && (!usesHome(one) || home.ready()) && story.settled(defOf(one)) && waitsFor(one).every((keys) => images.ready(keys, cloudStepOf(one) === 'open')),
    async prepare(one) {
      const at = id
      if (starts(one)) await hand()
      if (one === CUT && !isCut()) {
        cutLine = lastLine()
        made.take(board.drawn())
      }
      // 오릴 그림이 없으면 도화지로 간다
      if ((one === CUT || one === HELLO) && !made.art()) return go(FRIEND_DRAW.blank)
      // 로딩 중에는 화면에 보일 그림이 먼저다
      if (one === loadedScreen) await images.ensure(needs(one))
      if (usesHome(one)) await home.prepare()
      if (story.isStaged(screens[one]) && !story.settled(defOf(one))) {
        // 무대를 바꾸면 되돌릴 수 없으므로 층의 그림부터 받는다
        await Promise.all([cover(), ...waitsFor(one).map(images.ensure)])
        if (disposed || id !== at) return
        await story.prepare(defOf(one))
      }
      const waitImages = Promise.all(waitsFor(one).map(images.ensure))
      const turn = turnBefore(one)
      if (turn) {
        const opened = await mic.open(lost)
        // prepare가 끝나기 전에 go를 불러야 guide.go의 대기(waitId)가 취소되어 다시 묻지 않는다
        if (opened !== 'on') {
          if (!disposed && id === at) {
            if (opened === 'refused') {
              noMic()
              go(draws())
            } else go(turn)
          }
          return
        }
        await waitImages
        if (!mic.on() && !disposed && id === at) go(turn)
        return
      }
      await waitImages
      // 장면이 열릴 때는 실패를 준비 완료로 보지 않는다. 길잡이가 아직 기다리는 경우에만 다시 준비한다.
      if (cloudStepOf(one) === 'open' && !disposed && id === at) await images.retryFailed(needs(one))
    },
    dispose() {
      disposed = true
      mic.close()
      talk.clear()
      story.drop()
      art.dispose()
      board.dispose()
      feel.dispose()
      unbindDrag()
      view?.destroy()
      root.replaceChildren()
      images.clear()
    },
  } satisfies Omit<GuideHost, 'toast' | 'toggle' | 'open'> & Pick<GuideOptions, 'shuts' | 'hides'> & { isTop(layer?: string): boolean; rub(x: number, y: number, start: boolean): number; rubs(): boolean; opening(): boolean; hurry(): void; hold(on: boolean): void; setMusic(on: boolean): void; syncShelf(): void; dispose(): void }
}
