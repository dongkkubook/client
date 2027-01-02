import { afterEach, expect, test, vi } from 'vitest'
import { endSession, sessionRevision, startSession } from '../api/access'
import { readEnding, type ShelfBook } from '../api/booksClient'
import { HOME, loadedScreen, loadingScreen, startScreen } from '../features/home'
import { screenData } from './screenData'
import { EASEL_PICKS, FOREST, FRIEND_HERO, FRIEND_PAPER, HERO_PAPER, PLACE_ASK, PLACE_SCREENS, TALE_SCREEN } from '../figma/ids'
import type { MadeFriend } from '../features/friends/art'
import { useSession } from '../stores/session'
import { cloudNext, cloudOf } from '../features/story/cloudScreens'
import { ANSWER_MS, heardOf } from '../features/story/heardSign'
import { askOf, tellOf } from '../features/story/live'
import { photosOf, pickedOf } from '../features/story/photoPick'
import { talkingOf, turnOf } from '../features/story/talk'
import type { ShelfEntry } from '../features/shelf/books'
import { DRAW, FRIEND_DRAW } from '../features/drawing/screens'
import { drawnId, firstFriends, FRIEND_PICK, friendScreen, friendVars, NAME_AT, NEW_COLOR, NEW_FRIEND, NEW_NAME } from '../features/friends/picks'
import { SWAP } from '../features/friends/swap'
import { FIRST, SHELF } from '../features/shelf/bookScreens'
import { PAGES, readingOf } from '../figma/pages'
import { createEngine } from './engine'
import { childId, usePlay } from './store'
import { bindInput } from '../screen-player/input'

vi.mock('../screen-player/input', async (original) => ({ ...(await original<typeof import('../screen-player/input')>()), bindInput: vi.fn(() => () => {}) }))
vi.mock('../api/booksClient', async (original) => ({ ...(await original<typeof import('../api/booksClient')>()), readEnding: vi.fn(async () => null) }))
// 그림은 모두 받은 것으로 친다
vi.mock('../screen-player/images', async (original) => ({
  ...(await original<typeof import('../screen-player/images')>()),
  createImageCache: () => ({ take: () => document.createElement('img'), ready: () => true, ensure: async () => {}, keep() {}, clear() {} }),
}))

/** jsdom은 그림을 오리지 못해, 오려 둔 주인공이 있는 것으로 친다 */
let cut: MadeFriend | undefined
/** 더 그려서 다시 오린 것으로 친다 */
let recut: (color: string, hero?: boolean) => void
vi.mock('../features/friends/art', async (original) => {
  const real = await original<typeof import('../features/friends/art')>()
  return { ...real, createFriendArt(options: Parameters<typeof real.createFriendArt>[0]) {
    recut = (color, hero = true) => options.keep('mine~2', [], hero, color)
    return { ...real.createFriendArt(options), art: () => cut }
  } }
})

let end = () => {}
afterEach(() => {
  end()
  end = () => {}
  cut = undefined
  document.body.replaceChildren()
  vi.useRealTimers()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
  endSession(sessionRevision())
  Reflect.deleteProperty(Element.prototype, 'animate')
})

test('그리기의 확인에서 두 버튼을 함께 누르면 그림을 지키는 쪽을 듣는다', () => {
  const stage = document.createElement('div')
  const engine = createEngine({ stage, views: stage.appendChild(document.createElement('div')), onOpenParentGate() {} })
  const { wins } = vi.mocked(bindInput).mock.lastCall![2]
  for (const id of [DRAW.confirm, DRAW.leave]) {
    const [stay, lose] = screenData.flow.screens[id].hots.map((hot) => hot.layer)
    expect([wins(stay, lose), wins(lose, stay)]).toEqual([true, false])
  }
  engine.dispose()
})

const RIVER = cloudOf('685:20009', 'play')
const wait = (ms: number) => vi.advanceTimersByTimeAsync(ms)
/** 강을 건너는 장면을 연다. 무대는 열렸는지(onReady) 못 열었는지(onError)만 알린다 */
async function sail(news: 'onReady' | 'onError') {
  vi.useFakeTimers()
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)
  Element.prototype.animate = vi.fn(() => ({ finish() {}, cancel() {}, finished: Promise.resolve() })) as unknown as Element['animate']
  const stage = document.createElement('div')
  const engine = createEngine({ stage, views: stage.appendChild(document.createElement('div')), onOpenParentGate() {} })
  end = engine.dispose
  engine.open(RIVER)
  await wait(0)
  const props = usePlay.getState().stage!
  props[news]!()
  await wait(0)
  expect(usePlay.getState().cur).toBe(RIVER)
  return props.scene
}

test('강을 다 건너면 책으로 간다. 건너는 동안에는 시간이 지나도 넘어가지 않는다', async () => {
  const scene = await sail('onReady')
  await wait(20000)
  expect(usePlay.getState().cur).toBe(RIVER)
  for (let t = 0; t < 25; t += 0.1) scene.motion!.poseAt(t)
  await wait(0)
  expect(usePlay.getState().cur).toBe(cloudNext(RIVER))
})

test('무대를 열지 못하면 강에 갇히지 않고 8초 뒤 책으로 간다', async () => {
  await sail('onError')
  await wait(7000)
  expect(usePlay.getState().cur).toBe(RIVER)
  await wait(2000)
  expect(usePlay.getState().cur).toBe(cloudNext(RIVER))
})

/** 책장을 연다 */
async function openShelf(entries: readonly ShelfEntry[]) {
  vi.useFakeTimers()
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)
  Element.prototype.animate = vi.fn(() => ({ finish() {}, cancel() {}, finished: Promise.resolve() })) as unknown as Element['animate']
  const stage = document.body.appendChild(document.createElement('div'))
  const views = stage.appendChild(document.createElement('div'))
  const engine = createEngine({ stage, views, onOpenParentGate() {} })
  end = engine.dispose
  const guide = vi.mocked(bindInput).mock.lastCall![1]
  const cur = () => usePlay.getState().cur
  const tap = async (name: string) => {
    const spot = usePlay.getState().hots.filter((hot) => hot.name === name)
    expect(spot).toHaveLength(1)
    guide.tap(spot[0].index)
    await wait(800)
  }
  engine.setBooks(entries)
  engine.open(SHELF)
  await wait(800)
  return { cur, tap, views, books: () => views.querySelectorAll<HTMLButtonElement>('.kid-book') }
}

test('책장의 표지는 로딩과 시작 화면에서는 만들지 않고, 홈에 들어간 뒤에 만든다', () => {
  const stage = document.createElement('div')
  const engine = createEngine({ stage, views: stage.appendChild(document.createElement('div')), onOpenParentGate() {} })
  end = engine.dispose
  const at = (cur: string | null, id: string) => {
    vi.mocked(readEnding).mockClear()
    usePlay.setState({ cur })
    engine.setBooks([{ id, cutout: 'https://art.example/me.png' } as ShelfBook])
    return vi.mocked(readEnding).mock.calls.length
  }
  expect([null, loadingScreen, loadedScreen, startScreen].map((cur) => at(cur, 'a'))).toEqual([0, 0, 0, 0])
  expect(at(HOME, 'a')).toBe(1)
})

