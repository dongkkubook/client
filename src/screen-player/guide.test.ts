import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { screenData } from '../app/screenData'
import { cloudOf } from '../features/story/cloudScreens'
import { DRAW } from '../features/drawing/screens'
import { tellOf } from '../features/story/live'
import { leaveAskOf } from '../features/story/leaveAsk'
import { talkingOf, turnOf } from '../features/story/talk'
import { restOf } from '../features/story/rest'
import { BOOK_COVER } from '../features/shelf/bookScreens'
import type { Expr, Flow } from './types'
import { EMPTY_SHELF } from '../features/shelf/books'
import { HOME, HOME_INVITE, HOME_OPENING } from '../features/home/home'
import { HERO_PAPER } from '../figma/ids'
import { evaluate } from './expr'
import { createGuide, FRESH_MS, initialGuideState, MASH_MS, PLAY_MS, SAME_SPOT, SAME_SPOT_MS, SAME_SPOT_PICK_MS, type GuideCustom, type GuideHost, type GuideState } from './guide'

const LOADED = '685:16968'
const START = '685:17234'
/** 이야기 고르기: 고르기 전, 그리고 고른 책마다 한 화면 */
const STORIES = '685:19325'
const PICKED = { '빨간 모자': '685:19350', '아기돼지 삼형제': '685:17269', '토끼와 거북이': '685:19375' }
/** 주인공 고르기: 책마다 고르기 전과 고른 뒤 */
const HEROES = [
  { book: '빨간 모자', hero: '빨간 모자', before: '714:15973', after: '714:16246', start: '685:19973' },
  { book: '아기돼지 삼형제', hero: '막내 돼지', before: '726:14963', after: '726:15233', start: '1054:17014' },
  { book: '토끼와 거북이', hero: '거북이', before: '726:15818', after: '726:16086', start: '1054:17600' },
] as const
/** 내 책장, 빈 책장 */
const SHELVES = { full: '685:17483', empty: '685:19100' }
const STORY = 'VariableID:726:16679'
let state: GuideState
let host: { [K in keyof GuideHost]: ReturnType<typeof vi.fn<GuideHost[K]>> }

function make(o: { calm?: boolean; lock?: number; flow?: Flow; custom?: Record<string, GuideCustom>; holds?: (id: string) => boolean; leads?: (id: string) => boolean; shuts?: () => boolean; reroute?: (to: string) => string | null } = {}) {
  state = initialGuideState(screenData.flow)
  host = {
    show: vi.fn(() => o.lock ?? 0), joins: vi.fn(() => false), appears: vi.fn(() => 0), arrive: vi.fn(), settled: vi.fn(), pressed: vi.fn(),
    ready: vi.fn(() => true), prepare: vi.fn(async () => {}), toast: vi.fn(), toggle: vi.fn(), open: vi.fn(),
  }
  const custom = Object.fromEntries([...HOME_OPENING, HOME, HOME_INVITE].map((id) => [id, { group: 'home', busy: (at: string) => HOME_OPENING.includes(at) }]))
  return createGuide({ ...screenData, flow: o.flow ?? screenData.flow, custom: { ...custom, ...o.custom }, holds: o.holds, leads: o.leads, shuts: o.shuts, reroute: o.reroute, calm: o.calm, host, store: { get: () => state, set: (part) => { state = { ...state, ...part } } } })
}
const spot = (word: string) => state.hots.find((h) => h.name.includes(word))!.index
/** 새 버튼이 눌리게 될 때까지 기다렸다 누르고, 연결을 따라갈 때까지 기다린다 */
const tap = (guide: ReturnType<typeof make>, word: string) => {
  vi.advanceTimersByTime(SAME_SPOT_MS)
  guide.tap(spot(word))
  vi.advanceTimersByTime(300)
}

beforeEach(() => vi.useFakeTimers())
afterEach(() => vi.useRealTimers())

