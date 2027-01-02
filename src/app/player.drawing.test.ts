import { drawAfterTalk } from '../features/story/drawTalk'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import type { StageProps } from '../stages/story/StoryStage'
import { screenData } from './screenData'
import { cloudOf } from '../features/story/cloudScreens'
import { CUT_FADE } from '../features/friends/cut'
import { BY_DRAWN } from '../features/friends/heroPick'
import { CUT, FRIEND_ART, HELLO } from '../features/friends/draw'
import { isCutting } from '../features/friends/draw'
import { EASEL_PICKS, FRIEND_HERO, FRIEND_PAPER, HERO_PAPER, PLACE_SCREENS, SCREEN } from '../figma/ids'
import { ART_KEY, type GuestArt } from '../features/story/guest'
import { DRAW, DRAW_IDS, FRIEND_DRAW, HERO_DRAW, keepsFirst, PAPER, PARTS } from '../features/drawing/screens'
import { firstFriends, FRIENDS, friendScreen, friendVars, HOME_FRIENDS, NEW_FRIEND } from '../features/friends/picks'
import { heroOf, TALE } from '../features/shelf/bookScreens'
import { turnOf } from '../features/story/talk'
import type { Layer } from '../screen-player/types'
import { createGuide, initialGuideState, type GuideState } from '../screen-player/guide'
import type { FriendArtMaker } from '../features/friends/art'
import type { EaselArtMaker } from '../features/friends/easelArt'
import type { GuestArtMaker } from '../features/story/guestArt'
import type { ImageCache } from '../screen-player/images'
import type { Microphone } from '../native/microphone'
import { createPlayer } from './player'
import type { HomeScreen } from '../features/home/home'
import { GIVE_UP_MS, REST_MS } from '../features/drawing/recognize'
import { createStoryStageControl } from '../features/story/stageControl'

const { screens, flow } = screenData
/** 고른 동화 → 질문 화면과 쪽지 그림 */
const STORIES = [[1, '685:20009', 'hood'], [2, '1054:17440', 'pig'], [3, '1054:18026', 'turtle']] as const
let state: GuideState
let root: HTMLElement
let stage: StageProps | null
let end = () => {}
let visit: (id: string) => void = () => {}
let hurry = () => {}
const toast = vi.fn()
const toggle = vi.fn()
const refreshed = vi.fn()
/** 이야기에 넘겨받은 그림. 오려 내는 일은 하지 않고 몇 획인지만 적는다 */
let guest: GuestArt | undefined
const taken: (number | null)[] = []
const art: GuestArtMaker = {
  art: () => guest,
  async take(commands) {
    taken.push(commands && commands.length)
    guest = commands ? { n: taken.length, box: [190, 240, 300, 300] } : undefined
  },
  png: async () => null,
  paint: async () => () => {}, add: async () => undefined, urlOf: (key) => key, dress: (_, load) => load(), dispose() {},
}
/** 오려 낸 친구. 여기서도 몇 획인지만 적는다 */
let cut: ReturnType<FriendArtMaker['art']>
/** 오려 낸 것이 이젤의 주인공이었는지 */
const heroes: boolean[] = []
/** 이젤에 마지막으로 건 그림. 몇 획인지만 적는다 */
const easel: EaselArtMaker = { hang: (def, commands) => ({ ...def, layers: def.layers.map((L) => (L.k === 'xeasel' ? { ...L, k: `xeasel~${commands?.length ?? 0}` } : L)) }) }
const friendArt: FriendArtMaker = {
  art: () => cut,
  take(commands, hero = false) {
    taken.push(commands && commands.length)
    heroes.push(hero)
    const edge = [[10, 10], [90, 10], [90, 90], [10, 90]].flatMap(([x, y]) => Array.from({ length: 20 }, () => [x, y] as [number, number]))
    const image = Object.assign(document.createElement('canvas'), { width: 100, height: 100 })
    if (commands && !hero) state.vars[NEW_FRIEND] = `mine~${taken.length}`
    cut = commands ? { n: taken.length, box: [400, 220, 400, 400], light: 'friend-light-green', commands, cut: { image, w: 80, h: 80, scale: 1, pad: 10, joined: { x: 300, y: 200, paper: image, edge } } } : undefined
  },
}

