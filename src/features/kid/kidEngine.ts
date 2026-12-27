// 아이 화면 엔진을 조립한다: 자료 + 길잡이 + 화면 그리기 + 상태. React는 이 파일이 돌려주는 것만 부른다.
import { HOME_BASE, kidData, LAYER_BASE } from './data'
import { cloudNext } from './data/clouds'
import { CUT } from './data/drawFriend'
import { drawAfterTalk, keepsFirst } from './data/drawScreens'
import { EMPTY_SHELF, insideOf, type ShelfEntry } from './data/myBooks'
import { withFriends } from './data/swapFriend'
import { friendIds, friendOf, homeFriend, NEW_FRIEND } from './data/friendPicks'
import { staysFirst } from './data/leaveAsk'
import { isLive, withLive } from './data/live'
import { heroOf, isReading, TALE } from './data/storyBook'
import { createGuide, type Guide } from './flow/guide'
import { childId, freshKidState, useKid } from './kidStore'
import { calm } from './layers/calm'
import { createFriendArt } from './layers/friendArt'
import { createGuestArt } from './layers/guestArt'
import { browserIo, createImageCache } from './layers/images'
import { bindInput, bindRub } from './layers/input'
import { createMicrophone } from './layers/microphone'
import { W } from './layers/motion'
import { createPlayer } from './layers/player'
import { createHomeScreen, HOME } from './layers/screens/home'
import { STORY_STARTS } from './layers/screens/storyOpen'
import { createStoryStageControl } from './layers/screens/storyStageControl'
import { createLiveStory } from './liveStory'

const TOAST_MISSING = '이 화면은 아직 넣지 않았어요'
const TOAST_NO_MIC = '오늘은 그림으로 들려줄래?'
/** 알림이 떠 있는 시간(ms) */
const TOAST_MS = 1800
/** 창 크기가 바뀐 뒤 PaperShell이 배율을 다시 셈할 때까지 기다린다(ms) */
const REFIT_DELAY = 100
/** 누르지 않고 화면이 넘어갈 때 */
const GLIDE = { type: 'SMART_ANIMATE', d: 0.3 }

export type KidEngineOptions = {
  /** 1194×834 무대. 창에 맞춰 줄이는 일은 PaperShell이 한다 */
  stage: HTMLElement
  /** 화면을 그려 넣는 곳 (무대 안) */
  views: HTMLElement
  onOpenParentGate: () => void
}

