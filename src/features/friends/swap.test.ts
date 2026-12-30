import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { createGuide, initialGuideState, type GuideState } from '../../screen-player/guide'
import { DRAWN_SPOTS } from './draw'
import { drawnId, firstFriends, FRIEND_PICK, friendIds, friendScreen, friendVars, NEW_FRIEND, callOf, homeFriend, NAME_AT, NEW_NAME } from './picks'
import { FRIEND_PAPER } from '../../figma/ids'
import { screenData } from '../../app/screenData'
import { childId, freshState, usePlay } from '../../app/store'
import { useSession } from '../../stores/session'
import { KEEP, SWAP, swapWith, withFriends, FRAME, isDown } from './swap'
import { swapFrames } from './swapFrames'
import { View } from '../../screen-player/view'
import type { Layer, Say } from '../../screen-player/types'

const { screens, flow } = screenData
const NEW = drawnId(8)
let state: GuideState
let tap: (name: string) => void
/** 다음 화면의 그림이 아직 오지 않았다 */
let late = false

/** 친구가 셋인 아이가 넷째를 그려 이름까지 지었다 */
const start = (ids: string[]) => {
  vi.useFakeTimers()
  late = false
  state = initialGuideState(flow)
  Object.assign(state.vars, friendVars(ids), { [NEW_FRIEND]: NEW, [NEW_NAME]: '초코' })
  const host = { show: () => 0, joins: () => true, appears: () => null, arrive() {}, settled() {}, pressed() {}, ready: () => !late, prepare: () => new Promise<void>(() => {}), toast() {}, toggle() {}, open() {} }
  const guide = createGuide({ screens, flow, host, store: { get: () => state, set: (part) => { state = { ...state, ...part } } } })
  guide.go(FRIEND_PAPER.named)
  tap = (name) => {
    vi.advanceTimersByTime(1000)
    guide.tap(state.hots.find((hot) => hot.name.startsWith(name))!.index)
    vi.advanceTimersByTime(300)
  }
}
beforeEach(() => start(firstFriends(3)))
afterEach(() => vi.useRealTimers())
const layers = (id: string) => withFriends(screens, screens[id], state.vars).layers
const all = (id: string) => layers(id).flatMap((L): Layer[] => [L, ...(L.parts ?? [])])

test('친구가 셋이면 바꿀 친구를 고르고, "좋아!"를 눌러야 그 자리에 새 친구가 들어간다', () => {
  tap('좋아!')
  expect(state.cur).toBe(SWAP)
  tap('친구 / 퐁이')
  expect(state.cur).toBe(swapWith(1))
  tap('친구 / 토토')
  expect(state.cur).toBe(swapWith(2))
  expect(friendIds(state.vars)).toEqual(firstFriends(3))
  tap('좋아!')
  expect(friendIds(state.vars)).toEqual(['kong', 'pung', NEW])
  expect([state.vars[NAME_AT[2]], homeFriend(state.vars).name]).toEqual(['초코', '초코'])
  expect(state).toMatchObject({ cur: friendScreen(3, 2), vars: { [FRIEND_PICK]: NEW } })
})

test('바꾼 친구의 이름은 그 아이의 목록에 함께 남는다', () => {
  useSession.setState({ profile: { id: 'a' } })
  usePlay.setState(freshState())
  usePlay.setState(({ vars }) => ({ vars: { ...vars, ...friendVars(firstFriends(3)), [NEW_FRIEND]: NEW, [NEW_NAME]: '초록이' } }))
  const host = { show: () => 0, joins: () => true, appears: () => null, arrive() {}, settled() {}, pressed() {}, ready: () => true, prepare: async () => {}, toast() {}, toggle() {}, open() {} }
  const guide = createGuide({ screens, flow, host, store: { get: usePlay.getState, set: usePlay.setState } })
  guide.go(swapWith(1))
  vi.advanceTimersByTime(1000)
  guide.tap(usePlay.getState().hots.find((hot) => hot.name === '좋아!')!.index)
  vi.advanceTimersByTime(300)
  expect(useSession.getState().friendLists.get(childId())).toMatchObject({ ids: ['kong', NEW, 'toto'], names: ['', '초록이', ''] })
  guide.dispose()
  useSession.setState(useSession.getInitialState())
})