/** 길잡이와 이어 붙여 연다 */
async function open(first: string, story = 1, friend = HOME_FRIENDS[0]) {
  state = initialGuideState(flow)
  Object.assign(state.vars, friendVars(firstFriends(FRIENDS)), { [TALE]: story })
  root = document.body.appendChild(document.createElement('div')).appendChild(document.createElement('div'))
  const images = { take: (key: string) => Object.assign(document.createElement('img'), { alt: key }), ready: () => true, ensure: async () => {}, keep() {}, clear() {} } as unknown as ImageCache
  const home = { ids: [], ready: () => true, prepare: async () => {}, release() {}, hold() {} } as unknown as HomeScreen
  let micOn = false
  const mic: Microphone = { open: async () => ((micOn = true), 'on'), begin() {}, on: () => micOn, level: () => 0, close: () => { micOn = false } }
  const player = createPlayer(root, {
    screens, images, home, friend: () => friend, hero: () => heroOf(state.vars), art, made: friendArt, easel, draw: (id) => guide.go(id), draws: () => drawAfterTalk(state.vars), mic, noMic: () => toast('no-mic'), refresh: () => { refreshed(); guide.refresh() }, story: createStoryStageControl((next) => { stage = next }, (key) => key),
    books: () => [], openBook() {}, music: () => true, resting: () => false, go: (id, hurried) => guide.follow(id, undefined, hurried), arrive() {},
  })
  hurry = player.hurry
  const guide = createGuide({ screens, flow, shuts: player.shuts, hides: player.hides, leads: isCutting, reroute: (to) => player.resume(to), host: { ...player, toast, toggle, open() {} }, store: { get: () => state, set: (part) => { state = { ...state, ...part } } } })
  end = () => { guide.dispose(); player.dispose() }
  visit = guide.go
  guide.go(first)
  await wait()
  stage?.onEnd?.()
  await wait(1100)
  return async (word: string, ms = 300) => {
    guide.tap(state.hots.find((hot) => hot.name.includes(word))!.index)
    await wait(ms)
  }
}
const wait = (ms = 0) => vi.advanceTimersByTimeAsync(ms)
const shown = () => [...root.querySelectorAll('img')].map((i) => i.alt)
const item = (selector: string) => root.querySelector<HTMLElement>(selector)!
const picked = () => [...root.querySelectorAll('[data-on]')].map((el) => el.className.match(/kid-(tool|size|pen)/)![1])
const touch = (type: string, x: number, y: number) =>
  item('.kid-draw-input').dispatchEvent(Object.assign(new MouseEvent(type, { bubbles: true, clientX: x, clientY: y }), { pointerId: 1, isPrimary: true, pointerType: 'touch' }))
const down = () => touch('pointerdown', 0.2, 0.2)
const up = () => { touch('pointermove', 0.6, 0.6); touch('pointerup', 0.6, 0.6) }
const stroke = async () => { down(); up(); await wait() }

beforeEach(() => {
  vi.useFakeTimers()
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)
  Element.prototype.animate = vi.fn(() => ({ finish() {}, cancel() {}, finished: Promise.resolve() })) as unknown as Element['animate']
  stage = null
  guest = undefined
  cut = undefined
  taken.length = 0
  heroes.length = 0
  toast.mockClear()
  toggle.mockClear()
})
afterEach(() => {
  end()
  document.body.replaceChildren()
  Reflect.deleteProperty(Element.prototype, 'animate')
  vi.restoreAllMocks()
  vi.useRealTimers()
})

test.each(STORIES)('동화 %i의 질문에서 "그릴래!"를 누르면 그 동화의 쪽지가 붙은 도화지가 나오고, 뒤로는 그 질문으로 온다', async (story, question, note) => {
  const tap = await open(question, story)
  await tap('그릴래!')
  expect(state.cur).toBe(DRAW.blank)
  expect(shown().filter((key) => key.startsWith('draw-note'))).toEqual([`draw-note-${note}`])
  await wait(1000)
  // 어느 질문으로 돌아갈지 모르는 무대를 미리 열지 않는다
  expect(stage).toBeNull()
  await tap('뒤로')
  await wait()
  stage!.onEnd!()
  await wait()
  expect(state.cur).toBe(question)
})

test('첫 획을 긋기 시작하면 그린 화면이 되고, 되돌리면 그리기 전으로 온다. 긋는 도중에도 그리기 판은 그대로다', async () => {
  const tap = await open(DRAW.blank)
  const canvases = [...root.querySelectorAll('canvas')]
  expect(canvases).toHaveLength(2)
  down()
  expect(state.cur).toBe(DRAW.drawn)
  expect([...root.querySelectorAll('canvas')]).toEqual(canvases)
  // 긋는 동안에는 화면을 떠나는 버튼을 받지 않고, 도구는 받는다
  await tap('뒤로')
  await tap('말할래!')
  await tap('음악')
  await tap('붓')
  expect([state.cur, toast.mock.calls.length, toggle.mock.calls.length]).toEqual([DRAW.drawn, 0, 0])
  expect(item('[data-on].kid-tool .kid-pic-on')).toBeNull()
  up()
  await wait(300)
  await tap('음악')
  expect(toggle).toHaveBeenCalledOnce()
  await tap('되돌리기')
  expect(state.cur).toBe(DRAW.blank)
  expect(shown()).toContain('draw-friend')
})