test('로딩이 끝나면 시작 화면으로 가고, 시작을 누르면 책이 펼쳐진 뒤 홈에 닿는다', () => {
  const guide = make()
  guide.go(screenData.flow.start)
  expect(host.show).toHaveBeenLastCalledWith(screenData.flow.start, null, 0)
  vi.advanceTimersByTime(2700)
  expect(state.cur).toBe(LOADED)
  vi.advanceTimersByTime(600)
  expect(state.cur).toBe(START)
  expect(host.show).toHaveBeenLastCalledWith(START, LOADED, 300)
  expect(state.hots.map((h) => h.name)).toEqual(['시작', '부모 모드'])
  // 다음에 갈 화면의 그림을 미리 부른다
  expect(host.settled).toHaveBeenLastCalledWith(START, [HOME_OPENING[0]])

  tap(guide, '시작')
  expect(state.cur).toBe(HOME_OPENING[0])
  // 펼쳐지는 동안에는 Figma 타이머도 누를 곳도 없다
  vi.advanceTimersByTime(5000)
  expect(state).toMatchObject({ cur: HOME_OPENING[0], hots: [] })
  guide.arrive(HOME)
  expect(state.cur).toBe(HOME)
  expect(state.hots).toHaveLength(7)
})

test('보고 있지 않은 동안 이야기는 저절로 넘어가지 않고, 돌아오면 남은 만큼 기다린다. 로딩은 그대로 간다', () => {
  const [first, event, question] = ['685:19973', '685:19992', '685:20009']
  const guide = make({ holds: (id) => [first, event, question].includes(id) })
  guide.go(first)
  vi.advanceTimersByTime(5000)
  guide.hold(true)
  vi.advanceTimersByTime(60_000)
  expect(state.cur).toBe(first)
  guide.hold(false)
  vi.advanceTimersByTime(999)
  expect(state.cur).toBe(first)
  vi.advanceTimersByTime(1)
  expect(state.cur).toBe(event)

  // 멈춘 채 새 화면에 닿아도 기다리고, 이미 넘어간 화면의 타이머는 되살아나지 않는다
  guide.hold(true)
  guide.go(event)
  vi.advanceTimersByTime(60_000)
  expect(state.cur).toBe(event)
  guide.hold(false)
  vi.advanceTimersByTime(6000)
  expect(state.cur).toBe(question)

  guide.hold(true)
  guide.go(screenData.flow.start)
  vi.advanceTimersByTime(2700)
  expect(state.cur).toBe(LOADED)
  guide.dispose()
})

test('잠근 소파는 알림만 띄우고 홈에 머문다', () => {
  const guide = make()
  guide.go(HOME)
  tap(guide, '소파')
  expect(host.toast).toHaveBeenCalledExactlyOnceWith('"같이 만들어요!"는 아직 구현하지 않았어요')
  expect(state.cur).toBe(HOME)
})

test('홈의 탁자를 누르면 이야기 고르기로 가고, 책을 고르면 가자! 버튼이 나오며, 뒤로를 누르면 홈으로 온다', () => {
  const guide = make()
  guide.go(HOME)
  expect(host.settled).toHaveBeenLastCalledWith(HOME, expect.arrayContaining([STORIES, SHELVES.empty, SHELVES.full]))
  tap(guide, '탁자')
  expect(state.cur).toBe(STORIES)
  expect(state.hots.map((h) => h.name)).not.toContain('가자! 버튼')
  for (const [book, id] of Object.entries(PICKED)) {
    tap(guide, book)
    expect(state.cur, book).toBe(id)
    // 이미 고른 책은 다시 누를 수 없다
    expect(state.hots.some((h) => h.name.includes(book))).toBe(false)
    expect(state.hots.map((h) => h.name)).toContain('가자! 버튼')
  }
  tap(guide, '뒤로')
  expect(state.cur).toBe(HOME)
})

test('책장은 책이 있으면 내 책장, 없으면 빈 책장으로 간다. 뒤로는 그냥 홈으로 온다', () => {
  for (const empty of [false, true]) {
    const guide = make()
    state = { ...state, vars: { ...state.vars, [EMPTY_SHELF]: empty } }
    guide.go(HOME)
    tap(guide, '책장')
    expect(state.cur).toBe(empty ? SHELVES.empty : SHELVES.full)
    tap(guide, '뒤로')
    expect(state.cur).toBe(HOME)
  }
})

test('빈 책장의 첫 책이나 손가락을 누르면 홈 안내로 간다. 안내가 끝나는 사이에 누른 탁자도 이야기 고르기로 가고, 안내가 늦게 끝나도 홈으로 돌아오지 않는다', () => {
  for (const { index } of screenData.flow.screens[SHELVES.empty].hots.map((hot, i) => ({ hot, index: i })).filter(({ hot }) => ['685:19115', '685:19123'].includes(hot.id))) {
    const guide = make()
    guide.go(SHELVES.empty)
    vi.advanceTimersByTime(FRESH_MS)
    guide.tap(index)
    vi.advanceTimersByTime(300)
    expect(state.cur).toBe(HOME_INVITE)
    expect(state.hots.map((h) => h.name)).toEqual([expect.stringContaining('탁자'), expect.stringContaining('이젤')])
    vi.advanceTimersByTime(SAME_SPOT_MS)
    guide.tap(spot('탁자'))
    guide.arrive(HOME)
    vi.advanceTimersByTime(300)
    expect(state.cur).toBe(STORIES)
    guide.arrive(HOME)
    expect(state.cur).toBe(STORIES)
  }
})

