// 아이 화면 엔진을 조립한다: 자료 + 길잡이 + 화면 그리기 + 상태. React는 이 파일이 돌려주는 것만 부른다.
import { ApiError } from '../api/request'
import { readEnding } from '../api/booksClient'
import { hearScene, type Scene } from '../api/storyClient'
import { cloudNext, cloudStepOf, createBookPictures, createGuestArt, createLiveStory, createMicrophone, createNarration, createStoryStageControl, drawAfterTalk, isLive, lineSource, liveFlow, previousDrawing, readConfirmation, isOver, leaveAskOf, sceneOf, staysFirst, STORY_STARTS, TALES, talkingAfter, TALK_IDS, tellOf, turnBefore, withEnding, withLive } from '../features/story'
import { LAST_CLOUD } from '../features/minigames/clouds'
import { screenData } from './screenData'
import { HOME_BASE, LAYER_BASE } from '../figma/assets'
import { FRIEND_PAPER, HERO_PAPER, LAYER } from '../figma/ids'
import { BY_COLOR, callOf, CAN_NAME, createEaselArt, createFriendArt, createHeroNaming, friendIds, friendsOf, HEARING, homeFriend, isCutting, isDrawn, namingOf, NEW_COLOR, NEW_FRIEND, NEW_NAME, SPOKE, standUrl, withFriends, withHeroName } from '../features/friends'
import { DRAW_IDS, FRIEND_DRAW, keepsFirst } from '../features/drawing'
import { BOOK_COVER, createSavedBook, EMPTY_SHELF, heroOf, insideOf, isReading, TALE, withLeaf, type ShelfEntry } from '../features/shelf'
import { createGuide, type Guide } from '../screen-player/guide'
import { childId, freshState, usePlay } from './store'
import { calm } from '../screen-player/calm'
import { browserIo, createImageCache } from '../screen-player/images'
import { bindInput, bindRub } from '../screen-player/input'
import { W } from '../screen-player/motion'
import { createPlayer } from './player'
import { createLoading } from '../features/loading'
import { createHomeScreen, HOME, loadedScreen, loadingScreen, startScreen } from '../features/home'

const TOAST_MISSING = '이 화면은 아직 넣지 않았어요'
const TOAST_NO_MIC = '오늘은 그림으로 들려줄래?'
/** 알림이 떠 있는 시간(ms) */
const TOAST_MS = 1800
/** W-26 SAFE-03. 입력을 되풀이하지 않고 기존 마이크 화면으로 안내한다. */
const SPEAK_AGAIN = '다른 말로 해볼래요'
/** 창 크기가 바뀐 뒤 PaperShell이 배율을 다시 셈할 때까지 기다린다(ms) */
const REFIT_DELAY = 100
/** 누르지 않고 화면이 넘어갈 때 */
const GLIDE = { type: 'SMART_ANIMATE', d: 0.3 }

export type EngineOptions = {
  /** 1194×834 무대. 창에 맞춰 줄이는 일은 PaperShell이 한다 */
  stage: HTMLElement
  /** 화면을 그려 넣는 곳 (무대 안) */
  views: HTMLElement
  onOpenParentGate: () => void
}

/** 콩이의 그림 */
const KONG = { k: 'p812730c6de', w: 552, h: 650 }
/** 홈에 들어가기 전의 화면. 첫 화면이 뜨기 전은 null */
const BEFORE_HOME = [null, loadingScreen, loadedScreen, startScreen]