test('새 종이는 먼저 묻고, "지울래!"로 지운 그림은 되돌리기로 돌아온다', async () => {
  const tap = await open(DRAW.blank)
  await stroke()
  await wait(1000)
  await tap('새 종이')
  await wait(500)
  expect(state.cur).toBe(DRAW.confirm)
  await tap('더 그릴래!')
  expect(state.cur).toBe(DRAW.drawn)
  await wait(1000)
  await tap('새 종이')
  await wait(500)
  // 확인이 흐려지는 동안에도 도화지에 손이 닿는다
  const card = item(`img[alt="${screens[DRAW.confirm].layers.find((L) => L.n === '지울래!')!.k}"]`).parentElement!
  vi.mocked(Element.prototype.animate).mockReturnValue({ finish() {}, cancel() {}, finished: new Promise(() => {}) } as unknown as Animation)
  await tap('지울래!')
  expect([card.isConnected, card.style.pointerEvents]).toEqual([true, 'none'])
  expect(state.cur).toBe(DRAW.wiped)
  expect(shown()).toContain('draw-undo-lines')
  await tap('되돌리기')
  expect(state.cur).toBe(DRAW.drawn)
})

test('그린 것이 있으면 뒤로를 누를 때 묻고, 나갔다 오면 새 종이와 처음 도구로 시작한다', async () => {
  const [story, question] = STORIES[1]
  const tap = await open(question, story)
  await tap('그릴래!')
  await wait(1000)
  await tap('굵은 선')
  await stroke()
  await wait(1000)
  await tap('뒤로')
  await wait(500)
  expect(state.cur).toBe(DRAW.leave)
  expect(shown()).toEqual(expect.arrayContaining(['draw-leave', 'say-bubble']))
  await tap('더 그릴래!')
  expect(state.cur).toBe(DRAW.drawn)
  await wait(1000)
  await tap('뒤로')
  await wait(500)
  await tap('나갈래!')
  stage!.onEnd!()
  await wait(1000)
  expect(state.cur).toBe(question)
  await tap('그릴래!')
  expect(state.cur).toBe(DRAW.blank)
  expect(item('.kid-size[data-on] path[stroke-width="9"]')).not.toBeNull()
})

test.each(STORIES)('동화 %i의 그림을 그리고 "다 했어요!"를 누르면 그 동화의 구름으로 간다. 동화를 다시 시작하면 빈 종이다', async (story, question) => {
  const tap = await open(DRAW.blank, story)
  await stroke()
  await wait(1000)
  await tap('다 했어요!')
  stage!.onReady?.()
  stage!.onEnd?.()
  await wait(1000)
  expect([state.cur, root.querySelectorAll('canvas').length]).toEqual([cloudOf(question, 'cloud'), 0])
  visit(question)
  await wait()
  stage!.onEnd!()
  await wait(1000)
  await tap('그릴래!')
  expect([state.cur, toast.mock.calls.length]).toEqual([DRAW.blank, 0])
})

test.each(STORIES)('동화 %i을(를) 그리다가 "말할래!"로 그 동화의 말하기에 다녀오면 그림과 도구가 그대로고 이어서 그려진다. 질문까지 나가면 버린다', async (story, question) => {
  const tap = await open(question, story)
  await tap('그릴래!')
  await wait(1000)
  await tap('굵은 선')
  await stroke()
  await wait(1000)
  await tap('말할래!')
  stage!.onEnd!()
  await wait(1000)
  expect([state.cur, root.querySelectorAll('canvas').length]).toEqual([turnOf(question), 0])
  await tap('마이크')
  await wait(1000)
  await tap('뒤로')
  await wait(1000)
  expect(state.cur).toBe(DRAW.drawn)
  expect([...root.querySelectorAll('.kid-size')].map((el) => el.matches('[data-on]'))).toEqual([false, false, true])
  // 다녀온 뒤에 그은 것도 다녀오기 전에 그은 것도 하나씩 되돌아간다
  await stroke()
  await wait(500)
  await tap('되돌리기')
  expect(state.cur).toBe(DRAW.drawn)
  await tap('되돌리기')
  expect(state.cur).toBe(DRAW.blank)
  await stroke()
  await wait(1000)
  await tap('뒤로')
  await wait(500)
  await tap('나갈래!')
  stage!.onEnd!()
  await wait(1000)
  await tap('그릴래!')
  expect([state.cur, state.hots.some((hot) => hot.name === '새 종이')]).toEqual([DRAW.blank, false])
})