test.each(HEROES)('$book 책에서 가자!를 누르면 내 친구가 있어도 없어도 바로 주인공 고르기로 가고, 뒤로는 고른 책으로 온다', ({ book, before }) => {
  for (const friend of [true, false]) {
    const guide = make()
    state = { ...state, vars: { ...state.vars, 'VariableID:801:20951': friend } }
    guide.go(PICKED[book])
    tap(guide, '가자!')
    expect(state.cur).toBe(before)
    expect(state.vars[STORY]).toBe(HEROES.findIndex((h) => h.book === book) + 1)
    tap(guide, '뒤로')
    expect(state.cur).toBe(PICKED[book])
  }
})

test.each(HEROES)('$hero 인형을 고르면 가자!가 나오고, 뒤로를 누르면 고른 책으로 온다', ({ book, hero, before, after }) => {
  const guide = make()
  guide.go(before)
  expect(state.hots.map((h) => h.name)).not.toContain('가자!')
  tap(guide, hero)
  expect(state.cur).toBe(after)
  tap(guide, '뒤로')
  expect(state.cur).toBe(PICKED[book])
})

test.each(HEROES)('$book: 이젤은 인형을 고르기 전에도 고른 뒤에도 고를 수 있고, "가자!"는 도화지로, 도화지의 뒤로는 그 동화의 주인공 고르기로 간다', ({ book, hero, before, after }) => {
  const guide = make()
  guide.go(before)
  tap(guide, '이젤')
  expect(state.cur).toBe(`${before}-easel`)
  tap(guide, hero)
  expect(state.cur).toBe(after)
  tap(guide, '이젤')
  tap(guide, '가자!')
  expect(state.cur).toBe(HERO_PAPER.blank)
  tap(guide, '뒤로')
  expect(state.cur).toBe(before)
  tap(guide, '뒤로')
  expect(state.cur).toBe(PICKED[book])
})

/** 첫 장면 → 사건, 질문 */
const NEXT: Record<string, [string, string]> = {
  '685:19973': ['685:19992', '685:20009'],
  '1054:17014': ['1054:17332', '1054:17440'],
  '1054:17600': ['1054:17918', '1054:18026'],
}

test.each(HEROES)('$hero 인형에서 가자!를 누르면 책이 열리는 동안 누를 곳이 없다가, 첫 장면, 사건, 질문이 차례로 이어지고 홈은 어디서나 나갈지 묻는다', ({ book, after, start }) => {
  let opening = true
  const guide = make({ custom: { [start]: { group: 'story', busy: () => opening } } })
  state.vars = { ...state.vars, [STORY]: HEROES.findIndex((h) => h.book === book) + 1 }
  guide.go(after)
  tap(guide, '가자!')
  expect(state.cur).toBe(start)
  expect(state.hots).toEqual([])
  opening = false
  guide.arrive(start)
  expect(state.hots.map((h) => h.name)).toEqual(['홈', '멈춤', '음악'])
  const asks = (scene: string) => {
    tap(guide, '홈')
    expect(state.cur).toBe(leaveAskOf(scene))
    expect(state.hots.map((h) => h.name)).toEqual(['더 볼래!', '그만 볼래!'])
    // 묻는 동안에는 이야기가 저절로 넘어가지 않는다
    vi.advanceTimersByTime(20000)
    tap(guide, '더 볼래!')
    expect(state.cur).toBe(scene)
  }
  asks(start)
  const [event, question] = NEXT[start]
  vi.advanceTimersByTime(6400)
  expect(state.cur).toBe(event)
  expect(state.hots.map((h) => h.name)).toEqual(['홈', '멈춤', '음악'])
  asks(event)
  vi.advanceTimersByTime(6400)
  expect(state.cur).toBe(question)
  expect(state.hots.map((h) => h.name)).toEqual(['홈', '그릴래!', '말할래!', '음악'])
  asks(question)
  vi.advanceTimersByTime(20000)
  expect(state.cur).toBe(question)
  expect(host.toast).not.toHaveBeenCalled()
  // 그리다가 말하기에 다녀와도 그리던 화면으로 돌아온다
  tap(guide, '그릴래!')
  tap(guide, '말할래!')
  expect(state.cur).toBe(turnOf(question))
  tap(guide, '큰 마이크')
  tap(guide, '뒤로')
  expect(state.cur).toBe(DRAW.blank)
  tap(guide, '뒤로')
  expect(state.cur).toBe(question)
  // 말하기는 마이크까지 가고, 어디서든 뒤로를 누르면 들어온 질문으로 돌아온다. 저절로 넘어가지 않는다
  tap(guide, '말할래!')
  expect(state.cur).toBe(turnOf(question))
  tap(guide, '뒤로')
  expect(state.cur).toBe(question)
  tap(guide, '말할래!')
  vi.advanceTimersByTime(20000)
  tap(guide, '큰 마이크')
  expect(state.cur).toBe(talkingOf(question))
  tap(guide, '뒤로')
  expect(state.cur).toBe(question)
  // 말을 마치면 그 동화의 강으로 간다
  tap(guide, '말할래!')
  vi.advanceTimersByTime(1000)
  tap(guide, '큰 마이크')
  vi.advanceTimersByTime(1000)
  tap(guide, '다 했어요!')
  expect(state.cur).toBe(cloudOf(question, 'open'))
  expect(host.toast).not.toHaveBeenCalled()
  tap(guide, '홈')
  tap(guide, '그만 볼래!')
  expect(state.cur).toBe(HOME)
})