export function createEngine({ stage, views, onOpenParentGate }: EngineOptions) {
  const { screens, flow } = screenData
  let books: readonly ShelfEntry[] = []
  const fresh = freshState()
  usePlay.setState({ ...fresh, vars: { ...fresh.vars, [EMPTY_SHELF]: true } })

  let toastTimer: ReturnType<typeof setTimeout> | undefined
  const toast = (text = TOAST_MISSING) => {
    usePlay.setState({ toast: text, toastOn: true })
    clearTimeout(toastTimer)
    toastTimer = setTimeout(() => usePlay.setState({ toastOn: false }), TOAST_MS)
  }

  const art = createGuestArt()
  const made = createFriendArt({
    drawings: () => {
      const { drawings, hero } = usePlay.getState()
      return hero ? new Map(drawings).set(hero.id, hero.commands) : drawings
    },
    // 액자에 걸린 친구의 그림과 방금 그린 것만 남긴다. 이젤의 주인공은 액자에 걸리지 않아 따로 적는다
    keep: (id, commands, hero, color) => usePlay.setState(hero
      // 색으로 지은 이름은 더 그려서 가장 많은 색이 바뀌면 함께 바뀐다
      ? ({ hero: old }) => ({ hero: { ...old, id, commands, color, name: old?.byColor ? color : old?.name } })
      : ({ vars, drawings }) => ({ vars: { ...vars, [NEW_FRIEND]: id, [NEW_COLOR]: callOf(color), ...(vars[BY_COLOR] && { [NEW_NAME]: callOf(color) }) }, drawings: new Map([...drawings].filter(([one]) => friendIds(vars).includes(one))).set(id, commands) })),
  })
  const easel = createEaselArt()
  const images = createImageCache(LAYER_BASE, browserIo((key, load) => (pictures.handles(key) ? pictures : key.startsWith('xeasel~') ? easel : /^friend-|-mine~/.test(key) ? made : art).dress(key, load)))
  const pictures = createBookPictures({
    screen: screens[tellOf(TALES[0].question)],
    scene: () => live.now()?.scene,
    dress: art.dress,
    read: readEnding,
    ready: (id, url) => player.pictured(id, url),
  })
  const friend = () => homeFriend(usePlay.getState().vars)
  const home = createHomeScreen({
    def: screens[HOME],
    friend,
    friends: () => friendsOf(usePlay.getState().vars),
    // three.js 장면은 홈을 준비할 때 따로 내려받는다
    load: async () => (await import('../stages/home/homeStage')).createHomeStage({ base: HOME_BASE, books: books.length, calm, dress: made.dress, piece: made.piece }),
    arrive: (hurried) => guide.arrive(HOME, hurried),
    scale: () => stage.getBoundingClientRect().width / W || 1,
    base: HOME_BASE,
  })
  const loading = createLoading({
    stage,
    views,
    friend() {
      const { id, name, flat } = friend()
      const drawing = isDrawn(id) && usePlay.getState().drawings.get(id)
      // 처음 친구 콩이는 입체 홈에만 서 있어 그림이 따로 적혀 있지 않다
      const { k, w, h } = { ...KONG, ...flat }
      return { name, src: (drawing && standUrl(drawing)) || `${LAYER_BASE}${k}.webp`, ratio: h / w }
    },
  })
  /** 로딩창을 걷고 갈 화면. 그림을 받는 중이거나 다 됐다고 말하는 중이다 */
  let landing: { id: string } | undefined
  /** 그 화면으로 가다가 나가기를 물었다. "더 볼래!"를 누르면 이어서 간다 */
  let left: { id: string; again: () => void } | undefined
  /** 답을 보낸 질문 */
  let asked: Scene | undefined
  /** 하던 로딩창을 바로 다시 띄운다 */
  let resumeLoading = () => {}
  /** 창 뒤에서 자리를 잡아 아직 읽어 주지 않은 화면 */
  let unread: string | undefined
  /** 로딩창 뒤에서 그림까지 준비한 다음에 창을 걷으며 간다 */
  const land = async (id: string) => {
    const mine = (landing = { id })
    while (!player.ready(id)) {
      await player.prepare(id)
      if (landing !== mine) return
    }
    // 못 알아들어 다시 물을 때는 다 됐다고 하지 않는다
    if (asked && live.now()?.scene === asked) {
      landing = undefined
      loading.close()
      return guide.go(id, GLIDE)
    }
    // 넘어가는 종이의 뒷면에 쓸 배경까지 받아 둔다
    if (loading.turns()) await player.scenery(id)
    if (landing !== mine || !(await loading.finish()) || landing !== mine) return
    guide.go(id, GLIDE)
    landing = undefined
    await loading.leave(player.still)
    // 낭독은 창이 다 걷힌 뒤에 시작한다. 걷히는 동안 저절로 다음 화면으로 갔으면 그 화면을 읽는다
    const { cur } = usePlay.getState()
    if (loading.active() || !cur || cur !== unread) return
    unread = undefined
    if (!player.opening()) narration.read(cur, live.now())
  }
  let confirmAfter = 0
  let hearing: AbortController | undefined
  let heard: string | null = null
  let retryScene: Scene | undefined
  let retryTurn: string | undefined
  let drawingWord: { scene: Scene; keyword: string } | undefined
  const live = createLiveStory({
    child: childId,
    cur: () => usePlay.getState().cur,
    go: (id) => (loading.active() ? void land(id) : guide.go(id, GLIDE)),
    toast,
    wait(what, place = '', now = false) {
      if (!what) return loading.close()
      guide.stay()
      asked = what === 'answer' ? live.now()?.scene : undefined
      if (asked) {
        // 들은 말을 확인하던 알림을 내린다
        clearTimeout(toastTimer)
        usePlay.setState({ toastOn: false })
        heard = null
        retryScene = undefined
      }
      const again = () => loading.begin(what, () => {
        if (what !== 'first') return guide.go(leaveAskOf(place), GLIDE)
        landing = undefined
        live.quit()
        loading.close()
      }, { now })
      resumeLoading = () => {
        now = true
        again()
      }
      again()
    },
    async drawing() {
      // 도화지는 화면을 떠나면 비워지므로 기다리기 전에 읽는다
      await art.take(player.drawn())
      return art.png()
    },
    paint: art.paint,
    begin: () => void art.take(null),
  })
  const saved = createSavedBook(toast)
  const narration = createNarration(() => guide.follow(BOOK_COVER, GLIDE))
  const story = createStoryStageControl((stage) => usePlay.setState({ stage }), art.urlOf, () => {
    const { cur } = usePlay.getState()
    if (cur && story.sails(cur) && !lineSource(cur, live.now())) guide.follow(cloudNext(cur), GLIDE)
  })
  /** 지금 이름을 짓는 차례. 이젤의 주인공이나 내 친구에서 그린 친구다 */
  const paper = () => namingOf(usePlay.getState().cur ?? '')
  const isAt = (step: 'hello' | 'turn' | 'talking' | 'named') => usePlay.getState().cur === paper()?.[step]
  const setVar = (id: string, value: boolean) => usePlay.setState(({ vars }) => ({ vars: { ...vars, [id]: value } }))
  const mic = createMicrophone(
    () => (isAt('turn') ? !!childId() : live.now()?.scene.status === 'waiting_input'),
    {
      ...HEARING,
      deaf: () => !!window.speechSynthesis?.speaking,
      spoke: (heard) => {
        setVar(SPOKE, heard)
        const talking = heard && talkingAfter(usePlay.getState().cur ?? '')
        if (talking) guide.follow(talking, GLIDE)
      },
      // 이야기의 말하기는 버튼으로만 넘어간다
      hushed: () => { if (isAt('talking')) guide.follow(paper()!.named, GLIDE) },
      // 이야기는 말할 때까지 기다린다
      silent: () => { if (isAt('turn')) void naming.listen(true) },
    },
  )
  /** 말로 이름을 붙일 수 있는지. 아이를 골랐으면 로그인과 AI 동의는 마친 것이다 */
  const canName = () => !!childId() && navigator.onLine
  /** 이름이 붙은 화면에 "바꿀래!"가 있는지. 들어올 때 정해, 보는 동안 인터넷이 끊기거나 이어져도 버튼이 사라지거나 나타나지 않는다 */
  let renames = false
  const nameOf = (at = paper()) => (at === FRIEND_PAPER ? String(usePlay.getState().vars[NEW_NAME]) : usePlay.getState().hero?.name)
  const keepName = (name?: string, byColor = false, at = paper()) => usePlay.setState(({ hero, vars }) => (at === FRIEND_PAPER ? { vars: { ...vars, [NEW_NAME]: name ?? '', [BY_COLOR]: byColor } } : { hero: hero && { ...hero, name, byColor } }))
  /** 말로 붙이지 못했으면 있던 이름을 그대로 두고, 아직 없으면 그림에 가장 많은 색으로 짓는다. 이것도 새 종이를 쓸 때까지 다시 묻지 않는다 */
  const nameMade = (name?: string) => {
    if (!name && nameOf()) return
    const { hero, vars } = usePlay.getState()
    keepName(name ?? (paper() === FRIEND_PAPER ? String(vars[NEW_COLOR]) : hero?.color), !name)
  }
  const naming = createHeroNaming({ child: childId, record: mic.finish, keep: nameMade, go: (step) => guide.go(paper()![step], GLIDE) })
  const listen = async (from: string, turn: string) => {
    const now = live.now()
    if (!now || hearing) return
    const request = new AbortController()
    hearing = request
    const current = () => hearing === request && usePlay.getState().cur === from && live.now()?.scene === now.scene
    try {
      const audio = await mic.finish()
      if (!current()) return
      const result = audio.size ? await hearScene(now.scene.id, audio, now.again || retryScene === now.scene, request.signal) : null
      if (!current()) return
      if (result === 'retry') {
        retryScene = now.scene
        retryTurn = turn
      } else if (result) {
        heard = result.keyword
        // 두 번 연달아 누른 손길로 인식 결과가 바로 제출되지 않게 한다.
        confirmAfter = Date.now() + 800
        clearTimeout(toastTimer)
        usePlay.setState({ toast: result.text, toastOn: true })
        readConfirmation(result.text, result.url, request.signal)
        return
      }
    } catch (error) {
      if (!current()) return
      if (!(error instanceof ApiError && error.code === 'NO_SPEECH')) {
        toast(error instanceof ApiError && error.code === 'CONSENT_REQUIRED' ? '어른에게 먼저 물어봐 주세요' : TOAST_NO_MIC)
        guide.go(drawAfterTalk(usePlay.getState().vars), GLIDE)
        return
      }
    }
    guide.go(turn, GLIDE)
  }
  const cancelSpeech = () => {
    hearing?.abort()
    hearing = undefined
    naming.cancel()
  }
  const player = createPlayer(views, {
    screens,
    images,
    home,
    friend,
    hero: () => heroOf(usePlay.getState().vars),
    tell: (def) => {
      const leaf = saved.now()
      if (leaf) return withLeaf(def, leaf)
      const now = live.now()
      const shown = withEnding(withLive(def, now, art.art()), now, art.art())
      if (def.id !== retryTurn || now?.scene !== retryScene) return shown
      return { ...shown, layers: shown.layers.map(layer => layer.n === '안내 친구 내레이션' ? { ...layer, say: SPEAK_AGAIN, txt: SPEAK_AGAIN } : layer) }
    },
    art,
    made,
    easel,
    faces: (def) => {
      const { vars } = usePlay.getState()
      return withHeroName(withFriends(screenData.screens, def, vars), nameOf(namingOf(def.id)), naming.again(), isAt('named') ? renames : canName())
    },
    draw: (id) => guide.go(id, GLIDE),
    // 이름을 말할 때 마이크를 못 쓰면 알리지 않고 색 이름을 붙인다
    draws: () => (isAt('turn') ? paper()!.named : drawAfterTalk(usePlay.getState().vars)),
    mic,
    noMic: () => (isAt('turn') ? nameMade() : toast(TOAST_NO_MIC)),
    refresh: () => guide.refresh(),
    story,
    books: () => books,
    music: () => usePlay.getState().music,
    openBook(book) {
      const tale = insideOf(book)
      if (tale) usePlay.setState(({ vars }) => ({ vars: { ...vars, [TALE]: tale } }))
      else toast('이 책은 아직 펼칠 수 없어요')
    },
    loadBook: saved.open,
    fetching: {
      show(cover, back) {
        loading.begin('fetch', () => {
          saved.close()
          back()
        }, { now: true, cover })
        return async () => {
          if (!(await loading.finish())) return false
          await loading.leave()
          return true
        }
      },
      close: loading.close,
    },
    live: () => !!live.now(),
    lead: loading.lead,
    picture: pictures.of,
    resting: (index, at, when) => guide.resting(index, at, when),
    go: (next, hurried) => guide.follow(next, GLIDE, hurried),
    arrive: (id, hurried) => guide.arrive(id, hurried),
  })
  const guide: Guide = createGuide({
    screens,
    flow: liveFlow(flow, screens),
    store: { get: usePlay.getState, set: usePlay.setState },
    host: {
      ...player,
      show(id, from, duration) {
        cancelSpeech()
        if (isOver(id)) {
          // 기다리다 나가기를 묻는다. 갈 곳은 잊지 않는다
          if (landing) left = { id: landing.id, again: resumeLoading }
          if (loading.active()) loading.close()
          landing = undefined
        } else {
          left = undefined
          // 창 뒤에서 다른 화면이 열렸다. 창이 남아 화면을 막지 않게 한다
          if (landing && landing.id !== id) {
            landing = undefined
            loading.close()
          }
        }
        naming.entered(id)
        // 새 종이에 그리면 이름을 다시 짓는다. 친구는 그릴 때마다 새 종이다
        if (id === HERO_PAPER.wiped) keepName(undefined, false, HERO_PAPER)
        if (id === FRIEND_DRAW.wiped || (id === FRIEND_DRAW.blank && from !== FRIEND_DRAW.drawn)) keepName(undefined, false, FRIEND_PAPER)
        if (id === namingOf(id)?.named) renames = canName()
        if (heard) {
          usePlay.setState({ toastOn: false })
        }
        const scene = live.now()?.scene
        if (scene && heard && id === previousDrawing(usePlay.getState().vars)) drawingWord = { scene, keyword: heard }
        const word = drawingWord?.scene === scene ? drawingWord?.keyword : undefined
        live.entered(id, from, heard ?? word)
        if (!DRAW_IDS.includes(id) && !TALK_IDS.includes(id)) drawingWord = undefined
        if (retryScene !== scene || cloudStepOf(id) === 'cloud') retryScene = undefined
        if (id === retryTurn && retryScene) {
          hearing = new AbortController()
          readConfirmation(SPEAK_AGAIN, null, hearing.signal)
        } else retryTurn = undefined
        heard = null
        narration.stop()
        saved.entered(id)
        return player.show(id, from, duration)
      },
      settled(id, around) {
        player.settled(id, live.ahead(around))
        if (childId() && !BEFORE_HOME.includes(id)) loading.prepare()
        unread = loading.active() ? id : undefined
        if (!player.opening() && !unread) narration.read(id, live.now())
        live.settled()
      },
      pressed(hot) {
        // 이름을 물을 수 없으면 색으로 짓는다
        if (isAt('hello') && hot.n.startsWith('다 그렸어!') && !canName()) nameMade()
        setVar(CAN_NAME, canName())
        if (hot.n === '다음 이야기') narration.stop()
        player.pressed(hot)
      },
      toast,
      toggle() {
        const music = !usePlay.getState().music
        usePlay.setState({ music })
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
    hides: (hot) => player.hides(hot) || (hot.id === LAYER.rename && !renames) || (hot.id === 'live-next' && !live.now()),
    leads: (id) => isCutting(id) || story.sails(id) || !!lineSource(id, live.now()),
    reads: (id) => id === namingOf(id)?.talking || !!live.now() || !!saved.now(),
    reroute(next, from, tapped) {
      if (left && from && isOver(from) && next === sceneOf(from)) {
        const { id, again } = left
        left = undefined
        again()
        void land(id)
        return null
      }
      // 로딩창 뒤의 화면은 저절로 넘어가지 않는다
      if (loading.waiting()) return null
      const to = player.resume(next)
      const scene = live.now()?.scene
      const word = heard ?? (drawingWord && drawingWord.scene === scene ? drawingWord.keyword : undefined)
      const turn = from && turnBefore(from)
      if (turn && from && live.now() && cloudStepOf(to)) {
        if (heard) {
          if (Date.now() < confirmAfter) return null
          cancelSpeech()
          return previousDrawing(usePlay.getState().vars) ?? live.route(to, from, word)
        }
        void listen(from, turn)
        return null
      }
      // 생성 중에는 12초가 지나도 손대지 않은 구름을 한꺼번에 치우지 않는다.
      if (cloudStepOf(to) === 'last' && from && cloudStepOf(from) === 'cloud' && live.now() && story.clouds()?.cleared() !== 1) {
        return live.route(cloudNext(to), from)
      }
      const at = namingOf(to)
      if (at && to === at.named && from === at.talking) {
        void naming.listen(!tapped && !usePlay.getState().vars[SPOKE])
        return null
      }
      cancelSpeech()
      // 이미 지은 이름이 있으면 다시 묻지 않는다
      if (at && to === at.turn && from === at.hello && nameOf(at)) return at.named
      if (turn && heard && tapped) return turn
      return live.route(saved.route(to, from), from, word)
    },
    calm,
  })

  const clickStage = () => {
    home.click()
    player.hurry()
  }
  // 마지막 구름은 실제 종이 영역에서 bindRub이 처리한다. 키보드 활성화만 버튼으로 받는다.
  const unbindInput = bindInput(stage, {
    resting: guide.resting,
    tap(index, point) {
      if (point && usePlay.getState().hots.some((hot) => hot.index === index && hot.name === LAST_CLOUD)) return
      guide.tap(index, point)
    },
  }, { clickStage, look: home.look, wins: (layer, other) => staysFirst(layer, other) || keepsFirst(layer, other) })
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
      narration.hold(on)
      if (on && retryTurn) cancelSpeech()
      guide.hold(on)
      player.hold(on)
    },
    /** 완성한 책 목록을 바꾼다. 엔진과 홈 캔버스는 그대로 두고 책장 모습과 숫자만 고친다 */
    setBooks(next: readonly ShelfEntry[]) {
      books = next
      usePlay.setState(({ vars }) => ({ vars: { ...vars, [EMPTY_SHELF]: !next.length } }))
      home.setBooks(next.length)
      // 로딩에서 표지까지 만들면 시작 버튼이 늦게 나온다. 홈에 들어가면 목록을 다시 읽으므로 그때 만든다
      if (!BEFORE_HOME.includes(usePlay.getState().cur)) pictures.set(next.filter((book) => typeof book !== 'string'))
      player.syncShelf()
    },
    dispose() {
      unbindInput()
      unbindRub()
      window.removeEventListener('resize', refit)
      window.removeEventListener('orientationchange', refit)
      clearTimeout(refitTimer)
      clearTimeout(toastTimer)
      cancelSpeech()
      narration.stop()
      live.dispose()
      landing = undefined
      loading.dispose()
      saved.dispose()
      pictures.dispose()
      guide.dispose()
      player.dispose()
      home.dispose()
    },
  }
}