test.each([['말할래!', turnOf(STORIES[0][1])], ['다 했어요!', cloudOf(STORIES[0][1], 'cloud')]])('"%s"를 누르고 화면이 바뀌기 전에 다시 그으면 그리기에 남고, 다 그은 뒤 다시 누르면 간다', async (word, next) => {
  const tap = await open(DRAW.blank)
  await stroke()
  await wait(1000)
  // 다음 장면을 기다리는 동안
  await tap(word)
  down()
  stage!.onReady?.()
  stage!.onEnd?.()
  await wait(1000)
  expect(state.cur).toBe(DRAW.drawn)
  up()
  await wait(1000)
  // 다음 장면이 이미 준비되어, 누른 뒤 바로 넘어가려는 때
  await tap(word, 50)
  down()
  await wait(1000)
  expect([state.cur, root.querySelectorAll('canvas').length]).toEqual([DRAW.drawn, 2])
  up()
  await wait(1000)
  await tap(word)
  await settle()
  expect(state.cur).toBe(next)
  // 그 사이에 더 그은 선까지 이야기에 넘긴다
  expect(taken.at(-1)).toBe(word === '다 했어요!' ? 3 : undefined)
})

test('그림을 넘겨받는 사이에 "다 했어요!"를 계속 눌러도 한 번만 오리고, 다 오리면 바로 간다', async () => {
  const tap = await open(DRAW.blank)
  await stroke()
  await wait(1000)
  const take = art.take
  const slow = vi.spyOn(art, 'take').mockImplementation(async (commands) => { await new Promise((done) => setTimeout(done, 1000)); return take(commands) })
  for (let i = 0; i < 4; i++) await tap('다 했어요!', 200)
  expect(state.cur).toBe(DRAW.drawn)
  await wait(1000)
  await settle()
  expect([state.cur, slow.mock.calls.length]).toEqual([cloudOf(STORIES[0][1], 'cloud'), 1])
})

test('"다 했어요!"는 손을 떼고 쉰 뒤에 나오고, 확인에 다녀와도 그대로 있고, 다 되돌리면 숨는다', async () => {
  const has = () => state.hots.some((hot) => hot.name === '다 했어요!')
  const tap = await open(DRAW.blank)
  await stroke()
  await wait(REST_MS - 1)
  expect([state.cur, has(), root.querySelectorAll('.kid-done[data-off]').length]).toEqual([DRAW.drawn, false, 4])
  await wait(1)
  expect([has(), root.querySelectorAll('.kid-done[data-off]').length]).toEqual([true, 0])
  await wait(500)
  await tap('새 종이')
  await wait(500)
  await tap('더 그릴래!')
  expect(has()).toBe(true)
  // 말하기의 "다 했어요!"는 그림과 상관없이 눌리고, 다녀와도 버튼은 그대로다
  await tap('되돌리기')
  await stroke()
  expect([state.cur, has()]).toEqual([DRAW.drawn, false])
  await wait(REST_MS)
  await tap('말할래!')
  stage!.onEnd!()
  await wait(1000)
  await tap('마이크')
  expect(has()).toBe(true)
  await wait(1000)
  await tap('뒤로')
  expect([state.cur, has(), root.querySelectorAll('.kid-done[data-off]').length]).toEqual([DRAW.drawn, true, 0])
  await wait(1000)
  await tap('되돌리기')
  expect(has()).toBe(false)
})

test('아직 알아볼 수 없는 그림을 두고 말하기에 가도 말하기의 "다 했어요!"는 눌린다', async () => {
  const tap = await open(DRAW.blank)
  await tap('말할래!')
  stage!.onEnd!()
  await wait(1000)
  await tap('마이크')
  await wait(GIVE_UP_MS)
  await tap('다 했어요!')
  stage!.onReady?.()
  stage!.onEnd?.()
  await wait(1000)
  expect(state.cur).toBe(cloudOf(STORIES[0][1], 'cloud'))
})

test('아이 화면을 닫으면 그림을 판단하려고 기다리던 것도 멈춘다', async () => {
  await open(DRAW.blank)
  await stroke()
  end()
  end = () => {}
  refreshed.mockClear()
  await wait(GIVE_UP_MS)
  expect(refreshed).not.toHaveBeenCalled()
})

/** 무대가 다 준비됐다고 알리고 화면이 바뀌기를 기다린다 */
const settle = async () => {
  await wait()
  stage!.onReady?.()
  stage!.onEnd?.()
  await wait(1000)
}
const river = () => stage!.scene.layers.filter(({ name }) => /^(boat|friend)$/.test(name!)).map(({ url }) => url)