test('홈에 들어가자마자 책장을 열어 목록이 늦게 와도 표지를 만든다', () => {
  const stage = document.createElement('div')
  const engine = createEngine({ stage, views: stage.appendChild(document.createElement('div')), onOpenParentGate() {} })
  end = engine.dispose
  vi.mocked(readEnding).mockClear()
  usePlay.setState({ cur: SHELF })
  engine.setBooks([{ id: 'a', cutout: 'https://art.example/me.png' } as ShelfBook])
  expect(readEnding).toHaveBeenCalledOnce()
})

test('내 책장에서 꺼낸 책은 펼쳐져 읽히고, 끝까지 넘기면 꽂지 않고 책장으로 돌아온다', async () => {
  const { cur, tap, books } = await openShelf(['whale', 'flower'])
  books()[1].click()
  expect(usePlay.getState().toast).toBe('이 책은 아직 펼칠 수 없어요')
  books()[0].click()
  // 꺼내는 동안에는 뒤로도 눌리지 않는다
  await tap('뒤로')
  expect(cur()).toBe(SHELF)
  await wait(4000)
  expect(cur()).toBe(FIRST)
  await wait(8000)
  await tap('다음 장 (귀퉁이)')
  await wait(8000)
  await tap('다음 장 (귀퉁이)')
  expect(cur()).toBe(SHELF)
  expect(books()).toHaveLength(2)
  await tap('뒤로')
  expect(cur()).not.toBe(SHELF)
})

test('서버의 책은 장면 수만큼 글과 그림을 바꿔 가며 넘기고, 앞 장으로도 돌아간다. 끊기면 책장에서 기다렸다가 저절로 펼친다', async () => {
  const id = '00000000-0000-4000-8000-000000000001'
  const send = vi.fn<typeof fetch>().mockRejectedValueOnce(new TypeError('offline')).mockResolvedValueOnce(Response.json({
    id, title: '거북이의 강', my_drawings: [], credits: null,
    pages: [['하나.|하나 더.', 'forest'], ['둘.', 'river'], ['', 'river'], ['셋.', 'forest']].map(([lines, prefab_key]) => ({ lines: lines.split('|'), background: { url: null, prefab_key } })),
  }))
  vi.stubGlobal('fetch', send)
  vi.stubEnv('VITE_API_BASE_URL', 'http://localhost:8000')
  startSession('synthetic', '팀 테스트')
  const { cur, tap, views, books } = await openShelf([{ id, title: '거북이의 강', date: '', cover: null, voiceId: null, classic: 'tortoise_hare' }])
  books()[0].click()
  await wait(0)
  expect([cur(), usePlay.getState().cloud]).toEqual([SHELF, 'lost'])
  await wait(3000)
  expect([cur(), usePlay.getState().cloud]).toEqual([SHELF, 'awake'])
  await wait(2500)
  expect([usePlay.getState().cloud, send.mock.calls.length]).toEqual([null, 2])
  await wait(5000)
  expect(String(send.mock.lastCall![0])).toBe(`http://localhost:8000/v1/stories/${id}/book`)
  const text = () => [...views.querySelectorAll('.say-book p')].at(-1)!.textContent
  const [first, second] = PAGES
  // 글은 한 줄씩 읽고, 다 읽어야 귀퉁이가 나온다
  expect([cur(), text()]).toEqual([FIRST, '하나.'])
  await wait(7000)
  expect([cur(), text()]).toEqual([FIRST, '하나 더.'])
  await wait(8000)
  expect([cur(), text()]).toEqual([first, '하나 더.'])
  await tap('다음 장 (귀퉁이)')
  expect([cur(), text()]).toEqual([readingOf(second), '둘.'])
  await wait(8000)
  await tap('다음 장 (귀퉁이)')
  expect([cur(), text()]).toEqual([readingOf(second), '셋.'])
  await wait(8000)
  await tap('앞 장 (귀퉁이)')
  expect([cur(), text()]).toEqual([second, '둘.'])
  await tap('앞 장 (귀퉁이)')
  // 돌아온 장은 첫 줄부터 다시 읽는다. 말풍선을 누르면 읽는 중에도, 다 읽은 뒤에도 첫 줄부터 다시 들려준다
  expect([cur(), text()]).toEqual([first, '하나.'])
  for (const read of [7000, 16000]) {
    await wait(read)
    expect([cur(), text()]).toEqual([first, '하나 더.'])
    await tap('다시 듣기')
    expect([cur(), text()]).toEqual([first, '하나.'])
  }
  await wait(7000)
  expect([cur(), text()]).toEqual([first, '하나 더.'])
  await tap('다음 장 (귀퉁이)')
  await wait(8000)
  await tap('다음 장 (귀퉁이)')
  await wait(8000)
  await tap('다음 장 (귀퉁이)')
  expect(cur()).toBe(SHELF)
})

/** 이젤에서 그린 주인공이 "안녕!" 하는 화면을 연다. 서버는 이름을 0.5초 뒤에 알려 준다 */
async function greet() {
  vi.useFakeTimers()
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)
  Element.prototype.animate = vi.fn(() => ({ finish() {}, cancel() {}, finished: Promise.resolve() })) as unknown as Element['animate']
  Element.prototype.getAnimations = () => []
  let sound = 0
  /** 마이크를 켠 횟수와 끈 횟수 */
  const [asked, stopped] = [vi.fn(), vi.fn()]
  const track = { stop: stopped, addEventListener() {}, removeEventListener() {} }
  Object.defineProperty(navigator, 'mediaDevices', { value: { getUserMedia: async () => { asked(); return { getTracks: () => [track] } } }, configurable: true })
  vi.stubGlobal('DOMMatrixReadOnly', class { m42 = 0 })
  vi.stubGlobal('AudioContext', class {
    state = 'running'
    close = async () => {}
    createMediaStreamSource = () => ({ connect() {} })
    createAnalyser = () => ({ fftSize: 8, getFloatTimeDomainData: (buf: Float32Array) => buf.fill(sound) })
  })
  vi.stubGlobal('MediaRecorder', class {
    static isTypeSupported = () => true
    state = 'inactive'
    mimeType = 'audio/webm'
    ondataavailable?: (e: { data: Blob }) => void
    onstop?: () => void
    start() { this.state = 'recording' }
    stop() {
      this.state = 'inactive'
      queueMicrotask(() => { this.ondataavailable?.({ data: new Blob(['소리']) }); this.onstop?.() })
    }
  })
  const send = vi.fn<typeof fetch>(async () => {
    await new Promise((done) => setTimeout(done, 500))
    return Response.json({ result: 'accepted', transcript: null, keyword: '초코', confirm: null })
  })
  vi.stubGlobal('fetch', send)
  vi.stubEnv('VITE_API_BASE_URL', 'http://localhost:8000')
  startSession('synthetic', '팀 테스트')
  useSession.setState({ profile: { id: '00000000-0000-4000-8000-000000000001' } })
  const stage = document.body.appendChild(document.createElement('div'))
  const engine = createEngine({ stage, views: stage.appendChild(document.createElement('div')), onOpenParentGate() {} })
  end = engine.dispose
  cut = { n: 1, box: [400, 220, 400, 400], light: 'friend-light-green' } as unknown as MadeFriend
  usePlay.setState({ hero: { id: 'mine~1', commands: [], color: '초록' } })
  engine.open(HERO_PAPER.hello)
  await wait(1500)
  const guide = vi.mocked(bindInput).mock.lastCall![1]
  const press = (name: string) => guide.tap(usePlay.getState().hots.find((hot) => hot.name.startsWith(name))!.index)
  return {
    engine,
    send,
    press,
    tap: async (name: string) => { press(name); await wait(1500) },
    say: async (loud: number, ms: number) => { sound = loud; await wait(ms) },
    now: () => [usePlay.getState().cur, usePlay.getState().hero?.name],
    /** 마이크를 켠 횟수와, 지금 켜져 있는지 */
    mic: () => [asked.mock.calls.length, asked.mock.calls.length > stopped.mock.calls.length],
  }
}