test.each([...HEROES.map((one) => one.start), '685:19992', '1054:17332', '1054:17918'])('%s: 멈추면 가만히 기다리고, "이어 볼래!"는 멈춘 장면으로, 홈은 나갈지 묻는 화면으로 간다', (start) => {
  const guide = make()
  guide.go(start)
  tap(guide, '멈춤')
  expect(state.cur).toBe(restOf(start))
  expect(host.toast).not.toHaveBeenCalled()
  expect(state.hots.map((h) => h.name)).toEqual(['홈', '음악', '이어 볼래!'])
  vi.advanceTimersByTime(60_000)
  expect(state.cur).toBe(restOf(start))
  tap(guide, '이어 볼래!')
  expect(state.cur).toBe(start)
  tap(guide, '멈춤')
  tap(guide, '홈')
  expect(state.cur).toBe(leaveAskOf(start))
  tap(guide, '더 볼래!')
  expect(state.cur).toBe(start)
})

test('책을 바꿔 고를 때 앞 화면에도 있던 버튼과 방금 내려놓은 책은 바로 눌리고, 새로 나온 가자! 버튼도 눈에 보이면 눌린다', () => {
  const guide = make()
  // 책 그림은 네 화면에 모두 있다
  host.appears.mockImplementation((id) => (screenData.screens[state.cur!].layers.find((L) => L.id === id)?.n.startsWith('책 / ') ? null : 0))
  guide.go(STORIES)
  host.joins.mockReturnValue(true)
  guide.tap(spot('빨간 모자'))
  expect(['뒤로', '음악', '아기돼지', '토끼', '가자!'].map((word) => guide.resting(spot(word)))).toEqual([false, false, false, false, true])
  guide.tap(spot('아기돼지'))
  expect(state.cur).toBe(PICKED['아기돼지 삼형제'])
  expect(['토끼', '빨간 모자', '가자!'].map((word) => guide.resting(spot(word)))).toEqual([false, false, true])
  vi.advanceTimersByTime(FRESH_MS)
  expect(guide.resting(spot('가자!'))).toBe(false)
  guide.tap(spot('빨간 모자'))
  expect(state.cur).toBe(PICKED['빨간 모자'])
})

test('시작 화면과 홈의 자물쇠는 매번 보호자 확인을 열고, 음악은 기다리지 않고 바로 바뀐다', () => {
  const guide = make()
  for (const id of [START, HOME]) {
    guide.go(id)
    tap(guide, '부모 모드')
    expect(host.open).toHaveBeenLastCalledWith('parentGate')
    expect(state.cur).toBe(id)
  }
  expect(host.open).toHaveBeenCalledTimes(2)
  expect(host.toast).not.toHaveBeenCalled()
  guide.tap(spot('음악'))
  expect(host.toggle).toHaveBeenCalledWith('music')
})