test('그린 그림은 배를 타고 강을 건너고 책의 마지막 장에 나온다. 말로 답해도 도화지에 남은 그림이 나온다', async () => {
  const [story, question] = STORIES[0]
  for (const talks of [false, true]) {
    const tap = await open(DRAW.blank, story)
    await stroke()
    await wait(1000)
    if (talks) {
      await tap('말할래!')
      await settle()
      await tap('마이크')
      await wait(1000)
    }
    await tap('다 했어요!')
    await settle()
    expect(state.cur).toBe(cloudOf(question, 'cloud'))
    expect(taken.at(-1)).toBe(1)
    expect(river()).toEqual(['story-boat', `${ART_KEY}~${taken.length}`])
    // 나가기 확인에 다녀와도 그림을 다시 넘겨받지 않는다
    const count = taken.length
    await tap('홈')
    await wait(1000)
    visit(cloudOf(question, 'cloud'))
    await wait(1000)
    expect([taken.length, river().length]).toEqual([count, 2])

    visit('685:18808')
    await wait(1000)
    await tap('다음 장')
    await wait(1000)
    expect(state.cur).toBe('685:18842-reading')
    expect(shown()).toEqual(expect.arrayContaining([`p30cf561ad0-hood-boat~${count}`, 'book-page-3']))
    end()
    document.body.replaceChildren()
  }
})

test('빈 도화지면 고래가 나오고 "우리가 그렸어요" 장을 건너뛴다. 새 이야기에는 앞 이야기의 그림이 남지 않는다', async () => {
  const [, question] = STORIES[0]
  await open(DRAW.blank, 1, HOME_FRIENDS[1])
  await stroke()
  visit(cloudOf(question, 'cloud'))
  await settle()
  expect(guest).toBeDefined()
  visit(turnOf(question))
  await settle()
  visit(cloudOf(question, 'cloud'))
  await settle()
  expect([taken, river()]).toEqual([[1, null], ['story-whale-pink']])
  visit('685:18808')
  await wait(1000)
  expect(shown()).toEqual(expect.arrayContaining(['p5c7f6b3fce-hood-pink', 'book-half-2']))
  expect(state.hots.filter(({ name }) => name.startsWith('다음 장'))).toHaveLength(1)
})

test('도구, 굵기, 색은 하나씩만 골라지고, 색을 누르면 지우개에서 쓰던 붓으로 돌아온다. 지울 것이 없으면 지우개를 쥐지 않는다', async () => {
  const tap = await open(DRAW.blank)
  const tool = () => item('.kid-tool[data-on]').dataset.layer ?? [...root.querySelectorAll('.kid-tool')].findIndex((el) => el.matches('[data-on]'))
  expect(picked().sort()).toEqual(['pen', 'size', 'tool'])
  expect(item('.kid-pen[data-on]').style.color).toBe('rgb(74, 159, 216)')
  await tap('형광펜')
  await tap('지우개')
  expect(tool()).toBe(2)
  await stroke()
  await tap('지우개')
  expect(tool()).toBe(3)
  await tap('초록')
  expect(tool()).toBe(2)
  expect(item('.kid-size[data-on]').style.color).toBe('rgb(77, 161, 81)')
  expect(picked().sort()).toEqual(['pen', 'size', 'tool'])
})

test.each(HOME_FRIENDS)('도화지 옆에는 정한 친구 $name 이(가) 서 있다', async (friend) => {
  await open(DRAW.blank, 1, friend)
  expect(shown().filter((key) => key.startsWith('draw-friend'))).toEqual([friend.key ? `draw-friend-${friend.key}` : 'draw-friend'])
})

test('그리기 화면의 층 그림은 모두 있고, 손길을 받는 자리는 서로 겹치지 않는다', () => {
  const files = Object.keys(import.meta.glob('/public/assets/kid/layers/*.webp')).map((path) => path.split('/').at(-1)!.replace('.webp', ''))
  // 기울어진 "말할래!"는 모서리가 도화지에 2쯤 걸친다
  const paper = [PAPER.x + 3, PAPER.y, PAPER.w, PAPER.h]
  for (const id of DRAW_IDS) {
    for (const L of screens[id].layers.filter((one: Layer) => one.k)) expect(files, L.n).toContain(L.k)
    const boxes = flow.screens[id].hots.map((hot) => hot.box!)
    if (screens[id].layers.some((L) => L.id === 'draw:input')) boxes.push(paper)
    boxes.forEach((a, i) => boxes.slice(i + 1).forEach((b) => {
      expect(a[0] + a[2] <= b[0] || b[0] + b[2] <= a[0] || a[1] + a[3] <= b[1] || b[1] + b[3] <= a[1], `${a} / ${b}`).toBe(true)
    }))
  }
  expect(PARTS).toHaveLength(17)
})

