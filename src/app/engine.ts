// 아이 화면 엔진을 조립한다: 자료 + 길잡이 + 화면 그리기 + 상태. React는 이 파일이 돌려주는 것만 부른다.
import { ApiError } from '../api/request'
import { lost } from '../api/offline'
import { readEnding } from '../api/booksClient'
import { hearScene, type Scene } from '../api/storyClient'
import { againLines, askWord, cloudNext, cloudOf, cloudStepOf, createAskBack, createBookPictures, createGuestArt, createHeardAsk, createLiveStory, createNarration, createStoryStageControl, drawAfterTalk, heardAt, heardOf, isLive, lineSource, liveFlow, NO, photoIndex, photoLines, photosAt, photosOf, pickedOf, previousDrawing, readConfirmation, SIGN_ASKS, staysFirst, STORY_STARTS, TALES, talkingAfter, talkScene, TALK_IDS, tellOf, turnBefore, withEnding, withHeard, withLines, withLive, withPhotos } from '../features/story'
import { LAST_CLOUD } from '../features/minigames/clouds'
import { screenData } from './screenData'
import { HOME_BASE, LAYER_BASE } from '../figma/assets'
import { BY_COLOR, BY_DRAWN, callOf, createEaselArt, createFriendArt, createNaming, friendIds, friendOf, friendsOf, HEARING, homeFriend, isCutting, NEW_COLOR, NEW_FRIEND, NEW_NAME, SPOKE, withFriends } from '../features/friends'
import { DRAW_IDS, keepsFirst } from '../features/drawing'
import { BOOK_AGAIN, BOOK_COVER, createSavedBook, EMPTY_SHELF, heroOf, insideOf, isReading, TALE, withLeaf, type ShelfEntry } from '../features/shelf'
import { pageOf, PAGES } from '../figma/pages'
import { ARROWS, createFloorArt, isFloor } from '../features/places'
import { createGuide, type Guide } from '../screen-player/guide'
import { keep, childId, freshState, usePlay } from './store'
import { calm } from '../screen-player/calm'
import type { Vars } from '../screen-player/expr'
import { browserIo, createImageCache } from '../screen-player/images'
import { BASE_HEARING, createMicrophone } from '../native/microphone'
import { bindInput, bindRub, bindSwipe } from '../screen-player/input'
import { W } from '../screen-player/motion'
import { createPlayer } from './player'
import { createHomeScreen, HOME, loadedScreen, loadingScreen, startScreen } from '../features/home'