test('연결 자료에 open을 적으면 바깥 화면을 이름으로 연다', () => {
  const flow = structuredClone(screenData.flow)
  flow.screens[HOME].hots.find((hot) => hot.n === '부모 모드')!.on = [{ t: { type: 'ON_CLICK' }, a: [{ open: 'parentGate' }] }]
  const guide = make({ flow })
  guide.go(HOME)
  tap(guide, '부모 모드')
  expect(host.open).toHaveBeenCalledExactlyOnceWith('parentGate')
  expect(state.cur).toBe(HOME)
})

test('새로 나타난 버튼은 보이기 시작한 때부터 잠깐 눌리지 않고, 막힌 누름은 뒤늦게 이루어지지 않는다', () => {
  const guide = make()
  guide.go(LOADED)
  host.appears.mockImplementation((layer) => (layer === '685:17266' ? 170 : 0))
  vi.advanceTimersByTime(600)
  expect(state.cur).toBe(START)
  vi.advanceTimersByTime(FRESH_MS)
  expect([guide.resting(spot('시작')), guide.resting(spot('부모 모드'))]).toEqual([true, false])
  guide.tap(spot('시작'))
  expect(host.pressed).not.toHaveBeenCalled()
  vi.advanceTimersByTime(170)
  expect(state.cur).toBe(START)
  guide.tap(spot('시작'))
  vi.advanceTimersByTime(150)
  expect(state.cur).toBe(HOME_OPENING[0])
})

test('다른 장면으로 가면 새 버튼은 곧 눌리지만, 방금 누른 자리를 다시 누른 것은 받지 않는다', () => {
  const guide = make()
  host.joins.mockImplementation(((id: string) => id !== HOME && state.cur !== HOME) as () => boolean)
  guide.go(HOME)
  vi.advanceTimersByTime(FRESH_MS)
  guide.tap(spot('탁자'), [600, 500])
  vi.advanceTimersByTime(150 + FRESH_MS)
  expect(state.cur).toBe(STORIES)
  expect(guide.resting(spot('뒤로'), [600, 500])).toBe(true)
  const book = spot('빨간 모자')
  expect([guide.resting(book, [600 + SAME_SPOT - 1, 500]), guide.resting(book, [600 + SAME_SPOT, 500]), guide.resting(book)]).toEqual([true, false, false])
  guide.tap(book, [610, 505])
  expect(state.cur).toBe(STORIES)
  guide.tap(book, [700, 500])
  expect(state.cur).toBe(PICKED['빨간 모자'])
  // 책은 고르기만 하는 것이라 같은 자리도 곧 눌리고, 뒤로는 더 쉰다
  guide.go(HOME)
  vi.advanceTimersByTime(SAME_SPOT_MS)
  guide.tap(spot('탁자'), [600, 500])
  vi.advanceTimersByTime(150 + SAME_SPOT_PICK_MS)
  expect([guide.resting(spot('빨간 모자'), [600, 500]), guide.resting(spot('뒤로'), [600, 500])]).toEqual([false, true])
  guide.tap(spot('빨간 모자'), [700, 500])
  host.appears.mockReturnValue(null)
  guide.go(PICKED['빨간 모자'])
  // 같은 장면에서 책을 고르는 것은 같은 자리를 빠르게 다시 눌러도 받는다
  vi.advanceTimersByTime(FRESH_MS)
  expect(guide.resting(spot('아기돼지'), [700, 500])).toBe(false)
})

test('같은 장면에서 누른 자리에 새로 나타난 버튼은 두 번 톡톡 눌러도 이어서 눌리지 않는다', () => {
  const guide = make()
  host.joins.mockReturnValue(true)
  const question = '685:20009'
  guide.go(question)
  const twice = (word: string, at: [number, number], next: string) => {
    vi.advanceTimersByTime(SAME_SPOT_MS)
    guide.tap(spot(word), at)
    vi.advanceTimersByTime(SAME_SPOT_MS - 100)
    guide.tap(spot(next), at)
  }
  twice('말할래!', [780, 380], '큰 마이크')
  expect(state.cur).toBe(turnOf(question))
  twice('뒤로', [96, 86], '홈')
  expect(state.cur).toBe(question)
  // 큰 버튼 안에서 손가락이 밀려도 같은 자리다. 버튼 밖에 있는 마이크 한가운데는 바로 눌린다
  vi.advanceTimersByTime(SAME_SPOT_MS)
  guide.tap(spot('말할래!'), [900, 300])
  vi.advanceTimersByTime(FRESH_MS)
  expect(guide.resting(spot('큰 마이크'), [640, 520])).toBe(true)
  expect(guide.resting(spot('큰 마이크'), [597, 384])).toBe(false)
  vi.advanceTimersByTime(SAME_SPOT_MS - FRESH_MS)
  expect(guide.resting(spot('큰 마이크'), [640, 520])).toBe(false)
  // 앱이 멈칫해 이제야 들어왔어도, 화면이 뜬 바로 뒤에 닿은 손가락이면 두 번째 누르기다
  expect(guide.resting(spot('큰 마이크'), [640, 520], performance.now() - SAME_SPOT_MS + FRESH_MS)).toBe(true)
})