test('확인의 두 버튼을 함께 누르면 그림을 지키는 쪽을 듣는다', () => {
  const [stay, wipe] = flow.screens[DRAW.confirm].hots.map((hot) => hot.layer)
  const out = flow.screens[DRAW.leave].hots[1].layer
  expect([keepsFirst(stay, wipe), keepsFirst(stay, out), keepsFirst(wipe, stay), keepsFirst(undefined, wipe)]).toEqual([true, true, false, false])
})

const FRIENDS_SCREEN = friendScreen(FRIENDS)

test('친구 그리기는 빨강으로 시작하고, "말할래!"와 쪽지가 없고, 안내 친구는 정한 친구다', async () => {
  const tap = await open(FRIEND_DRAW.blank, 1, HOME_FRIENDS[1])
  expect(item('.kid-pen[data-on]').style.color).toBe('rgb(232, 90, 79)')
  expect(state.hots.filter(({ name }) => /말할래|다 했어요|새 종이|되돌리기/.test(name))).toEqual([])
  expect(shown()).toContain('pebdf4a0a86-whale')
  expect(shown().filter((key) => key.startsWith('draw-note'))).toEqual([])
  await tap('뒤로')
  await wait(500)
  expect(state.cur).toBe(FRIENDS_SCREEN)
})

test('친구를 그리고 "다 했어요!"를 누르면 오린 뒤 "안녕!" 하고, "더 그릴래!"로 돌아와 이어 그리면 다시 오린다', async () => {
  const tap = await open(FRIEND_DRAW.blank)
  await stroke()
  await wait(1000)
  expect(state.cur).toBe(FRIEND_DRAW.drawn)
  await tap('다 했어요!')
  expect([state.cur, state.hots, taken]).toEqual([CUT, [], [1]])
  await wait(3000)
  expect(state.cur).toBe(CUT)
  await wait(2000)
  expect([state.cur, root.querySelectorAll('.kid-cut-line').length]).toEqual([HELLO, 0])
  expect(shown()).toEqual(expect.arrayContaining([`${FRIEND_ART}~1`, 'friend-light-green']))
  await tap('더 그릴래!')
  await wait(1000)
  expect([state.cur, root.querySelectorAll('canvas').length]).toEqual([FRIEND_DRAW.drawn, 2])
  // 그대로면 다시 오리지 않는다
  await tap('다 했어요!')
  await wait(6000)
  await tap('더 그릴래!')
  await wait(1000)
  await stroke()
  await wait(1000)
  await tap('다 했어요!')
  await wait(6000)
  expect([state.cur, taken]).toEqual([HELLO, [1, 2]])
  // 내 친구로 나가면 그리던 도화지를 버린다
  await tap('다 그렸어!', 1500)
  expect([state.cur, shown().includes(`${FRIEND_ART}~2`)]).toEqual([FRIEND_PAPER.turn, true])
  await tap('뒤로', 1500)
  await tap('더 그릴래!', 1500)
  expect([state.cur, state.hots.some(({ name }) => name === '되돌리기')]).toEqual([FRIEND_DRAW.drawn, true])
  await tap('다 했어요!', 6000)
  await tap('다 그렸어!', 1500)
  await tap('큰 마이크', 1500)
  await tap('다 했어요!', 1500)
  expect([state.cur, shown().includes(`${FRIEND_ART}~2`)]).toEqual([FRIEND_PAPER.named, true])
  await tap('좋아!', 1500)
  expect(state.cur).toBe(friendScreen(FRIENDS + 1, FRIENDS))
  visit(FRIEND_DRAW.blank)
  await wait(500)
  expect([state.cur, state.hots.some(({ name }) => name === '되돌리기')]).toEqual([FRIEND_DRAW.blank, false])
})

test('오리는 동안 화면을 누르면 빨라지고, 그 누름이 "안녕!"의 버튼까지 이어지지 않는다. 뒤로는 먼저 묻는다', async () => {
  const tap = await open(FRIEND_DRAW.blank)
  await stroke()
  await wait(1000)
  await tap('다 했어요!')
  // 두 번 톡톡 누른 것에는 빨라지지 않는다
  hurry()
  await wait(2500)
  expect(state.cur).toBe(CUT)
  hurry()
  await wait(1700)
  await tap('뒤로')
  expect(state.cur).toBe(HELLO)
  await wait(1000)
  await tap('뒤로', 1500)
  expect([state.cur, state.hots.map(({ name }) => name)]).toEqual([FRIEND_DRAW.leave, ['더 그릴래!', '나갈래!']])
  await tap('더 그릴래!', 1500)
  expect([state.cur, state.hots.some(({ name }) => name === '되돌리기'), taken]).toEqual([FRIEND_DRAW.drawn, true, [1]])
})