const TOAST_MISSING = '이 화면은 아직 넣지 않았어요'
const TOAST_NO_MIC = '오늘은 그림으로 들려줄래?'
/** 알림이 떠 있는 시간(ms) */
const TOAST_MS = 1800
/** 친구가 고른 사진을 보여 주고 이야기로 가기까지(ms). 친구가 말을 마친 뒤부터 센다 */
const PICKED_MS = 2500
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
  const floor = createFloorArt(LAYER_BASE)
  const images = createImageCache(LAYER_BASE, browserIo((key, load) => (pictures.handles(key) ? pictures : key.startsWith('xeasel~') ? easel : isFloor(key) ? floor : /^friend-|-mine~/.test(key) ? made : art).dress(key, load)))
  const pictures = createBookPictures({
    screen: screens[tellOf(TALES[0].question)],
    scene: () => live.now()?.scene,
    page: (key) => saved.pageIn(key),
    dress: art.dress,
    read: readEnding,
    ready: (id, url) => player.pictured(id, url),
  })
  const friend = () => homeFriend(usePlay.getState().vars)
  /** 장소를 함께 고르는 주인공: 이젤에서 그렸으면 그 주인공, 아니면 정한 친구 */
  const companion = () => {
    const { vars, hero } = usePlay.getState()
    return vars[BY_DRAWN] && hero ? friendOf(hero.id, hero.name) : homeFriend(vars)
  }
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
  let hearing: AbortController | undefined
  /** 화면을 보고 있지 않다 */
  let away = false
  let heard: { keyword: string; url: string | null } | null = null
  const askBack = createAskBack()
  /** 못 알아들어 한 번 더 듣는 내 차례 화면 */
  let retryTurn: string | undefined
  let drawingWord: { scene: Scene; keyword: string } | undefined
  const live = createLiveStory({
    child: childId,
    cur: () => usePlay.getState().cur,
    go: (id) => guide.go(id, GLIDE),
    toast,
    keep,
    drawing: art.png,
    paint: art.paint,
    begin: () => void art.take(null),
  })
  const saved = createSavedBook(toast, keep, () => live.now()?.book ?? [])
  /** 그 화면에서 읽어 줄 글 */
  const lineOf = (id: string) => (pageOf(id) < 0 ? live.now() : saved.line(id))
  const narration = createNarration(() => guide.follow(PAGES[pageOf(usePlay.getState().cur!)] ?? BOOK_COVER, GLIDE))
  const story = createStoryStageControl((stage) => usePlay.setState({ stage }), art.urlOf, () => {
    const { cur } = usePlay.getState()
    if (cur && story.sails(cur) && !lineSource(cur, live.now())) guide.follow(cloudNext(cur), GLIDE)
  })
  const setVars = (some: Vars) => usePlay.setState(({ vars }) => ({ vars: { ...vars, ...some } }))
  const mic = createMicrophone(
    () => (naming.isAt('turn') ? !!childId() : live.now()?.scene.status === 'waiting_input'),
    {
      ...BASE_HEARING,
      ...HEARING,
      deaf: () => !!window.speechSynthesis?.speaking,
      spoke: (heard) => {
        setVars({ [SPOKE]: heard })
        const talking = heard && talkingAfter(usePlay.getState().cur ?? '')
        if (talking) guide.follow(talking, GLIDE)
      },
      // 이야기의 말하기는 버튼으로만 넘어간다
      hushed: () => { if (naming.isAt('talking')) guide.follow(naming.paper()!.named, GLIDE) },
      // 이야기는 말할 때까지 기다린다
      silent: () => { if (naming.isAt('turn')) void naming.listen(true) },
    },
  )
  const naming = createNaming({
    child: childId,
    record: mic.finish,
    cur: () => usePlay.getState().cur,
    vars: () => usePlay.getState().vars,
    setVars,
    hero: () => usePlay.getState().hero,
    nameHero: (name, byColor) => usePlay.setState(({ hero }) => ({ hero: hero && { ...hero, name, byColor } })),
    go: (id) => guide.go(id, GLIDE),
  })
  /** 답이 정해졌다. 그리다가 왔으면 그리던 화면으로, 아니면 구름으로 간다 */
  const answered = (to: string, from: string, tapped: boolean) => previousDrawing(usePlay.getState().vars) ?? live.route(to, from, tapped)
  const heardAsk = createHeardAsk()
  /** 들은 말이나 고른 사진으로 이야기를 이어 간다 */
  const toCloud = (scene: string) => {
    const tale = TALES.find(({ question }) => scene.startsWith(question))
    if (tale) guide.follow(cloudOf(tale.question, 'cloud'), GLIDE)
  }
  /** 팻말이나 사진 앞에서 묻고, 답이 없으면 넘어간다 */
  const askAt = (id: string) => {
    const [sign, scene, photos] = [heardAt(id), photosAt(id), askBack.photos()]
    const lines = photoLines(id, photos)
    if (sign && heard) heardAsk.start({ text: askWord(heard.keyword), url: heard.url, times: SIGN_ASKS, then: () => toCloud(sign) })
    else if (scene && lines) {
      const picked = id === pickedOf(scene)
      heardAsk.start({
        text: lines.join(' '),
        ...(picked && { wait: PICKED_MS }),
        then: () => {
          if (!picked) return guide.follow(pickedOf(scene), GLIDE)
          heard = { keyword: photos[0].keyword, url: null }
          toCloud(scene)
        },
      })
    } else heardAsk.stop()
  }
  /** 못 알아들은 뒤에 갈 화면. 사진을 보여 줄 때(due)여도 맞는 사진이 없으면 한 번 더 듣는다 */
  const askAgain = (turn: string, due: boolean) => {
    if (due && askBack.photos().length) return photosOf(talkScene(turn))
    return (retryTurn = turn)
  }
  const listen = async (from: string, turn: string, to: string) => {
    const now = live.now()
    if (!now || hearing) return
    const request = new AbortController()
    hearing = request
    const current = () => hearing === request && usePlay.getState().cur === from && live.now()?.scene === now.scene
    try {
      const audio = await mic.finish()
      if (!current()) return
      const again = now.again || askBack.again()
      // 인터넷이 끊기면 같은 녹음을 다시 보낸다. 서버가 못 알아듣는 때는 기다리지 않고 그리기로 보낸다
      const result = audio.size ? await keep(() => hearScene(now.scene.id, audio, again, request.signal), request.signal, { when: lost }) : null
      if (!current()) return
      // 아니라고 한 말이 또 들렸으면 못 알아들은 것과 같다
      if (result && result !== 'retry' && (result.softened || !askBack.refused(result.keyword))) {
        heard = result
        // 순하게 바꾼 말은 아이가 한 말이 아니므로 맞는지 묻지 않는다
        const next = result.softened ? answered(to, from, true) : heardOf(talkScene(from))
        if (next) guide.go(next, GLIDE)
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
    guide.go(askAgain(turn, askBack.miss()), GLIDE)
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
    companion,
    speak: (text, signal) => void readConfirmation(text, null, signal),
    hero: () => heroOf(usePlay.getState().vars),
    tell: (def) => {
      const leaf = saved.now(def.id)
      if (leaf) return withLeaf(def, leaf)
      const now = live.now()
      const shown = withHeard(withEnding(withLive(saved.stills(def), now, art.art()), now, art.art()), heard?.keyword)
      return def.id === retryTurn ? withLines(shown, againLines(now?.scene.question?.text)) : withPhotos(shown, askBack.photos(heard?.keyword))
    },
    art,
    made,
    easel,
    faces: (def) => naming.dress(withFriends(screenData.screens, def, usePlay.getState().vars)),
    draw: (id) => guide.go(id, GLIDE),
    // 이름을 말할 때 마이크를 못 쓰면 알리지 않고 색 이름을 붙인다
    draws: () => (naming.isAt('turn') ? naming.paper()!.named : drawAfterTalk(usePlay.getState().vars)),
    mic,
    noMic: () => (naming.isAt('turn') ? naming.keep() : toast(TOAST_NO_MIC)),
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
        usePlay.setState({ leaving: null })
        naming.entered(id, from)
        const scene = live.now()?.scene
        if (scene && heard && id === previousDrawing(usePlay.getState().vars)) drawingWord = { scene, keyword: heard.keyword }
        const word = drawingWord?.scene === scene ? drawingWord?.keyword : undefined
        live.entered(id, from, heard?.keyword ?? word)
        if (!DRAW_IDS.includes(id) && !TALK_IDS.includes(id)) drawingWord = undefined
        askBack.at(scene, cloudStepOf(id) === 'cloud')
        if (id === retryTurn && askBack.again()) {
          hearing = new AbortController()
          if (!away) readConfirmation(againLines(scene?.question?.text).join(' '), null, hearing.signal)
        } else retryTurn = undefined
        if (!heardAt(id)) heard = null
        askAt(id)
        narration.stop()
        saved.entered(id)
        return player.show(id, from, duration)
      },
      settled(id, around) {
        const scene = live.now() && (turnBefore(id) ? talkScene(id) : heardAt(id))
        const photos = scene && askBack.photos(heard?.keyword).length ? [photosOf(scene)] : []
        player.settled(id, live.ahead([...(scene && turnBefore(id) ? [heardOf(scene)] : []), ...photos, ...saved.ahead(around)]))
        if (!player.opening()) narration.read(id, lineOf(id))
      },
      pressed(hot) {
        naming.pressed(hot)
        if (hot.n === NO && heard) askBack.refuse(heard.keyword)
        const photo = askBack.photos()[photoIndex(hot.id)]
        if (photo) heard = { keyword: photo.keyword, url: null }
        // 넘어가는 사이에 기다리는 시간이 끝나도 아이가 고른 것이 남는다
        if (photo || hot.n === NO) heardAsk.stop()
        if (hot.n === '다음 이야기' || hot.id === BOOK_AGAIN) narration.stop()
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
    holds: (id) => isReading(id) || !!saved.line(id) || isLive(id) || (!!screens[id] && story.keeps(screens[id])),
    shuts: player.shuts,
    hides: (hot) => player.hides(hot) || naming.hides(hot) || (hot.id === 'live-next' && !live.now()) || (hot.id === BOOK_AGAIN && !saved.now(usePlay.getState().cur!)),
    leads: (id) => isCutting(id) || story.sails(id) || !!lineSource(id, lineOf(id)) || (PAGES.includes(id) && !saved.line(id)),
    reads: (id) => naming.reads(id) || !!live.now() || !!saved.now(id),
    reroute(next, from, tapped) {
      const { leaving } = usePlay.getState()
      // 홈을 기다리는 동안 하던 화면이 저절로 넘어가 홈을 가로채지 않게 한다
      if (leaving && next !== HOME) return null
      // 한 말을 보내는 중이다. 어른이 인터넷 설정을 열거나 태블릿을 세워도 그 말을 버리지 않는다
      if (hearing && from && next === turnBefore(from)) return null
      const to = player.resume(next)
      const turn = from && turnBefore(from)
      if (turn && from && live.now() && cloudStepOf(to) === 'cloud') {
        void listen(from, turn, to)
        return null
      }
      if (from && (heardAt(from) || photosAt(from)) && cloudStepOf(to) === 'cloud') return answered(to, from, tapped)
      if (from && heardAt(from) && heard && askBack.stuck(heard.keyword)) return askAgain(to, true)
      // 생성 중에는 12초가 지나도 손대지 않은 구름을 한꺼번에 치우지 않는다.
      if (cloudStepOf(to) === 'last' && from && cloudStepOf(from) === 'cloud' && live.now() && story.clouds()?.cleared() !== 1) {
        return live.route(cloudNext(to), from, tapped)
      }
      if (naming.hears(to, from, tapped)) return null
      cancelSpeech()
      // 이미 지은 이름이 있으면 다시 묻지 않는다
      const named = naming.skips(to, from)
      if (named) return named
      return live.route(saved.route(to, from, tapped), from, tapped)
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
  const unbindSwipe = bindSwipe(stage, (way) => {
    const arrow = usePlay.getState().hots.find((hot) => hot.name === ARROWS[way])
    if (arrow) guide.tap(arrow.index)
  })
  let refitTimer: ReturnType<typeof setTimeout> | undefined
  const refit = () => {
    clearTimeout(refitTimer)
    refitTimer = setTimeout(home.refit, REFIT_DELAY)
  }
  window.addEventListener('resize', refit)
  window.addEventListener('orientationchange', refit)

  return {
    open: (id: string) => guide.go(id),
    /** 구름에서 홈으로 간다. 기다리던 것이 그사이 도착해도 홈이 이기게, 하던 것을 먼저 그만둔다 */
    goHome() {
      usePlay.setState(({ cloud, leaving }) => ({ leaving: cloud ?? leaving }))
      saved.dispose()
      guide.follow(HOME, GLIDE)
    },
    /** 나가면 처음부터 다시 봐야 할 이야기가 있는지 */
    telling: () => !!live.now(),
    /** 화면을 보고 있지 않은 동안(true) 이야기를 멈추고, 돌아오면 이어 간다 */
    hold(on: boolean) {
      away = on
      narration.hold(on)
      if (on && retryTurn) cancelSpeech()
      heardAsk.hold(on)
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
      unbindSwipe()
      window.removeEventListener('resize', refit)
      window.removeEventListener('orientationchange', refit)
      clearTimeout(refitTimer)
      clearTimeout(toastTimer)
      cancelSpeech()
      heardAsk.stop()
      narration.stop()
      live.dispose()
      saved.dispose()
      pictures.dispose()
      guide.dispose()
      player.dispose()
      home.dispose()
    },
  }
}