test('서버를 기다렸다가 넘어가도 두 번 톡톡 누른 것에 장면을 건너뛰지 않는다', () => {
  let ready = false
  const tell = tellOf('685:20009')
  const guide = make({ reroute: () => (ready ? tell : null) })
  host.joins.mockReturnValue(true)
  const at: [number, number] = [600, 700]
  guide.go(tell)
  vi.advanceTimersByTime(SAME_SPOT_MS)
  guide.tap(spot('다음 이야기'), at)
  // 기다리는 사이에 저절로 넘어갈 때가 되어도 누른 자리를 잊지 않는다
  vi.advanceTimersByTime(7000)
  expect(host.show).toHaveBeenCalledTimes(1)
  // 다음 장면이 와서 길잡이가 아니라 이야기 쪽에서 옮긴다
  ready = true
  guide.go(tell)
  vi.advanceTimersByTime(SAME_SPOT_MS - 1)
  guide.tap(spot('다음 이야기'), at)
  vi.advanceTimersByTime(150)
  expect(host.show).toHaveBeenCalledTimes(2)
  guide.tap(spot('다음 이야기'), at)
  vi.advanceTimersByTime(150)
  expect(host.show).toHaveBeenCalledTimes(3)
  // 저절로 옮긴 뒤에는 앞에 누른 자리를 따지지 않는다
  vi.advanceTimersByTime(SAME_SPOT_MS)
  guide.go(tell)
  expect(guide.resting(spot('다음 이야기'), at)).toBe(false)
})

test('홈에 돌아오자마자 방금 누른 자리를 다시 눌러도 알림이나 보호자 확인이 뜨지 않는다', () => {
  const guide = make()
  host.joins.mockImplementation(((id: string) => id !== HOME && state.cur !== HOME) as () => boolean)
  guide.go(STORIES)
  vi.advanceTimersByTime(SAME_SPOT_MS)
  guide.tap(spot('뒤로'), [850, 530])
  vi.advanceTimersByTime(150 + SAME_SPOT_PICK_MS)
  expect(state.cur).toBe(HOME)
  expect(['소파', '부모 모드'].map((word) => guide.resting(spot(word), [850, 530]))).toEqual([true, true])
  vi.advanceTimersByTime(SAME_SPOT_MS - SAME_SPOT_PICK_MS)
  expect(['소파', '부모 모드'].map((word) => guide.resting(spot(word), [850, 530]))).toEqual([false, false])
})

test('움직임이 저절로 끝나면 바로 눌리고, 눌러서 서둘러 끝냈으면 모두 1초 쉰다', () => {
  for (const [hurried, rest] of [[false, FRESH_MS], [true, MASH_MS]] as const) {
    const guide = make()
    guide.go(HOME_OPENING[0])
    guide.arrive(HOME, hurried)
    vi.advanceTimersByTime(rest - 1)
    expect(state.hots.every((h) => guide.resting(h.index))).toBe(true)
    vi.advanceTimersByTime(1)
    expect(state.hots.some((h) => guide.resting(h.index))).toBe(false)
  }
})

test('화면이 바뀌는 동안과 방금 누른 뒤에는 누르기를 받지 않는다', () => {
  const guide = make({ lock: 450 })
  guide.go(START)
  guide.tap(spot('부모 모드'))
  expect(host.pressed).not.toHaveBeenCalled()
  vi.advanceTimersByTime(450)
  guide.tap(spot('부모 모드'))
  guide.tap(spot('부모 모드'))
  vi.advanceTimersByTime(300)
  expect(host.open).toHaveBeenCalledExactlyOnceWith('parentGate')
})