test('이름을 말하고 2초 조용하면 저절로 넘어가고, 그 순간에 "다 했어요!"를 눌러도 서버에는 한 번만 보낸다', async () => {
  // 저절로 넘어가기 조금 전부터 조금 뒤까지
  for (const late of [1700, 1850, 1950, 2050, 2200]) {
    const { send, press, tap, say, now } = await greet()
    await tap('다 그렸어!')
    await tap('큰 마이크')
    await say(0.05, 500)
    await say(0, 1500)
    await say(0.05, 100)
    await say(0, late)
    expect(now(), String(late)).toEqual([HERO_PAPER.talking, undefined])
    press('다 했어요!')
    await wait(3000)
    expect([...now(), send.mock.calls.length], String(late)).toEqual([HERO_PAPER.named, '초코', 1])
    end()
    vi.useRealTimers()
  }
})

test('누르지 않아도 2초 조용하면 이름이 붙는다', async () => {
  const { send, tap, say, now } = await greet()
  await tap('다 그렸어!')
  await tap('큰 마이크')
  await say(0.05, 500)
  await say(0, 3000)
  expect([...now(), send.mock.calls.length]).toEqual([HERO_PAPER.named, '초코', 1])
})

/** 이름이 붙은 화면의 누를 곳과 보이는 층의 수. "바꿀래!"가 있으면 하나씩 많다 */
const shown = () => [usePlay.getState().hots.map(({ name }) => name), document.querySelectorAll('.kid-view:last-child > .kid-item').length]
const [FIXED, RENAMES] = [[['뒤로', '좋아!', '음악'], 15], [['뒤로', '바꿀래!', '좋아!', '음악'], 16]]

test.each([['아이를 고르기 전', false, true], ['인터넷이 끊긴 때', true, false]])('%s에는 묻지 않고 색으로 이름을 짓고 "바꿀래!"를 숨긴다. 물을 수 있게 되면 다시 들어올 때 나온다', async (_, picked, line) => {
  const { send, tap, now } = await greet()
  const { profile } = useSession.getState()
  if (!picked) useSession.setState({ profile: null })
  const online = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(line)
  // 다른 버튼은 이름을 짓지 않는다
  await tap('음악')
  expect(now()).toEqual([HERO_PAPER.hello, undefined])
  await tap('다 그렸어!')
  expect([now(), shown()]).toEqual([[HERO_PAPER.named, '초록'], FIXED])
  // 보는 동안에는 나타나지 않고, 뒤로는 왔던 곳으로 간다
  useSession.setState({ profile })
  online.mockReturnValue(true)
  await tap('음악')
  expect(shown()).toEqual(FIXED)
  await tap('뒤로')
  expect(now()).toEqual([HERO_PAPER.hello, '초록'])
  await tap('다 그렸어!')
  expect([now(), shown()]).toEqual([[HERO_PAPER.named, '초록'], RENAMES])
  await tap('바꿀래!')
  expect([now()[0], send.mock.calls.length]).toEqual([HERO_PAPER.turn, 0])
})

test('이름을 보는 동안 인터넷이 끊기면 "바꿀래!"는 남아서 알림을 띄운다. 다시 들어오면 지은 이름만 나온다', async () => {
  const { send, tap, say, now } = await greet()
  await tap('다 그렸어!')
  await tap('큰 마이크')
  await say(0.05, 500)
  await say(0, 5000)
  vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
  usePlay.setState({ toast: '' })
  await tap('바꿀래!')
  expect([...now(), usePlay.getState().toast, shown()]).toEqual([HERO_PAPER.named, '초코', '인터넷 구름이 잠시 쉬고 있어요', RENAMES])
  await tap('뒤로')
  expect(now()).toEqual([HERO_PAPER.hello, '초코'])
  await tap('다 그렸어!')
  expect([...now(), shown(), send.mock.calls.length]).toEqual([HERO_PAPER.named, '초코', FIXED, 1])
})

test('색으로 지은 이름은 더 그려서 가장 많은 색이 바뀌면 함께 바뀐다. 다시 묻지는 않고, 새 종이를 쓰면 사라진다', async () => {
  const { engine, tap, now } = await greet()
  const online = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
  await tap('다 그렸어!')
  expect(now()).toEqual([HERO_PAPER.named, '초록'])
  await tap('뒤로')
  online.mockReturnValue(true)
  recut('빨강')
  await tap('다 그렸어!')
  expect(now()).toEqual([HERO_PAPER.named, '빨강'])
  engine.open(HERO_PAPER.wiped)
  await wait(1500)
  recut('노랑')
  expect(now()[1]).toBeUndefined()
})

test('말로 지은 이름은 색 이름과 글자가 같아도 더 그린 뒤에 그대로다. 색 이름을 말로 바꾼 뒤에도 그렇다', async () => {
  const { send, tap, say, now } = await greet()
  send.mockImplementation(async () => Response.json({ result: 'accepted', transcript: null, keyword: '초록', confirm: null }))
  const online = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
  await tap('다 그렸어!')
  await tap('뒤로')
  online.mockReturnValue(true)
  await tap('다 그렸어!')
  await tap('바꿀래!')
  await tap('큰 마이크')
  await say(0.05, 500)
  await say(0, 3000)
  expect([...now(), send.mock.calls.length]).toEqual([HERO_PAPER.named, '초록', 1])
  recut('빨강')
  expect(now()[1]).toBe('초록')
})

test('옛날 동화에서 그린 주인공에게도 이름을 묻고, 그 이름은 "내가 만들어요!"에서도 그대로다. "좋아!"와 돌아가는 곳만 다르다', async () => {
  const { engine, send, tap, say, now } = await greet()
  /** 그 이젤에서 도화지를 열어 다 오린 것으로 친다 */
  const from = async (easel: string) => {
    engine.open(easel)
    await wait(1500)
    await tap('가자!')
    engine.open(HERO_PAPER.hello)
    await wait(1500)
  }
  const toast = () => usePlay.getState().toast
  const [before, , easel] = EASEL_PICKS[1]
  const NO_STORY = '그린 주인공의 이야기는 아직 구현하지 않았어요'
  await from(easel)
  await tap('다 그렸어!')
  await tap('큰 마이크')
  await say(0.05, 500)
  await say(0, 3000)
  usePlay.setState({ toast: '' })
  await tap('좋아!')
  expect([...now(), toast()]).toEqual([HERO_PAPER.named, '초코', NO_STORY])
  engine.open(HERO_PAPER.hello)
  await wait(1500)
  await tap('뒤로')
  expect(now()).toEqual([before, '초코'])
  await from(FRIEND_HERO.easel)
  await tap('다 그렸어!')
  await tap('좋아!')
  await wait(1500)
  expect([...now(), send.mock.calls.length]).toEqual([PLACE_SCREENS[0], '초코', 1])
  // 장소는 내 친구가 아니라 그린 주인공과 함께 고른다
  engine.open(PLACE_ASK)
  await wait(1500)
  expect(document.querySelector('.kid-view:last-child')!.textContent).toContain('초코')
})

