// 아이 화면 엔진을 조립한다: 자료 + 길잡이 + 화면 그리기 + 상태. React는 이 파일이 돌려주는 것만 부른다.
import { ApiError } from '../api/request'
import { readEnding } from '../api/booksClient'
import { hearScene, type Scene } from '../api/storyClient'
import { againLines, askWord, cloudNext, cloudOf, cloudStepOf, createAskBack, createBookPictures, createGuestArt, createHeardAsk, createLiveStory, createMicrophone, createNarration, createStoryStageControl, drawAfterTalk, heardAt, heardOf, isLive, lineSource, liveFlow, NO, photoIndex, photoLines, photosAt, photosOf, pickedOf, previousDrawing, readConfirmation, SIGN_ASKS, staysFirst, STORY_STARTS, TALES, talkingAfter, talkScene, TALK_IDS, tellOf, turnBefore, withEnding, withHeard, withLines, withLive, withPhotos } from '../features/story'
import { LAST_CLOUD } from '../features/minigames/clouds'
import { screenData } from './screenData'
import { HOME_BASE, LAYER_BASE } from '../figma/assets'
import { FRIEND_PAPER, HERO_PAPER, LAYER } from '../figma/ids'
import { BY_COLOR, callOf, CAN_NAME, createEaselArt, createFriendArt, createHeroNaming, friendIds, friendsOf, HEARING, homeFriend, isCutting, namingOf, NEW_COLOR, NEW_FRIEND, NEW_NAME, SPOKE, withFriends, withHeroName } from '../features/friends'
import { DRAW_IDS, FRIEND_DRAW, keepsFirst } from '../features/drawing'
import { BOOK_COVER, createSavedBook, EMPTY_SHELF, heroOf, insideOf, isReading, TALE, withLeaf, type ShelfEntry } from '../features/shelf'
import { createGuide, type Guide } from '../screen-player/guide'
import { childId, freshState, usePlay } from './store'
import { calm } from '../screen-player/calm'
import { browserIo, createImageCache } from '../screen-player/images'
import { bindInput, bindRub } from '../screen-player/input'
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
  let hearing: AbortController | undefined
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
    drawing: art.png,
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
      const result = audio.size ? await hearScene(now.scene.id, audio, now.again || askBack.again(), request.signal) : null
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
    hero: () => heroOf(usePlay.getState().vars),
    tell: (def) => {
      const leaf = saved.now()
      if (leaf) return withLeaf(def, leaf)
      const now = live.now()
      const shown = withHeard(withEnding(withLive(def, now, art.art()), now, art.art()), heard?.keyword)
      return def.id === retryTurn ? withLines(shown, againLines(now?.scene.question?.text)) : withPhotos(shown, askBack.photos(heard?.keyword))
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
        naming.entered(id)
        // 새 종이에 그리면 이름을 다시 짓는다. 친구는 그릴 때마다 새 종이다
        if (id === HERO_PAPER.wiped) keepName(undefined, false, HERO_PAPER)
        if (id === FRIEND_DRAW.wiped || (id === FRIEND_DRAW.blank && from !== FRIEND_DRAW.drawn)) keepName(undefined, false, FRIEND_PAPER)
        if (id === namingOf(id)?.named) renames = canName()
        const scene = live.now()?.scene
        if (scene && heard && id === previousDrawing(usePlay.getState().vars)) drawingWord = { scene, keyword: heard.keyword }
        const word = drawingWord?.scene === scene ? drawingWord?.keyword : undefined
        live.entered(id, from, heard?.keyword ?? word)
        if (!DRAW_IDS.includes(id) && !TALK_IDS.includes(id)) drawingWord = undefined
        askBack.at(scene, cloudStepOf(id) === 'cloud')
        if (id === retryTurn && askBack.again()) {
          hearing = new AbortController()
          readConfirmation(againLines(scene?.question?.text).join(' '), null, hearing.signal)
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
        player.settled(id, live.ahead([...(scene && turnBefore(id) ? [heardOf(scene)] : []), ...photos, ...around]))
        if (!player.opening()) narration.read(id, live.now())
      },
      pressed(hot) {
        // 이름을 물을 수 없으면 색으로 짓는다
        if (isAt('hello') && hot.n.startsWith('다 그렸어!') && !canName()) nameMade()
        setVar(CAN_NAME, canName())
        if (hot.n === NO && heard) askBack.refuse(heard.keyword)
        const photo = askBack.photos()[photoIndex(hot.id)]
        if (photo) heard = { keyword: photo.keyword, url: null }
        // 넘어가는 사이에 기다리는 시간이 끝나도 아이가 고른 것이 남는다
        if (photo || hot.n === NO) heardAsk.stop()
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
      const at = namingOf(to)
      if (at && to === at.named && from === at.talking) {
        void naming.listen(!tapped && !usePlay.getState().vars[SPOKE])
        return null
      }
      cancelSpeech()
      // 이미 지은 이름이 있으면 다시 묻지 않는다
      if (at && to === at.turn && from === at.hello && nameOf(at)) return at.named
      return live.route(saved.route(to, from), from, tapped)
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