test('고른 뒤에 "그대로 둘래!"나 내려온 액자를 누르면 도로 걸리고, 고르기 전에는 그림을 버리기 전에 한 번 더 묻는다', () => {
  tap('좋아!')
  for (const undo of ['그대로 둘래!', '내려온 친구 / 퐁이']) {
    tap('친구 / 퐁이')
    tap(undo)
    expect([state.cur, state.vars[NEW_FRIEND], friendIds(state.vars)]).toEqual([SWAP, NEW, firstFriends(3)])
  }
  tap('그대로 둘래!')
  expect([state.cur, state.vars[NEW_FRIEND]]).toEqual([KEEP, NEW])
})

test('뒤로는 고르기 전으로, 한 번 더 누르면 그대로 둘지 묻는 화면으로 간다. 그대로 두면 새 그림만 사라진다', () => {
  state.vars[FRIEND_PICK] = 'pung'
  tap('좋아!')
  tap('친구 / 콩이')
  tap('뒤로')
  expect(state.cur).toBe(SWAP)
  tap('뒤로')
  expect(state.cur).toBe(KEEP)
  tap('바꿀래!')
  expect(state.cur).toBe(SWAP)
  tap('뒤로')
  tap('그대로 둘래!')
  expect(friendIds(state.vars)).toEqual(firstFriends(3))
  expect(state).toMatchObject({ cur: friendScreen(3, 1), vars: { [NEW_FRIEND]: '', [FRIEND_PICK]: 'pung' } })
})

test('그림이 늦게 오는 사이에 또 눌러도 새 친구가 두 번 걸리거나 있던 친구가 지워지지 않는다', () => {
  start(firstFriends(2))
  late = true
  for (const name of ['좋아!', '좋아!', '바꿀래!', '뒤로', '좋아!']) tap(name)
  expect([state.cur, friendIds(state.vars)]).toEqual([FRIEND_PAPER.named, ['kong', 'pung', NEW]])
  start(firstFriends(3))
  tap('좋아!')
  tap('친구 / 콩이')
  late = true
  for (const name of ['좋아!', '친구 / 퐁이', '뒤로', '좋아!']) tap(name)
  expect([state.cur, friendIds(state.vars)]).toEqual([swapWith(0), [NEW, 'pung', 'toto']])
  start(firstFriends(3))
  tap('좋아!')
  tap('뒤로')
  late = true
  tap('그대로 둘래!')
  late = false
  tap('바꿀래!')
  expect([state.cur, friendIds(state.vars)]).toEqual([KEEP, firstFriends(3)])
})

test('위쪽 안내는 다른 화면과 같은 띠이고 말은 텍스트다. 이름이 없는 그린 친구는 "이 친구"라고 부른다', () => {
  start(['kong', drawnId(3), 'toto'])
  const said = (id: string) => layers(id).find((L) => L.n === '안내 띠')!.say as Say
  state.vars[NEW_NAME] = ''
  expect(said(SWAP)).toMatchObject({ lines: ['새 친구가 왔어요!', '누구랑 바꿀까요?'] })
  expect(said(KEEP).lines).toEqual(['친구를 바꿀까요,', '그대로 둘까요?'])
  expect([0, 1, 2].map((slot) => said(swapWith(slot)).lines[0])).toEqual(['콩이랑', '이 친구랑', '토토랑'])
  state.vars[NAME_AT[1]] = '초록이'
  expect(said(swapWith(1)).lines[0]).toBe('초록이랑')
  state.vars[NEW_NAME] = '별'
  expect(said(SWAP).lines[0]).toBe('별이가 왔어요!')
  expect(callOf('초코')).toBe('초코')
  // 친구가 셋이 아닌 채 주소로 열어도 멈추지 않는다
  start(['kong'])
  expect(said(swapWith(1)).lines).toEqual(['내 친구랑', '바꿀까요?'])
  start(['kong', drawnId(3), 'toto'])
  // 화면 가운데에 놓이고, 뒤로와 음악 버튼을 덮지 않는다
  for (const id of [SWAP, KEEP, swapWith(1)]) {
    const { x, w, y, h } = layers(id).find((L) => L.n === '안내 띠')!
    expect([x + w / 2, y, h]).toEqual([601, 40, 98])
    expect(x).toBeGreaterThan(160)
  }
})