test.each([
  ['두 번 말하지 않은 뒤', 'quiet', true],
  ['마이크를 쓸 수 없던 뒤', 'none', true],
  ['마이크를 거절하고 인터넷이 끊긴 뒤', 'refused', false],
])('색으로 지은 이름도 %s 다시 들어오면 묻지 않고 보여 준다. 새 종이를 쓰면 사라진다', async (_, why, online) => {
  const { engine, send, tap, say, now } = await greet()
  if (why !== 'quiet') Object.defineProperty(navigator, 'mediaDevices', { value: why === 'none' ? undefined : { getUserMedia: async () => { throw new DOMException('', 'NotAllowedError') } }, configurable: true })
  await tap('다 그렸어!')
  // 마이크를 못 쓰면 누르지 않아도 바로 색 이름을 붙인다
  if (why === 'quiet') for (let i = 0; i < 2; i++) await say(0, 6500)
  expect(now()).toEqual([HERO_PAPER.named, '초록'])
  vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(online)
  engine.open(HERO_PAPER.hello)
  await wait(1500)
  await tap('다 그렸어!')
  expect([...now(), send.mock.calls.length]).toEqual([HERO_PAPER.named, '초록', 0])
  engine.open(HERO_PAPER.wiped)
  await wait(1500)
  expect(now()).toEqual([HERO_PAPER.blank, undefined])
})

const { turn: TURN, talking: TALKING, named: NAMED } = HERO_PAPER
const VOICE = 0.05

test('큰 마이크를 누르지 않아도 말을 시작하면 듣고, 2초 조용하면 이름이 붙는다. 화면이 나온 직후의 소리로는 시작하지 않는다', async () => {
  const { send, press, say, now, mic } = await greet()
  press('다 그렸어!')
  await say(VOICE, 550)
  expect([...now(), ...mic()]).toEqual([TURN, undefined, 1, true])
  await say(0, 3000)
  expect(now()[0]).toBe(TURN)
  await say(VOICE, 350)
  expect(now()[0]).toBe(TALKING)
  await say(0, 3000)
  expect([...now(), send.mock.calls.length, ...mic()]).toEqual([NAMED, '초코', 1, 1, false])
})

test('말할 때 6초 동안 말이 없으면 한 번 다시 묻고, 또 없으면 보내지 않고 색 이름을 붙인다. 다시 물은 뒤에 말해도 된다', async () => {
  const { send, tap, say, now, mic } = await greet()
  const asks = () => document.body.textContent!.includes('또 듣고 싶어요!')
  await tap('다 그렸어!')
  await say(0, 4000)
  expect([now()[0], asks()]).toEqual([TURN, false])
  await say(0, 2000)
  // 다시 묻는 동안에도 마이크를 껐다 켜지 않고 이어서 듣는다
  expect([now()[0], asks(), ...mic()]).toEqual([TURN, true, 1, true])
  await say(0, 6000)
  expect([...now(), send.mock.calls.length, ...mic()]).toEqual([NAMED, '초록', 0, 1, false])
  await tap('바꿀래!')
  expect([now()[0], asks()]).toEqual([TURN, false])
  await say(0, 6000)
  expect(asks()).toBe(true)
  await say(VOICE, 500)
  await say(0, 3000)
  expect([...now(), send.mock.calls.length]).toEqual([NAMED, '초코', 1])
})

test('큰 마이크를 누르고 6초 동안 말이 없으면 서버에 보내지 않고 다시 묻는다', async () => {
  const { send, tap, say, now } = await greet()
  await tap('다 그렸어!')
  await tap('큰 마이크')
  expect(now()[0]).toBe(TALKING)
  await say(0, 6000)
  expect([now()[0], document.body.textContent!.includes('또 듣고 싶어요!'), send.mock.calls.length]).toEqual([TURN, true, 0])
})

/** 내 친구에서 그린 친구를 오려 내 "안녕!"까지 왔다. 친구는 처음부터 count명이다 */
async function meet(count: number) {
  const all = await greet()
  const id = drawnId(1)
  usePlay.setState(({ vars }) => ({ hero: undefined, drawings: new Map([[id, []]]), vars: { ...vars, ...friendVars(firstFriends(count)), [NEW_FRIEND]: id, [NEW_COLOR]: '초록이' } }))
  all.engine.open(FRIEND_PAPER.hello)
  await wait(1500)
  const vars = () => usePlay.getState().vars
  return { ...all, id, now: () => [usePlay.getState().cur, vars()[NEW_NAME]], names: () => NAME_AT.map((at) => vars()[at]) }
}

test('내 친구에서 그린 친구도 말한 이름이 붙고, "좋아!"를 누르면 그 이름으로 액자에 걸려 정한 친구가 된다', async () => {
  const { id, send, tap, say, now, names } = await meet(2)
  await tap('다 그렸어!')
  expect(now()).toEqual([FRIEND_PAPER.turn, ''])
  await say(VOICE, 500)
  expect(now()[0]).toBe(FRIEND_PAPER.talking)
  await say(0, 3000)
  expect([...now(), send.mock.calls.length, shown()[0]]).toEqual([FRIEND_PAPER.named, '초코', 1, RENAMES[0]])
  expect(document.querySelector('.kid-view:last-child .kid-name')!.textContent).toBe('안녕! 나는초코야!')
  // 이미 지은 이름은 다시 묻지 않는다
  await tap('뒤로')
  expect(usePlay.getState().cur).toBe(FRIEND_PAPER.hello)
  await tap('다 그렸어!')
  expect(now()).toEqual([FRIEND_PAPER.named, '초코'])
  await tap('좋아!')
  expect([now()[0], names(), usePlay.getState().vars[FRIEND_PICK]]).toEqual([friendScreen(3, 2), ['', '', '초코'], id])
  expect(useSession.getState().friendLists.get(childId())).toMatchObject({ names: ['', '', '초코'] })
})

test('친구가 셋이면 이름을 지은 뒤에 바꿀 친구를 고르고, 그 이름으로 부른다', async () => {
  const { tap, say, names } = await meet(3)
  await tap('다 그렸어!')
  await say(VOICE, 500)
  await say(0, 3000)
  await tap('좋아!')
  expect(usePlay.getState().cur).toBe(SWAP)
  expect(document.querySelector('.kid-view:last-child')!.textContent).toContain('초코가 왔어요!')
  await tap('친구 / 퐁이')
  await tap('좋아!')
  expect(names()).toEqual(['', '초코', ''])
})