test('아직 없는 화면으로 가는 버튼은 곧바로 알리고, 이어서 누른 뒤로를 막지 않는다', () => {
  // 갈 화면이 없는 버튼을 하나 만든다
  const { '819:21784': friends } = screenData.flow.screens
  const missing = friends.hots.map((hot) => (hot.n.includes('친구 그릴래!') ? { ...hot, on: [{ t: { type: 'ON_CLICK' }, a: [{ go: '없는 화면' }] }] } : hot))
  const guide = make({ flow: { ...screenData.flow, screens: { ...screenData.flow.screens, '819:21784': { hots: missing } } } })
  guide.go('819:21784')
  vi.advanceTimersByTime(FRESH_MS)
  guide.tap(spot('친구 그릴래!'))
  expect(host.toast).toHaveBeenCalledExactlyOnceWith()
  guide.tap(spot('뒤로'))
  vi.advanceTimersByTime(150)
  expect(state.cur).toBe(HOME)
})

test('누른 것을 따라가기 직전에 다른 것을 눌러도 앞에 누른 것이 이루어진다', () => {
  const guide = make()
  host.joins.mockImplementation(((id: string) => id !== HOME && state.cur !== HOME) as () => boolean)
  guide.go(STORIES)
  vi.advanceTimersByTime(SAME_SPOT_MS)
  guide.tap(spot('뒤로'))
  // 150ms가 지났지만 따라가는 타이머는 아직 돌지 않았다. 태블릿이 바쁘면 그 사이에 누르기가 먼저 온다
  const late = vi.spyOn(performance, 'now').mockReturnValue(performance.now() + 152)
  guide.tap(spot('빨간 모자'))
  late.mockRestore()
  expect(state.cur).toBe(STORIES)
  vi.advanceTimersByTime(150)
  expect(state.cur).toBe(HOME)
})

test('누른 화면의 그림을 기다리는 동안 다른 것을 골라도 앞에 누른 것이 이루어지고, 화면을 옮기는 버튼은 눌린다', async () => {
  const guide = make()
  const scene = [STORIES, ...Object.values(PICKED)]
  host.joins.mockImplementation(((id: string) => scene.includes(id) && scene.includes(state.cur!)) as () => boolean)
  const open: (() => void)[] = []
  host.prepare.mockImplementation(() => new Promise((resolve) => { open.push(resolve) }))
  guide.go(PICKED['빨간 모자'])
  host.ready.mockImplementation(((id: string) => scene.includes(id)) as () => boolean)
  tap(guide, '가자!')
  guide.tap(spot('토끼와 거북이'))
  expect(state.cur).toBe(PICKED['빨간 모자'])
  host.ready.mockReturnValue(true)
  open[0]()
  await vi.advanceTimersByTimeAsync(0)
  expect(state.cur).toBe(HEROES[0].before)

  // 기다리다가 뒤로를 누르면 뒤로 간다. 뒤늦게 온 그림은 화면을 바꾸지 않는다
  guide.go(PICKED['빨간 모자'])
  host.ready.mockReturnValueOnce(false)
  tap(guide, '가자!')
  tap(guide, '뒤로')
  expect(state.cur).toBe(HOME)
  open[1]()
  await vi.advanceTimersByTimeAsync(0)
  expect(state.cur).toBe(HOME)
})

test('그림이 준비되지 않은 화면은 준비될 때까지 지금 화면에 머문다', async () => {
  const guide = make()
  guide.go(START)
  let done = () => {}
  host.ready.mockReturnValue(false)
  host.prepare.mockImplementation(() => new Promise((resolve) => { done = resolve }))
  tap(guide, '시작')
  expect(state.cur).toBe(START)
  host.ready.mockReturnValue(true)
  done()
  await vi.advanceTimersByTimeAsync(0)
  expect(state.cur).toBe(HOME_OPENING[0])
})

test('로딩창을 띄우며 머물라고 하면, 앞에 눌러 그림을 기다리던 화면은 나중에 준비돼도 열리지 않는다', async () => {
  const guide = make()
  guide.go(START)
  let ready = () => {}
  host.ready.mockReturnValue(false)
  host.prepare.mockReturnValue(new Promise((done) => { ready = done }))
  guide.go(STORIES)
  guide.stay()
  host.ready.mockReturnValue(true)
  ready()
  await vi.advanceTimersByTimeAsync(0)
  expect(state.cur).toBe(START)
  guide.go(STORIES)
  expect(state.cur).toBe(STORIES)
})