test('친구 그리기에서도 새 종이와 뒤로는 먼저 묻고, 나가면 내 친구로 간다', async () => {
  const tap = await open(FRIEND_DRAW.blank)
  await stroke()
  await wait(1000)
  await tap('새 종이')
  await wait(500)
  expect([state.cur, screens[state.cur!].code]).toEqual([FRIEND_DRAW.confirm, 'SCR-68B'])
  await tap('지울래!')
  expect(state.cur).toBe(FRIEND_DRAW.wiped)
  expect(shown()).toContain('draw-undo-lines')
  await tap('되돌리기')
  expect(state.cur).toBe(FRIEND_DRAW.drawn)
  await wait(1000)
  await tap('뒤로')
  await wait(500)
  expect([state.cur, screens[state.cur!].code]).toEqual([FRIEND_DRAW.leave, 'SCR-68D'])
  await tap('나갈래!')
  await wait(500)
  expect(state.cur).toBe(FRIENDS_SCREEN)
})

/** 이젤을 골라 "가자!"까지 누른다 */
const toEasel = async (tap: Awaited<ReturnType<typeof open>>, easel = FRIEND_HERO.easel) => {
  await tap('이젤', 1500)
  expect(state.cur).toBe(easel)
  await tap('가자!', 1500)
}
const hung = () => shown().filter((key) => key.startsWith('xeasel'))

test('이젤에서 그리다가 뒤로 가면 묻지 않고 누가 나올까요로 오고, 그림이 이젤에 걸려 있고, 다시 누르면 이어 그린다', async () => {
  const tap = await open(FRIEND_HERO.before)
  expect(hung()).toEqual(['xeasel~0'])
  await toEasel(tap)
  expect(state.cur).toBe(HERO_DRAW.blank)
  expect(item('.kid-pen[data-on]').style.color).toBe('rgb(232, 90, 79)')
  await stroke()
  await stroke()
  await tap('색 / 파랑')
  await wait(1000)
  await tap('뒤로', 1500)
  expect([state.cur, hung()]).toEqual([FRIEND_HERO.before, ['xeasel~2']])
  // 홈과 내 친구에 다녀와도 그대로다
  await tap('뒤로', 1500)
  expect(state.cur).toBe(SCREEN.home)
  visit(FRIEND_DRAW.blank)
  await wait(1500)
  expect(state.cur).toBe(FRIEND_DRAW.blank)
  await stroke()
  await wait(1000)
  visit(FRIEND_HERO.before)
  await wait(1500)
  expect(hung()).toEqual(['xeasel~2'])
  await toEasel(tap)
  expect([state.cur, item('.kid-pen[data-on]').style.color, root.querySelectorAll('canvas').length]).toEqual([HERO_DRAW.drawn, 'rgb(74, 159, 216)', 2])
  // 되돌리기도 이어진다. 다 되돌리면 이젤이 빈다
  await tap('되돌리기')
  await tap('되돌리기', 1000)
  expect(state.cur).toBe(HERO_DRAW.blank)
  await tap('뒤로', 1500)
  expect([state.cur, hung()]).toEqual([FRIEND_HERO.before, ['xeasel~0']])
})

test('이젤에서 새 종이로 지우고 나갔다 와도 되돌리기로 그림이 돌아온다', async () => {
  const tap = await open(HERO_DRAW.blank)
  await stroke()
  await wait(1000)
  await tap('새 종이', 1500)
  expect(state.cur).toBe(HERO_DRAW.confirm)
  await tap('지울래!', 1500)
  expect(state.cur).toBe(HERO_DRAW.wiped)
  await tap('뒤로', 1500)
  expect(hung()).toEqual(['xeasel~0'])
  await toEasel(tap)
  expect(state.cur).toBe(HERO_DRAW.wiped)
  await tap('되돌리기', 1000)
  expect(state.cur).toBe(HERO_DRAW.drawn)
})