export function createKidEngine({ stage, views, onOpenParentGate }: KidEngineOptions) {
  const { screens, flow } = kidData
  let books: readonly ShelfEntry[] = []
  const fresh = freshKidState()
  useKid.setState({ ...fresh, vars: { ...fresh.vars, [EMPTY_SHELF]: true } })

  let toastTimer: ReturnType<typeof setTimeout> | undefined
  const toast = (text = TOAST_MISSING) => {
    useKid.setState({ toast: text, toastOn: true })
    clearTimeout(toastTimer)
    toastTimer = setTimeout(() => useKid.setState({ toastOn: false }), TOAST_MS)
  }

  const art = createGuestArt()
  const made = createFriendArt({
    drawings: () => useKid.getState().drawings,
    // 액자에 걸린 친구의 그림과 방금 그린 것만 남긴다
    keep: (id, commands) => useKid.setState(({ vars, drawings }) => ({ vars: { ...vars, [NEW_FRIEND]: id }, drawings: new Map([...drawings].filter(([one]) => friendIds(vars).includes(one))).set(id, commands) })),
  })
  const images = createImageCache(LAYER_BASE, browserIo((key, load) => (/^friend-|-mine~/.test(key) ? made : art).dress(key, load)))
  const friend = () => homeFriend(useKid.getState().vars)
  const home = createHomeScreen({
    def: screens[HOME],
    friend,
    friends: () => friendIds(useKid.getState().vars).map(friendOf),
    // three.js 장면은 홈을 준비할 때 따로 내려받는다
    load: async () => (await import('../../stages/home/homeStage')).createHomeStage({ base: HOME_BASE, books: books.length, calm, dress: made.dress, piece: made.piece }),
    arrive: (hurried) => guide.arrive(HOME, hurried),
    scale: () => stage.getBoundingClientRect().width / W || 1,
    base: HOME_BASE,
  })
  const live = createLiveStory({
    child: childId,
    cur: () => useKid.getState().cur,
    go: (id) => guide.go(id, GLIDE),
    toast,
    drawing: art.png,
    begin: () => void art.take(null),
  })
  const story = createStoryStageControl((stage) => useKid.setState({ stage }), art.urlOf, () => {
    const { cur } = useKid.getState()
    if (cur && story.sails(cur)) guide.follow(cloudNext(cur), GLIDE)
  })
  const mic = createMicrophone()
  const player = createPlayer(views, {
    screens,
    images,
    home,
    friend,
    hero: () => heroOf(useKid.getState().vars),
    tell: (def) => withLive(def, live.now(), art.art(), friend().key),
    art,
    made,
    faces: (def) => withFriends(kidData.screens, def, useKid.getState().vars),
    draw: (id) => guide.go(id, GLIDE),
    draws: () => drawAfterTalk(useKid.getState().vars),
    mic,
    noMic: () => toast(TOAST_NO_MIC),
    refresh: () => guide.refresh(),
    story,
    books: () => books,
    music: () => useKid.getState().music,
    openBook(book) {
      const tale = insideOf(book)
      if (tale) useKid.setState(({ vars }) => ({ vars: { ...vars, [TALE]: tale } }))
      else toast('이 책은 아직 펼칠 수 없어요')
    },
    resting: (index, at, when) => guide.resting(index, at, when),
    go: (next, hurried) => guide.follow(next, GLIDE, hurried),
    arrive: (id, hurried) => guide.arrive(id, hurried),
  })
  const guide: Guide = createGuide({
    screens,
    flow,
    store: { get: useKid.getState, set: useKid.setState },
    host: {
      ...player,
      show(id, from, duration) {
        live.entered(id, from)
        return player.show(id, from, duration)
      },
      settled: (id, around) => player.settled(id, live.ahead(around)),
      toast,
      toggle() {
        const music = !useKid.getState().music
        useKid.setState({ music })
        player.setMusic(music)
      },
      open: onOpenParentGate,
    },
    custom: Object.fromEntries([
      ...home.ids.map((id) => [id, { group: 'home', busy: home.busy }]),
      ...STORY_STARTS.map((id) => [id, { group: 'story', busy: player.opening }]),
    ]),
    // 로딩은 세워 든 동안에도 준비를 마친다. 이야기와 책 읽기만 멈춘다
    holds: (id) => isReading(id) || isLive(id) || (!!screens[id] && story.keeps(screens[id])),
    shuts: player.shuts,
    hides: player.hides,
    leads: (id) => id === CUT || story.sails(id),
    reads: () => !!live.now(),
    reroute: live.route,
    calm,
  })

  const clickStage = () => {
    home.click()
    player.hurry()
  }
  const unbindInput = bindInput(stage, guide, { clickStage, look: home.look, wins: (layer, other) => staysFirst(layer, other) || keepsFirst(layer, other) })
  const unbindRub = bindRub(stage, player.rub, player.isTop, player.rubs)
  let refitTimer: ReturnType<typeof setTimeout> | undefined
  const refit = () => {
    clearTimeout(refitTimer)
    refitTimer = setTimeout(home.refit, REFIT_DELAY)
  }
  window.addEventListener('resize', refit)
  window.addEventListener('orientationchange', refit)

  return {
    open: (id: string) => guide.go(id),
    /** 화면을 보고 있지 않은 동안(true) 이야기를 멈추고, 돌아오면 이어 간다 */
    hold(on: boolean) {
      guide.hold(on)
      player.hold(on)
    },
    /** 완성한 책 목록을 바꾼다. 엔진과 홈 캔버스는 그대로 두고 책장 모습과 숫자만 고친다 */
    setBooks(next: readonly ShelfEntry[]) {
      books = next
      useKid.setState(({ vars }) => ({ vars: { ...vars, [EMPTY_SHELF]: !next.length } }))
      home.setBooks(next.length)
      player.syncShelf()
    },
    dispose() {
      unbindInput()
      unbindRub()
      window.removeEventListener('resize', refit)
      window.removeEventListener('orientationchange', refit)
      clearTimeout(refitTimer)
      clearTimeout(toastTimer)
      live.dispose()
      guide.dispose()
      player.dispose()
      home.dispose()
    },
  }
}