test('벽에는 늘 액자가 셋이고, 바뀐 두 액자는 같은 액자가 자리만 옮긴다', () => {
  start(['kong', drawnId(3), 'toto'])
  const frames = (id: string, down: boolean) => layers(id).filter((L) => L.n.startsWith(FRAME) && isDown(L) === down).map((L) => L.n.slice(FRAME.length)).sort()
  expect([frames(SWAP, false), frames(SWAP, true)]).toEqual([['kong', drawnId(3), 'toto'], [NEW]])
  expect([frames(swapWith(1), false), frames(swapWith(1), true)]).toEqual([['kong', NEW, 'toto'], [drawnId(3)]])
  const tags = (id: string) => layers(id).filter((L) => L.n.startsWith(FRAME)).flatMap((L) => L.parts!.filter((one) => one.n === '이름표').map((one) => one.say ?? one.k))
  state.vars[NEW_NAME] = ''
  expect(tags(SWAP)).toEqual(['p9715a77f00', 'p99f84f2c29'])
  state.vars[NEW_NAME] = '초코'
  expect(tags(SWAP)).toEqual(['p9715a77f00', 'p99f84f2c29', '초코'])
  state.vars[NAME_AT[1]] = '초록이'
  expect(tags(swapWith(1))).toEqual(['p9715a77f00', 'p99f84f2c29', '초코', '초록이'])
  expect(all(KEEP).filter((L) => L.k?.startsWith('friend-face')).map((L) => L.k)).toEqual(['friend-face~3', 'friend-face~8'])
})

test('바꾸기 화면의 그림은 모두 파일이 있고, 누를 곳은 모두 있는 층에 놓인다', () => {
  const files = Object.keys(import.meta.glob('/public/assets/kid/layers/*.webp')).map((path) => path.split('/').at(-1))
  for (const id of [SWAP, KEEP, ...[0, 1, 2].map(swapWith)]) {
    for (const { k } of all(id)) if (k && !DRAWN_SPOTS[k.split('~')[0]]) expect(files, k).toContain(`${k}.webp`)
    for (const hot of flow.screens[id].hots) expect(layers(id).map((L) => L.id), hot.n).toContain(hot.layer)
  }
})

test('"좋아!" 뒤 액자가 커지는 동안 다른 친구를 고르면, 아직 나오지 않은 테두리와 체크와 말풍선은 보이지 않은 채 치워진다', () => {
  Element.prototype.animate = vi.fn(() => ({ finish() {}, cancel() {}, finished: Promise.resolve() })) as unknown as Element['animate']
  start(['kong', 'pung', 'toto'])
  const def = (id: string) => ({ ...screens[id], layers: layers(id) })
  const view = new View(document.body, () => document.createElement('img'))
  view.fill(def(swapWith(0)))
  const [mine, other] = [0, 1].map((slot) => friendScreen(3, slot))
  swapFrames(view, mine)
  view.morph(def(mine), 300)
  swapFrames(view, mine)
  // 액자와 친구는 다른 친구를 골라도 이어지고, 이 셋은 치워진다
  const late = view.items.filter(({ L }) => /^(초록 고름 테두리|고름 표시|친구의 말풍선)/.test(L.n))
  expect(late).toHaveLength(3)
  // 기다리는 동안에는 보이지 않는다
  for (const { g } of late) g.style.opacity = '0'
  view.morph(def(other), 300)
  expect(late.map(({ g }) => g.isConnected)).toEqual([false, false, false])
  view.destroy()
  Reflect.deleteProperty(Element.prototype, 'animate')
})