test('친구의 이름도 말이 없으면 한 번 다시 묻고 색으로 짓는다. 물을 수 없으면 바로 색 이름이고 "바꿀래!"가 없다', async () => {
  const quiet = await meet(2)
  await quiet.tap('다 그렸어!')
  await quiet.say(0, 6000)
  expect([quiet.now()[0], document.body.textContent!.includes('또 듣고 싶어요!')]).toEqual([FRIEND_PAPER.turn, true])
  await quiet.say(0, 6500)
  expect([...quiet.now(), quiet.send.mock.calls.length]).toEqual([FRIEND_PAPER.named, '초록이', 0])
  end()
  vi.useRealTimers()
  const cut = await meet(2)
  vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
  await cut.tap('다 그렸어!')
  expect([...cut.now(), shown()[0], ...cut.mic()]).toEqual([FRIEND_PAPER.named, '초록이', FIXED[0], 0, false])
  // 색으로 지은 이름은 더 그린 색을 따라 바뀐다
  recut('파랑', false)
  expect(cut.now()[1]).toBe('파랑이')
})

test.each([['이젤의 주인공', greet], ['내 친구', () => meet(2)]] as const)('%s의 "바꿀래!" 뒤에 말로 붙이지 못하면 있던 이름이 그대로이고, 말로 지은 이름이라 더 그려도 안 바뀐다', async (who, start) => {
  const { send, tap, say, now } = await start()
  const mine = who === '내 친구'
  const named = [(mine ? FRIEND_PAPER : HERO_PAPER).named, '초코']
  await tap('다 그렸어!')
  await say(VOICE, 500)
  await say(0, 3000)
  expect(now()).toEqual(named)
  const speak = async () => { await say(VOICE, 500); await say(0, 4500) }
  const retry = async () => Response.json({ result: 'retry', transcript: null, keyword: null, confirm: null })
  // 두 번 말이 없음, 두 번 못 알아들음, 서버가 안 됨
  await tap('바꿀래!')
  await say(0, 6500)
  await say(0, 6500)
  expect(now()).toEqual(named)
  send.mockImplementation(retry)
  await tap('바꿀래!')
  await speak()
  await speak()
  expect([now(), send.mock.calls.length]).toEqual([named, 3])
  send.mockRejectedValue(new TypeError('끊김'))
  await tap('바꿀래!')
  await speak()
  expect(now()).toEqual(named)
  // 마이크를 못 씀
  Object.defineProperty(navigator, 'mediaDevices', { value: undefined, configurable: true })
  await tap('바꿀래!')
  expect(now()).toEqual(named)
  recut('빨강', !mine)
  expect(now()[1]).toBe('초코')
})

test('친구에게 말로 지은 이름은 색 이름과 글자가 같아도 더 그린 뒤에 그대로다', async () => {
  const { send, tap, say, now } = await meet(2)
  send.mockImplementation(async () => Response.json({ result: 'accepted', transcript: null, keyword: '초록이', confirm: null }))
  await tap('다 그렸어!')
  await say(VOICE, 500)
  await say(0, 3000)
  recut('빨강', false)
  expect([...now(), send.mock.calls.length]).toEqual([FRIEND_PAPER.named, '초록이', 1])
})

test('"더 그릴래!"로 고쳐 그려도 이름은 남고, 새 종이를 쓰거나 다른 친구를 그리러 오면 다시 짓는다', async () => {
  const { engine, tap, say, now } = await meet(2)
  const visit = async (id: string) => { engine.open(id); await wait(1500) }
  await tap('다 그렸어!')
  await say(VOICE, 500)
  await say(0, 3000)
  recut('빨강', false)
  // 되돌리기로 빈 도화지가 된 것으로 친다
  usePlay.setState({ cur: FRIEND_DRAW.drawn })
  await visit(FRIEND_DRAW.blank)
  expect(now()[1]).toBe('초코')
  await visit(FRIEND_DRAW.wiped)
  recut('빨강', false)
  expect(now()[1]).toBe('')
  usePlay.setState(({ vars }) => ({ vars: { ...vars, [NEW_NAME]: '초코' } }))
  await visit(friendScreen(2))
  await visit(FRIEND_DRAW.blank)
  expect(now()[1]).toBe('')
})

test('친구의 새 종이는 빈 도화지를 거치지 않고 바로 그려도 이름을 다시 짓는다', async () => {
  const { engine, now } = await meet(2)
  usePlay.setState(({ vars }) => ({ vars: { ...vars, [NEW_NAME]: '초코' } }))
  engine.open(FRIEND_DRAW.wiped)
  expect(now()).toEqual([FRIEND_DRAW.wiped, ''])
})

test('말할 때 뒤로를 누르거나 앱을 나가면 마이크가 바로 꺼지고, 나가 있는 동안에는 켜지지 않다가 돌아오면 다시 켜져 말을 듣는다', async () => {
  const { engine, press, tap, say, now, mic } = await greet()
  await tap('다 그렸어!')
  press('뒤로')
  expect(mic()).toEqual([1, false])
  await say(VOICE, 1500)
  expect([now()[0], ...mic()]).toEqual([HERO_PAPER.hello, 1, false])
  await say(0, 0)
  await tap('다 그렸어!')
  engine.hold(true)
  expect(mic()).toEqual([2, false])
  await say(VOICE, 3000)
  expect([now()[0], ...mic()]).toEqual([TURN, 2, false])
  engine.hold(false)
  await say(VOICE, 1500)
  expect([now()[0], ...mic()]).toEqual([TALKING, 3, true])
  // 말하는 중에 나갔다 와도 다시 듣는다
  engine.hold(true)
  await say(0, 1500)
  expect([now()[0], ...mic()]).toEqual([TURN, 3, false])
  engine.hold(false)
  await tap('큰 마이크')
  expect([now()[0], ...mic()]).toEqual([TALKING, 4, true])
  // 말하는 중에 뒤로를 누르면 계속 말해도 "안녕!"에 머문다
  await tap('뒤로')
  await say(VOICE, 1500)
  expect([now()[0], ...mic()]).toEqual([HERO_PAPER.hello, 4, false])
})

test.each(Object.values(TALE_SCREEN))('이야기($question)에서도 누르지 않고 말을 시작한다. 오래 조용해도 기다리고, "다 했어요!"를 눌러야만 넘어간다', async ({ question }) => {
  const { engine, tap, say, now, mic } = await greet()
  engine.open(turnOf(question))
  await wait(0)
  usePlay.getState().stage?.onError?.()
  await wait(1500)
  await say(0, 100_000)
  expect([now()[0], ...mic()]).toEqual([turnOf(question), 1, true])
  await say(VOICE, 350)
  expect(now()[0]).toBe(talkingOf(question))
  await say(0, 40_000)
  expect([now()[0], ...mic()]).toEqual([talkingOf(question), 1, true])
  await tap('다 했어요!')
  usePlay.getState().stage?.onError?.()
  await wait(1500)
  expect([now()[0], ...mic()]).toEqual([cloudOf(question, 'cloud'), 1, false])
})