test('버튼을 누르고 따라가기 전에 다시 긋기 시작했으면, 답을 보내지 않고 그리기에 남는다', () => {
  let drawing = false
  const reroute = vi.fn((to: string) => to)
  const guide = make({ shuts: () => drawing, reroute })
  guide.go(START)
  vi.advanceTimersByTime(SAME_SPOT_MS)
  guide.tap(spot('시작'))
  drawing = true
  vi.advanceTimersByTime(300)
  expect([state.cur, reroute.mock.calls.length]).toEqual([START, 0])
})

test('저절로 넘어가는 화면에서 누른 홈은, 홈의 그림을 기다리는 사이에 취소되지 않는다', async () => {
  const guide = make()
  guide.go('685:18741')
  vi.advanceTimersByTime(1000)
  let done = () => {}
  host.ready.mockImplementation((id) => id !== HOME)
  host.prepare.mockImplementation(() => new Promise((resolve) => { done = resolve }))
  tap(guide, '홈')
  vi.advanceTimersByTime(9000)
  expect(state.cur).toBe('685:18741')
  host.ready.mockReturnValue(true)
  done()
  await vi.advanceTimersByTimeAsync(0)
  expect(state.cur).toBe(HOME)
})

test('움직임 줄이기에서는 기다리는 시간을 줄이고, 치운 뒤에는 화면을 옮기지 않는다', () => {
  const calm = make({ calm: true })
  calm.go(screenData.flow.start)
  vi.advanceTimersByTime(120)
  expect(state.cur).toBe(START)

  const gone = make()
  gone.go(screenData.flow.start)
  gone.dispose()
  vi.advanceTimersByTime(5000)
  expect(state.cur).toBe(screenData.flow.start)
})

test('Figma 조건식을 셈하고, 모르는 식은 알리고 거짓으로 본다', () => {
  const vars = { n: 2, yes: true, no: false }
  const cases: [Expr, unknown][] = [
    ['$n', 2],
    [['EQUALS', '$n', 2], true],
    [['LESS_THAN_OR_EQUAL', '$n', 1], false],
    [['GREATER_THAN_OR_EQUAL', '$n', 2], true],
    [['OR', ['AND', '$yes', '$no'], ['EQUALS', '$no', false]], true],
  ]
  for (const [expr, value] of cases) expect(evaluate(expr, vars), JSON.stringify(expr)).toBe(value)
  const warn = vi.fn()
  expect(evaluate(['POWER', 2, 3], vars, warn)).toBe(false)
  expect(warn).toHaveBeenCalledOnce()
})

test('자물쇠를 누르면 기다리지 않고 팝업을 열고, 두 번 톡톡 눌러도 한 번만 연다', () => {
  const guide = make()
  guide.go(START)
  vi.advanceTimersByTime(SAME_SPOT_MS)
  guide.tap(spot('부모 모드'))
  vi.advanceTimersByTime(0)
  expect(host.open).toHaveBeenCalledExactlyOnceWith('parentGate')
  vi.advanceTimersByTime(100)
  guide.tap(spot('부모 모드'))
  vi.advanceTimersByTime(300)
  expect(host.open).toHaveBeenCalledOnce()
})

test('장면을 꾸밀 때 바로 만져도 읽어 주기(8초)를 다 듣고, 만지는 동안에는 넘어가지 않다가 손을 멈추면 넘어간다', () => {
  const play = '685:20009-play'
  const guide = make()
  guide.go(play)
  tap(guide, '주인공')
  vi.advanceTimersByTime(6900)
  expect(state.cur).toBe(play)
  for (const who of ['주인공', '아이 그림', '주인공']) {
    guide.tap(spot(who))
    vi.advanceTimersByTime(PLAY_MS - 1)
    expect(state.cur).toBe(play)
  }
  expect(host.show).toHaveBeenCalledTimes(1)
  expect(host.pressed).toHaveBeenCalledTimes(4)
  vi.advanceTimersByTime(1)
  expect(state.cur).toBe(BOOK_COVER)
  expect(host.toast).not.toHaveBeenCalled()
})

test('장면을 꾸미다가 홈을 누르면 나갈지 묻고, 책으로 넘어가지 않는다', () => {
  const play = '685:20009-play'
  const guide = make()
  guide.go(play)
  tap(guide, '홈')
  vi.advanceTimersByTime(20000)
  expect(state.cur).toBe(leaveAskOf(play))
})

test('무대가 강을 건네주는 동안에는 시간이 지나도 저절로 넘어가지 않는다', () => {
  const play = '685:20009-play'
  const guide = make({ leads: (id) => id === play })
  guide.go(play)
  vi.advanceTimersByTime(60000)
  expect(state.cur).toBe(play)
})