test.each(EASEL_PICKS.map((ids, i) => [i, ids]))('이젤에서 그린 주인공을 오린 뒤 "다 그렸어!"를 누르면 이름을 말하고, "좋아!"는 장소 고르기로 가거나 옛날 동화면 알림만 띄우고, "더 그릴래!"와 뒤로는 그림을 지우지 않는다 (고른 동화 %i)', async (tale, [before, , easel]) => {
  const tap = await open(before, tale)
  await toEasel(tap, easel)
  await stroke()
  await wait(1000)
  await tap('다 했어요!')
  expect([state.cur, state.hots]).toEqual([HERO_PAPER.cut, []])
  await wait(6000)
  expect([state.cur, taken, heroes]).toEqual([HERO_PAPER.hello, [1], [true]])
  const friends = structuredClone(state.vars)
  await tap('다 그렸어!', 1500)
  expect([state.cur, root.querySelectorAll('.kid-rays').length, shown().includes(`${FRIEND_ART}~1`)]).toEqual([HERO_PAPER.turn, 1, true])
  await tap('큰 마이크', 1500)
  expect(state.cur).toBe(HERO_PAPER.talking)
  await tap('다 했어요!', 1500)
  expect([state.cur, shown().includes(`${FRIEND_ART}~1`)]).toEqual([HERO_PAPER.named, true])
  await tap('좋아!', 1500)
  expect([state.cur, toast.mock.calls]).toEqual(tale ? [HERO_PAPER.named, [['그린 주인공의 이야기는 아직 구현하지 않았어요']]] : [PLACE_SCREENS[0], []])
  if (!tale) {
    visit(HERO_PAPER.named)
    await wait(1500)
  }
  await tap('바꿀래!', 1500)
  expect(state.cur).toBe(HERO_PAPER.turn)
  await tap('뒤로', 1500)
  expect(state.cur).toBe(HERO_PAPER.hello)
  // 내 친구가 되지 않는다
  expect(state.vars).toEqual({ ...friends, [BY_DRAWN]: !tale })
  await tap('더 그릴래!', 1500)
  expect(state.cur).toBe(HERO_DRAW.drawn)
  await stroke()
  await wait(1000)
  await tap('다 했어요!', 7000)
  expect([state.cur, taken]).toEqual([HERO_PAPER.hello, [1, 2]])
  await tap('뒤로', 1500)
  expect([state.cur, hung()]).toEqual([before, ['xeasel~2']])
  // 다른 누가 나올까요에도 같은 그림이 걸려 있고, 거기서 열면 거기로 돌아온다
  const [other, , pick] = EASEL_PICKS[(tale + 1) % EASEL_PICKS.length]
  visit(other)
  await wait(1500)
  expect(hung()).toEqual(['xeasel~2'])
  await toEasel(tap, pick)
  expect(state.cur).toBe(HERO_DRAW.drawn)
  await tap('뒤로', 1500)
  expect(state.cur).toBe(other)
})

test('이젤의 그림은 이야기 속 도화지로 넘어가지 않는다', async () => {
  const tap = await open(HERO_DRAW.blank)
  await stroke()
  await wait(1000)
  await tap('뒤로', 1500)
  visit(DRAW.blank)
  await wait(1500)
  expect([state.cur, state.hots.some(({ name }) => name === '되돌리기')]).toEqual([DRAW.blank, false])
  await stroke()
  await stroke()
  await wait(1000)
  await tap('다 했어요!', 1500)
  expect(taken).toEqual([2])
})

test('오릴 그림 없이 오리기나 "안녕!", 이름 말하기를 열면 빈 도화지가 나온다', async () => {
  for (const [id, blank] of [[CUT, FRIEND_DRAW.blank], [HELLO, FRIEND_DRAW.blank], ...[FRIEND_PAPER.turn, FRIEND_PAPER.talking, FRIEND_PAPER.named].map((one) => [one, FRIEND_DRAW.blank]), ...[HERO_PAPER.turn, HERO_PAPER.talking, HERO_PAPER.named].map((one) => [one, HERO_DRAW.blank])]) {
    await open(id)
    expect(state.cur).toBe(blank)
    end()
    document.body.replaceChildren()
  }
})

test('오리기는 종이가 줄어들기 전에 빠르게 나타나고, "안녕!"에서는 종이 빛줄기가 돈다', async () => {
  const tap = await open(FRIEND_DRAW.blank)
  await stroke()
  await wait(1000)
  const animate = vi.mocked(Element.prototype.animate)
  animate.mockClear()
  await tap('다 했어요!')
  expect(state.cur).toBe(CUT)
  const fades = animate.mock.calls.flatMap(([, timing], i) => ((animate.mock.contexts[i] as Element).matches('.kid-view') ? [(timing as KeyframeAnimationOptions).duration] : []))
  expect(fades).toEqual([CUT_FADE])
  await wait(5000)
  expect([state.cur, root.querySelectorAll('.kid-rays').length]).toEqual([HELLO, 1])
})

test('구름에 갔다가 돌아와 다시 가면, 도화지가 그대로여도 그림을 다시 넘겨받는다', async () => {
  const [, question] = STORIES[0]
  await open(turnOf(question))
  for (const id of [cloudOf(question, 'cloud'), turnOf(question), cloudOf(question, 'cloud')]) {
    visit(id)
    await settle()
    expect(state.cur).toBe(id)
  }
  expect(taken).toEqual([null, null])
})
