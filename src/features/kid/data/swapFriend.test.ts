import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { createGuide, initialGuideState, type GuideState } from '../../../screen-player/guide'
import { DRAWN_SPOTS, HELLO } from './drawFriend'
import { drawnId, firstFriends, FRIEND_PICK, friendIds, friendScreen, friendVars, NEW_FRIEND } from './friendPicks'
import { kidData } from './index'
import { KEEP, SWAP, swapWith, withFriends } from './swapFriend'
import type { Layer, Say } from '../../../screen-player/types'

const { screens, flow } = kidData
const NEW = drawnId(8)
let state: GuideState
let tap: (name: string) => void
/** 다음 화면의 그림이 아직 오지 않았다 */
let late = false

/** 친구가 셋인 아이가 넷째를 그려 "안녕!"까지 왔다 */
const start = (ids: string[]) => {
  vi.useFakeTimers()
  late = false
  state = initialGuideState(flow)
  Object.assign(state.vars, friendVars(ids), { [NEW_FRIEND]: NEW })
  const host = { show: () => 0, joins: () => true, appears: () => null, arrive() {}, settled() {}, pressed() {}, ready: () => !late, prepare: () => new Promise<void>(() => {}), toast() {}, toggle() {}, open() {} }
  const guide = createGuide({ screens, flow, host, store: { get: () => state, set: (part) => { state = { ...state, ...part } } } })
  guide.go(HELLO)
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
  tap('다 그렸어!')
  expect(state.cur).toBe(SWAP)
  tap('친구 / 퐁이')
  expect(state.cur).toBe(swapWith(1))
  tap('친구 / 토토')
  expect(state.cur).toBe(swapWith(2))
  expect(friendIds(state.vars)).toEqual(firstFriends(3))
  tap('좋아!')
  expect(friendIds(state.vars)).toEqual(['kong', 'pung', NEW])
  expect(state).toMatchObject({ cur: friendScreen(3, 2), vars: { [FRIEND_PICK]: NEW } })
})

test('뒤로는 고르기 전으로, 한 번 더 누르면 그대로 둘지 묻는 화면으로 간다. 그대로 두면 새 그림만 사라진다', () => {
  state.vars[FRIEND_PICK] = 'pung'
  tap('다 그렸어!')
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
  for (const name of ['다 그렸어!', '다 그렸어!', '더 그릴래!', '다 그렸어!']) tap(name)
  expect([state.cur, friendIds(state.vars)]).toEqual([HELLO, ['kong', 'pung', NEW]])
  start(firstFriends(3))
  tap('다 그렸어!')
  tap('친구 / 콩이')
  late = true
  for (const name of ['좋아!', '친구 / 퐁이', '뒤로', '좋아!']) tap(name)
  expect([state.cur, friendIds(state.vars)]).toEqual([swapWith(0), [NEW, 'pung', 'toto']])
  start(firstFriends(3))
  tap('다 그렸어!')
  tap('뒤로')
  late = true
  tap('그대로 둘래!')
  late = false
  tap('바꿀래!')
  expect([state.cur, friendIds(state.vars)]).toEqual([KEEP, firstFriends(3)])
})

test('말은 모두 텍스트이고, 정한 친구가 말한다. 이름이 없는 그린 친구는 "이 친구"라고 부른다', () => {
  start(['kong', drawnId(3), 'toto'])
  state.vars[FRIEND_PICK] = drawnId(3)
  const said = (id: string) => layers(id).find((L) => L.say)!.say as Say
  expect(said(SWAP)).toMatchObject({ name: '내 친구', lines: ['새 친구가 왔어요!', '누구랑 바꿀까요?'] })
  expect(said(KEEP).lines).toEqual(['친구를 바꿀까요,', '그대로 둘까요?'])
  expect([0, 1, 2].map((slot) => said(swapWith(slot)).lines[0])).toEqual(['콩이랑', '이 친구랑', '토토랑'])
})

test('지금 아이의 친구와 새 친구가 나오고, 바꿀 자리에는 새 친구만 있다', () => {
  start(['kong', drawnId(3), 'toto'])
  const drawn = (id: string) => all(id).filter((L) => L.k?.startsWith('friend-face')).map((L) => L.k)
  expect(drawn(SWAP)).toEqual(['friend-face~3', 'friend-face~8'])
  expect(drawn(KEEP)).toEqual(['friend-face~3', 'friend-face~8'])
  expect(layers(SWAP).filter((L) => L.n === '나무 액자')).toHaveLength(3)
  expect(drawn(swapWith(1))).toEqual(['friend-face~8'])
  expect(layers(swapWith(1)).filter((L) => L.n === '이름표').map((L) => L.txt)).toEqual(['콩이', '토토'])
})

test('바꾸기 화면의 그림은 모두 파일이 있고, 누를 곳은 모두 있는 층에 놓인다', () => {
  const files = Object.keys(import.meta.glob('/public/assets/kid/layers/*.webp')).map((path) => path.split('/').at(-1))
  for (const id of [SWAP, KEEP, swapWith(0), swapWith(1), swapWith(2)]) {
    for (const { k } of all(id)) if (k && !DRAWN_SPOTS[k.split('~')[0]]) expect(files, k).toContain(`${k}.webp`)
    for (const hot of flow.screens[id].hots) expect(layers(id).map((L) => L.id), hot.n).toContain(hot.layer)
  }
})