type Heard = { keyword: string; transcript?: string | null } | 'retry' | 'silence' | 'cut' | 'down' | 'late' | 'lost'
const HINTS = [{ key: 'umbrella', keyword: '우산' }, { key: 'shield', keyword: '방패' }]
/** 서버 이야기의 질문에서 말하기를 연다. hears는 서버가 차례로 알아들은 말이고, 못 알아들었으면 retry, 말이 없었으면 silence, 인터넷이 끊겼으면 cut, 서버가 안 되면 down, 5초 늦게 답하면 late(우산)나 lost(못 알아들음)다 */
const answering = (...hears: Heard[]) => answeringTo(HINTS, ...hears)
async function answeringTo(hints: typeof HINTS, ...hears: Heard[]) {
  const made = await greet()
  const uuid = (n: number) => `00000000-0000-4000-8000-00000000010${n}`
  const scene = (n: number, part: object) => ({ id: uuid(n), scene_no: n, status: 'ready', question: null, lines: ['이야기'], background: { url: null, prefab_key: 'forest', turns: [], cast: [] }, ...part })
  const asking = scene(2, { status: 'waiting_input', lines: [], question: { text: '무엇으로 막을까?', audio_url: null, recall_cutout_url: null, hints } })
  let no = 1
  /** 서버에 보낸 답과, 다시 물은 뒤의 말인지 */
  const [answers, agains]: [unknown[], unknown[]] = [[], []]
  const said: string[] = []
  vi.stubGlobal('SpeechSynthesisUtterance', class { onend?: () => void; constructor(public text: string) {} })
  vi.stubGlobal('speechSynthesis', { speaking: false, cancel() {}, speak: (line: { text: string; onend?: () => void }) => { said.push(line.text); setTimeout(() => line.onend?.(), 1000) } })
  made.send.mockImplementation(async (url, init) => {
    const path = String(url instanceof Request ? url.url : url)
    const body = init?.body
    if (path.endsWith('/speech')) {
      agains.push((body as FormData).get('again'))
      const one = hears.shift()!
      if (one === 'cut') throw new TypeError('offline')
      if (one === 'late' || one === 'lost') await new Promise((done) => setTimeout(done, 5000))
      if (one === 'down') return Response.json({ code: 'STT_FAILED', message: '' }, { status: 503 })
      if (one === 'silence') return Response.json({ code: 'NO_SPEECH', message: '' }, { status: 422 })
      if (one === 'retry' || one === 'lost') return Response.json({ result: 'retry', transcript: null, keyword: null, confirm: null })
      const { keyword, transcript = keyword }: Exclude<Heard, string> = one === 'late' ? HEARD : one
      return Response.json({ result: 'accepted', transcript, keyword, confirm: { text: `${keyword}!`, audio_url: null } })
    }
    if (path.endsWith('/answer')) {
      answers.push((body as FormData).get('keyword'))
      return Response.json({ result: 'accepted' })
    }
    if (path.endsWith('/next')) no = 2
    if (/scenes/.test(path)) return Response.json(answers.length ? scene(2, { lines: ['막았어요'] }) : no === 1 ? scene(1, {}) : asking)
    return Response.json({ id: uuid(9), status: 'in_progress', outline: ['watch', 'participate', 'watch'], current_scene: { id: uuid(no), scene_no: no, kind: 'watch', status: 'ready' } })
  })
  const ask = askOf(question)
  const until = async (id: string) => {
    for (let i = 0; i < 80 && usePlay.getState().cur !== id; i++) {
      usePlay.getState().stage?.onError?.()
      await wait(500)
    }
    expect(usePlay.getState().cur).toBe(id)
    await wait(1500)
  }
  made.engine.open(HOOD_PICK)
  await wait(1500)
  await made.tap('가자!')
  await until(ask)
  await made.tap('말할래!')
  await until(turnOf(ask))
  await made.tap('큰 마이크')
  await made.tap('다 했어요!')
  /** 말하고 "다 했어요!"를 누른다 */
  const speak = async () => { await made.tap('큰 마이크'); await made.tap('다 했어요!') }
  const text = (kind: string) => [...document.querySelectorAll(`.kid-view:last-child ${kind} > p`)].map((p) => p.textContent)
  return { ...made, ask, answers, agains, said, until, speak, cards: () => text('.hint-photo'), bubble: () => text('.say-bubble')[0], sign: () => document.querySelector('.kid-view:last-child .heard-sign')?.textContent }
}
const HEARD = { keyword: '우산' }
/** 답이 없을 때 기다리는 시간 (story/forest.ts) */
const HELP_MS = 15000
const HOOD_PICK = '714:16246'
const { question } = TALE_SCREEN.hood

test('알아들은 말을 팻말로 묻고, "맞아!"를 누르면 그 말로 이야기를 이어 간다', async () => {
  const { tap, ask, answers, said, sign, until } = await answering(HEARD)
  expect([usePlay.getState().cur, sign(), usePlay.getState().toastOn, said]).toEqual([heardOf(ask), '우산맞아요?', false, ['우산 맞아요?']])
  await tap('맞아!')
  await until(tellOf(question))
  expect(answers).toEqual(['우산'])
})

test('말을 듣다가 인터넷이 끊기면 구름을 띄우고, 다시 이어지면 같은 말을 다시 보내 이어 간다', async () => {
  const { ask, agains, sign } = await answering('cut', 'cut', HEARD)
  expect([usePlay.getState().cloud, sign()]).toEqual(['lost', undefined])
  await wait(5000)
  expect([usePlay.getState().cloud, usePlay.getState().cur]).toEqual(['awake', talkingOf(ask)])
  await wait(4000)
  expect([usePlay.getState().cloud, usePlay.getState().cur, sign(), agains]).toEqual([null, heardOf(ask), '우산맞아요?', ['false', 'false', 'false']])
})

test('구름이 쉬는 동안 어른이 앱을 나가 인터넷을 켜고 와도 한 말을 버리지 않는다', async () => {
  const { engine, ask, agains, sign } = await answering('cut', 'cut', HEARD)
  engine.hold(true)
  await wait(500)
  expect([usePlay.getState().cloud, usePlay.getState().cur]).toEqual(['lost', talkingOf(ask)])
  await wait(5000)
  engine.hold(false)
  await wait(4000)
  expect([usePlay.getState().cloud, usePlay.getState().cur, sign(), agains.length]).toEqual([null, heardOf(ask), '우산맞아요?', 3])
})

test('처음 보내는 동안 앱을 나갔다 와도 한 말을 버리지 않고, 홈으로 가면 그만둔다', async () => {
  const { engine, ask, agains, sign } = await answering('late')
  engine.hold(true)
  await wait(500)
  engine.hold(false)
  expect([usePlay.getState().cloud, usePlay.getState().cur]).toEqual([null, talkingOf(ask)])
  await wait(7000)
  expect([usePlay.getState().cur, sign(), agains.length]).toEqual([heardOf(ask), '우산맞아요?', 1])
  engine.dispose()

  const again = await answering('late')
  again.engine.goHome()
  await wait(9000)
  expect([usePlay.getState().cur, again.agains.length]).toEqual([HOME, 1])
})

test('앱을 나가 있는 동안 못 알아들었으면 다시 묻는 말을 소리 내지 않는다', async () => {
  const { engine, ask, said } = await answering('lost')
  engine.hold(true)
  await wait(7000)
  expect([usePlay.getState().cur, said]).toEqual([turnOf(ask), []])
})

test('구름에서 홈으로 가는 동안에는 하던 화면이 저절로 넘어가지 않는다', async () => {
  const { engine, ask } = await answering('cut', 'cut', 'cut')
  const talking = usePlay.getState().cur
  usePlay.setState({ leaving: 'lost' })
  engine.hold(true)
  await wait(500)
  expect([usePlay.getState().cur, talking]).toEqual([talkingOf(ask), talkingOf(ask)])
  engine.goHome()
  await wait(3000)
  expect([usePlay.getState().cur, usePlay.getState().leaving]).toEqual([HOME, null])
})

test('구름이 쉬는 동안 홈으로 가면 이야기를 그만두고, 다시 이어져도 돌아오지 않는다', async () => {
  const { engine, agains } = await answering('cut', HEARD)
  expect(engine.telling()).toBe(true)
  engine.goHome()
  // 홈의 그림을 기다리는 동안에도 구름이 덮고 있다
  expect([usePlay.getState().cur === HOME, usePlay.getState().leaving]).toEqual([false, 'lost'])
  await wait(9000)
  expect([usePlay.getState().cloud, usePlay.getState().leaving, usePlay.getState().cur, agains.length, engine.telling()]).toEqual([null, null, HOME, 1, false])
})

test('서버가 말을 못 들으면 구름 대신 지금처럼 그리기로 보낸다', async () => {
  const { ask } = await answering('down')
  expect(usePlay.getState().cloud).toBe(null)
  expect([turnOf(ask), talkingOf(ask), heardOf(ask)]).not.toContain(usePlay.getState().cur)
})

test('"아니야!"와 뒤로는 다시 말하기로 가고, "아니야!" 뒤에는 다시 물은 것으로 알린다', async () => {
  const { tap, ask, answers, agains, sign } = await answering(HEARD, { keyword: '방패' })
  await tap('아니야!')
  expect(usePlay.getState().cur).toBe(turnOf(ask))
  await tap('큰 마이크')
  await tap('다 했어요!')
  expect([sign(), agains, answers]).toEqual(['방패맞아요?', ['false', 'true'], []])
  await tap('뒤로')
  expect(usePlay.getState().cur).toBe(turnOf(ask))
  // 떠난 뒤에는 묻지도, 저절로 넘어가지도 않는다
  await wait(ANSWER_MS * 3)
  expect([usePlay.getState().cur, answers]).toEqual([turnOf(ask), []])
})

/** 도화지에 선을 하나 긋고, "다 했어요!"가 나올 때까지 기다린다 */
const draw = async () => {
  const paper = document.querySelector('.kid-view:last-child .kid-draw-input')!
  for (const [type, at] of [['pointerdown', 0.2], ['pointermove', 0.6], ['pointerup', 0.6]] as const) paper.dispatchEvent(Object.assign(new MouseEvent(type, { bubbles: true, clientX: at, clientY: at }), { pointerId: 1, isPrimary: true, pointerType: 'touch' }))
  await wait(10000)
}

/** 옛날 동화를 끝내고 숲 이야기의 물음을 연다 */
const forestAsk = async (ask: string, ...hears: Heard[]) => {
  const made = await answering('silence', ...hears)
  made.engine.goHome()
  await wait(5000)
  expect([usePlay.getState().cur, made.engine.telling()]).toEqual([HOME, false])
  made.engine.open(ask)
  await wait(1500)
  made.agains.length = 0
  return made
}

test.each([[FOREST.meet, '나는 누구', FOREST.met], [FOREST.seek, '이것은 무엇', FOREST.sought], [FOREST.cross, '이것은 무엇', FOREST.crossed]])('숲에서 그리고 말하지 않으면(%s) 한 번 더 묻고 그 그림으로 이어 간다. 앞에서 아니라고 한 말은 남지 않고, 빈 녹음을 보내지 않는다', async (ask, what, next) => {
  const { tap, speak, said, agains } = await forestAsk(ask, { keyword: '괴물' })
  await tap('그릴래!')
  await draw()
  await tap('다 했어요!')
  await speak()
  await tap('아니야!')
  // 뒤로 갔다가 다시 다 했다고 해도 같다
  await tap('뒤로')
  await tap('다 했어요!')
  const drew = `${what}일까요? 말해 봐요!`
  const from = said.length
  await wait(HELP_MS + 500)
  expect([usePlay.getState().cur, said.slice(from - 1)]).toEqual([turnOf(ask), [drew, drew]])
  await wait(HELP_MS + 2000)
  expect([usePlay.getState().cur, agains.length, said.at(-1)!.includes('괴물')]).toEqual([next, 1, false])
})

test('숲에서 두 번째로 묻는 동안 말을 시작하면 넘어가지 않고 듣는다', async () => {
  const { tap, sign } = await forestAsk(FOREST.meet, { keyword: '괴물' })
  await tap('그릴래!')
  await draw()
  await tap('다 했어요!')
  await wait(HELP_MS + 5000)
  await tap('큰 마이크')
  await wait(HELP_MS + 5000)
  expect(usePlay.getState().cur).toBe(talkingOf(FOREST.meet))
  await tap('다 했어요!')
  expect(sign()).toBe('괴물맞아요?')
})

test.each(['숲', '옛날 동화'])('%s에서 그림에 이름을 말한 뒤 새 종이로 지우면, 새 그림에 앞의 이름이 붙지 않는다', async (where) => {
  const { tap, speak, answers } = await (where === '숲' ? forestAsk(FOREST.meet, { keyword: '괴물' }) : answering('silence', { keyword: '괴물' }))
  if (where !== '숲') await tap('뒤로')
  await tap('그릴래!')
  await draw()
  await tap('말할래!')
  await speak()
  await tap('맞아!')
  await tap('새 종이')
  await tap('더 그릴래!')
  await tap('새 종이')
  await tap('지울래!')
  await draw()
  await tap('다 했어요!')
  await wait(8000)
  if (where === '숲') expect(usePlay.getState().cur).toBe(turnOf(FOREST.meet))
  // 여기서는 그림을 오려 낼 수 없어 이름이 없으면 보낼 것이 없다
  expect(answers).toEqual([])
})

test('그림에 이름을 말한 뒤 새 종이 확인에서 돌아오면 그 이름으로 이어 간다', async () => {
  const { tap, speak, said } = await forestAsk(FOREST.meet, { keyword: '괴물' })
  await tap('그릴래!')
  await draw()
  await tap('말할래!')
  await speak()
  await tap('맞아!')
  await tap('새 종이')
  await tap('더 그릴래!')
  await tap('다 했어요!')
  expect([usePlay.getState().cur, said.at(-1)]).toEqual([FOREST.met, '덤불 뒤에서 괴물이 나왔어요!'])
})

test('숲에서 말을 보내다가 인터넷이 끊기면, 다시 이어졌을 때 같은 말을 다시 보내 이어 간다', async () => {
  const { tap, speak, sign, agains } = await forestAsk(FOREST.meet, 'cut', 'cut', { keyword: '괴물' })
  await tap('말할래!')
  await speak()
  expect([usePlay.getState().cloud, sign()]).toEqual(['lost', undefined])
  await wait(9000)
  expect([usePlay.getState().cloud, usePlay.getState().cur, sign(), agains.length]).toEqual([null, heardOf(FOREST.meet), '괴물맞아요?', 3])
})

test('숲에서 말을 듣다가 인터넷이 끊겨도 이야기 중으로 본다. 홈에서는 아니다', async () => {
  const { engine, tap, speak } = await forestAsk(FOREST.meet, 'cut', 'cut')
  await tap('말할래!')
  await speak()
  expect([usePlay.getState().cloud, engine.telling()]).toEqual(['lost', true])
  engine.goHome()
  await wait(5000)
  expect([usePlay.getState().cur, engine.telling()]).toEqual([HOME, false])
})

test('숲에서 그린 친구의 이름을 두 번 "아니야!"라고 하면, 아니라고 한 이름이 아니라 "새 친구"로 이어 간다', async () => {
  const { engine, tap, speak, sign, said } = await answering('silence', { keyword: '괴물' }, { keyword: '공룡' })
  engine.open(FOREST.meet)
  await wait(1500)
  await tap('그릴래!')
  await draw()
  await tap('다 했어요!')
  await speak()
  expect(sign()).toBe('괴물맞아요?')
  await tap('아니야!')
  await speak()
  expect(sign()).toBe('공룡맞아요?')
  await tap('아니야!')
  expect([usePlay.getState().cur, said.at(-1)]).toEqual([FOREST.met, '덤불 뒤에서 새 친구가 나왔어요!'])
})

test('소리 내어 읽지 못하는 기기에서는 숲 이야기의 말을 7초 동안 보여 준다', async () => {
  const { engine } = await answering('silence')
  vi.stubGlobal('SpeechSynthesisUtterance', undefined)
  engine.open(FOREST.hill)
  await wait(6500)
  expect(usePlay.getState().cur).toBe(FOREST.hill)
  await wait(1500)
  expect(usePlay.getState().cur).toBe(FOREST.climb)
})

test('답이 없으면 한 번 더 묻고, 또 없으면 들은 말로 넘어간다. 앱을 나가 있는 동안에는 기다린다', async () => {
  const { engine, ask, answers, said, until } = await answering(HEARD)
  engine.hold(true)
  await wait(ANSWER_MS * 3)
  expect([usePlay.getState().cur, said.length]).toEqual([heardOf(ask), 1])
  engine.hold(false)
  await wait(1000 + ANSWER_MS - 100)
  expect(said.length).toBe(2)
  await wait(200)
  expect(said.length).toBe(3)
  await wait(1000 + ANSWER_MS - 300)
  expect(usePlay.getState().cur).toBe(heardOf(ask))
  await until(tellOf(question))
  expect(answers).toEqual(['우산'])
})

test('서버가 순하게 바꾼 말은 묻지 않고 바로 이야기로 간다', async () => {
  const { answers, said, until } = await answering({ keyword: '불꽃놀이', transcript: null })
  await until(tellOf(question))
  // 순화된 낱말을 다시 묻지 않고, 음원 없는 첫 줄만 기기에서 읽는다.
  expect([answers, said]).toEqual([['불꽃놀이'], ['막았어요']])
})

test.each(['retry', 'silence'] as const)('못 알아들으면(%s) 한 번 더 듣고, 또 못 알아들으면 사진 두 장에서 누른 것으로 이야기를 이어 간다', async (miss) => {
  const { tap, speak, ask, answers, agains, said, bubble, cards, until } = await answering(miss, miss)
  expect([usePlay.getState().cur, bubble(), said]).toEqual([turnOf(ask), '또 듣고 싶어요!무엇으로 막을까요?', ['또 듣고 싶어요! 무엇으로 막을까요?']])
  await speak()
  expect([usePlay.getState().cur, bubble(), cards(), agains]).toEqual([photosOf(ask), '우산이랑 방패도 있어요!눌러 봐요!', ['우산', '방패'], ['false', 'true']])
  expect(said.at(-1)).toBe('우산이랑 방패도 있어요! 눌러 봐요!')
  await tap('장면 카드 오른쪽')
  await until(tellOf(question))
  expect(answers).toEqual(['방패'])
})

test('사진 앞에서 답이 없으면 다시 묻지 않고 친구가 첫째 사진을 골라 이어 간다. 앱을 나가 있는 동안에는 기다린다', async () => {
  const { engine, speak, ask, answers, said, bubble, cards, until } = await answering('retry', 'retry')
  await speak()
  engine.hold(true)
  await wait(ANSWER_MS * 3)
  expect(usePlay.getState().cur).toBe(photosOf(ask))
  engine.hold(false)
  await wait(1000 + ANSWER_MS - 100)
  expect(usePlay.getState().cur).toBe(photosOf(ask))
  await wait(700)
  expect([usePlay.getState().cur, bubble(), cards(), said.at(-1)]).toEqual([pickedOf(ask), '이번에는 내가골라 볼게요!', ['우산'], '이번에는 내가 골라 볼게요!'])
  await until(tellOf(question))
  expect(answers).toEqual(['우산'])
})

test.each<[string, Heard[], string[]]>([
  ['또 아니라고 하면', [HEARD, { keyword: '방패' }], ['냄비 뚜껑', '베개']],
  ['같은 말로 또 들리면', [HEARD, HEARD], ['방패', '냄비 뚜껑']],
  ['못 알아들으면', [HEARD, 'retry'], ['방패', '냄비 뚜껑']],
])('"아니야!" 뒤에 %s 바로 사진 두 장을 보여 주고, 아니라고 한 말은 뺀다', async (_, hears, left) => {
  const { tap, speak, ask, answers, cards, bubble } = await answering(...hears)
  await tap('아니야!')
  // 처음 아니라고 했을 때는 질문을 그대로 다시 묻는다
  expect([usePlay.getState().cur, bubble()]).toEqual([turnOf(ask), '무엇으로 막을까?'])
  await speak()
  if (usePlay.getState().cur === heardOf(ask)) await tap('아니야!')
  expect([usePlay.getState().cur, cards(), answers]).toEqual([photosOf(ask), left, []])
  await tap('뒤로')
  await wait(ANSWER_MS * 3)
  expect([usePlay.getState().cur, answers]).toEqual([turnOf(ask), []])
})

test('질문에 맞는 사진이 없으면 사진을 보여 주지 않고 계속 듣는다', async () => {
  const { tap, speak, ask, bubble, sign } = await answeringTo([{ key: 'map', keyword: '지도' }, { key: 'star', keyword: '별' }], 'retry', 'retry', HEARD, HEARD)
  await speak()
  expect([usePlay.getState().cur, bubble()]).toEqual([turnOf(ask), '또 듣고 싶어요!무엇으로 막을까요?'])
  await speak()
  expect(sign()).toBe('우산맞아요?')
  await tap('아니야!')
  await speak()
  expect(usePlay.getState().cur).toBe(turnOf(ask))
})

test('나가 있는 동안 사진이 떠도 묻지도 고르지도 않고, 돌아오면 묻는다', async () => {
  const { engine, tap, speak, ask, answers, said } = await answering(HEARD, { keyword: '방패' })
  await tap('아니야!')
  await speak()
  engine.hold(true)
  engine.open(photosOf(ask))
  await wait(ANSWER_MS * 4)
  expect([usePlay.getState().cur, said.at(-1), answers]).toEqual([photosOf(ask), '방패 맞아요?', []])
  engine.hold(false)
  await wait(500)
  expect(said.at(-1)).toBe('방패랑 냄비 뚜껑도 있어요! 눌러 봐요!')
})

test('시간이 끝나는 순간에 사진을 눌러도 아이가 누른 것으로 간다', async () => {
  const { engine, press, speak, until, answers } = await answering('retry', 'retry')
  await speak()
  // 나갔다 오면 처음부터 다시 센다
  engine.hold(true)
  engine.hold(false)
  await wait(1000 + ANSWER_MS - 50)
  press('장면 카드 오른쪽')
  await until(tellOf(question))
  expect(answers).toEqual(['방패'])
})
