import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { useSession } from '../../../stores/session'
import { createGuide, initialGuideState, type GuideHost, type GuideState } from '../flow/guide'
import { freshKidState, useKid } from '../kidStore'
import { HOME } from '../layers/screens/home'
import { demoFriends, FRIEND_COUNT, FRIEND_PICK, FRIENDS, friendScreen, friendVars, HOME_FRIENDS, homeFriend, isFriend, lineUp, TALKS, withFriend } from './friendPicks'
import type { Layer } from './types'
import { kidData } from './index'

const { screens, flow } = kidData
const [LEFT, MIDDLE, RIGHT] = [0, 1, 2]
const layer = (id: string, name: string) => screens[id].layers.find((L) => L.n.startsWith(name))!
const friends = (id: string) => screens[id].layers.filter(isFriend)
const middleX = (L: Layer) => L.x + L.w / 2

let state: GuideState
let toast: ReturnType<typeof vi.fn<GuideHost['toast']>>
let settled: ReturnType<typeof vi.fn<GuideHost['settled']>>
function home(count: number) {
  state = initialGuideState(flow)
  Object.assign(state.vars, friendVars(count))
  toast = vi.fn()
  settled = vi.fn()
  const host = { show: () => 0, joins: (id: string) => id !== HOME && state.cur !== HOME, appears: () => null, arrive() {}, settled, pressed() {}, ready: () => true, prepare: async () => {}, toast, toggle() {}, open() {} }
  const guide = createGuide({ screens, flow, host, store: { get: () => state, set: (part) => { state = { ...state, ...part } } } })
  guide.go(HOME)
  return (word: string) => {
    vi.advanceTimersByTime(1000)
    guide.tap(state.hots.find((hot) => hot.name.includes(word))!.index)
    vi.advanceTimersByTime(300)
  }
}
const names = () => state.hots.map((hot) => hot.name)

beforeEach(() => vi.useFakeTimers())
afterEach(() => {
  vi.useRealTimers()
  useKid.setState({ vars: initialGuideState(flow).vars, demoList: undefined })
  useSession.setState(useSession.getInitialState())
})

test('홈의 액자는 친구 수에 맞는 화면을 열고, 그 그림은 이야기 고르기 다음에 받는다', () => {
  for (const [count, code, faces] of [[1, 'SCR-66A', 1], [2, 'SCR-66C', 2], [3, 'SCR-66D', 3]] as const) {
    const tap = home(count)
    const next = settled.mock.lastCall![1]
    expect(next.indexOf('685:19325')).toBeLessThan(next.indexOf(friendScreen(1)))
    tap('액자')
    expect(screens[state.cur!].code).toBe(code)
    expect(names().filter((name) => name.includes('친구 / '))).toHaveLength(faces)
    expect(names()).toContain('고른 친구 / 콩이')
    expect(names()).not.toContain('좋아!')
  }
})

test('친구 수만큼만 액자를 걸고, 첫 친구부터 왼쪽에서 차례로, "친구 그릴래!"는 맨 오른쪽에 둔다', () => {
  for (const [count, row] of [[1, ['콩이', '친구 그릴래!']], [2, ['콩이', '퐁이', '친구 그릴래!']], [3, ['콩이', '퐁이', '토토']]] as const) {
    const id = friendScreen(count)
    const { layers } = screens[id]
    const inRow = layers.filter((L) => L.n === '이름표' || L.n.startsWith('빈 칸')).sort((a, b) => a.x - b.x)
    expect(inRow.map((L) => L.txt!.split(' / ')[0])).toEqual(row)
    // 줄이 화면(폭 1194) 가운데에 있다
    const frames = layers.filter((L) => L.n === '나무 액자' || L.n.startsWith('빈 칸'))
    expect(Math.abs((Math.min(...frames.map((L) => L.x)) + Math.max(...frames.map((L) => L.x + L.w))) / 2 - 597)).toBeLessThanOrEqual(1)
    // 누를 곳은 옮긴 그림 위에 있다
    for (const { n, box, layer: on } of flow.screens[id].hots) {
      const L = layers.find(({ id: own }) => own === on)!
      expect(middleX(L) > box![0] && middleX(L) < box![0] + box![2], `${count}명 ${n}`).toBe(true)
    }
    // Figma도 이 순서로 바뀌면 아무것도 옮기지 않는다
    const again = lineUp(screens[id], flow.screens[id].hots)
    const places = (list: Layer[]) => Object.fromEntries(list.map((L) => [L.id, L.x]))
    expect(places(again.def.layers)).toEqual(places(layers))
    expect(again.hots).toEqual(flow.screens[id].hots)
  }
})

test('다른 친구를 고르면 "좋아!"가 나오고, 눌러야 정해진다. 다시 들어오면 그 친구가 골라져 있다', () => {
  const tap = home(3)
  tap('액자')
  tap('퐁이')
  expect(screens[state.cur!].code).toBe('SCR-66J')
  expect(names()).toEqual(expect.arrayContaining(['고른 친구 / 퐁이', '친구 / 콩이', '친구 / 토토', '좋아!']))
  tap('토토')
  tap('좋아!')
  expect(state).toMatchObject({ cur: HOME, vars: { [FRIEND_PICK]: 'toto' } })
  expect(homeFriend(state.vars).name).toBe('토토')
  tap('액자')
  expect(state.cur).toBe(friendScreen(3, RIGHT))
  expect(names()).toContain('고른 친구 / 토토')
  expect(names()).not.toContain('좋아!')
})

test('뒤로 나가면 바꾼 것을 버리고, 들어올 때의 친구를 다시 누르면 "좋아!"가 사라진다', () => {
  const tap = home(2)
  tap('액자')
  tap('퐁이')
  expect(screens[state.cur!].code).toBe('SCR-66K')
  tap('뒤로')
  expect(state.cur).toBe(HOME)
  tap('액자')
  expect(state.cur).toBe(friendScreen(2))
  tap('퐁이')
  tap('콩이')
  expect(state.cur).toBe(friendScreen(2))
  expect(names()).not.toContain('좋아!')
})

test('고른 친구를 누르면 화면이 그대로이고, 그리기는 아직 없어 알림만 뜬다', () => {
  for (const count of [1, 2, 3]) {
    const tap = home(count)
    tap('액자')
    tap('콩이')
    expect(state.cur).toBe(friendScreen(count))
    toast.mockClear()
    tap('친구 그릴래!')
    expect(toast, `${count}명`).toHaveBeenCalledExactlyOnceWith()
    expect(state.cur).toBe(friendScreen(count))
  }
})

test('고름 표시와 큰 그림은 고른 친구의 액자로 가고, 손가락은 "좋아!"를 가리킨다', () => {
  const base = friendScreen(3)
  const frames = screens[base].layers.filter((L) => L.n === '나무 액자').map(middleX)
  for (const now of [MIDDLE, RIGHT]) {
    const id = friendScreen(3, LEFT, now)
    expect(Math.abs(middleX(layer(id, '초록 고름 테두리')) - frames[now])).toBeLessThan(5)
    expect(friends(id)[now].w).toBeCloseTo(friends(base)[now].w * 1.38)
    expect(Math.abs(middleX(friends(id)[now]) - frames[now])).toBeLessThan(10)
    expect(friends(id)[LEFT].w).toBeLessThan(friends(base)[LEFT].w)
    const [ok, hand] = screens[id].layers.slice(-2)
    expect([ok.n, hand.n]).toEqual(['좋아!', '손가락 안내'])
    expect(hand.x > ok.x && hand.x < ok.x + ok.w && hand.y > ok.y).toBe(true)
  }
  // 정하고 다시 들어오면 "좋아!" 없이 손가락이 그 친구를 가리킨다
  const saved = friendScreen(3, RIGHT)
  expect(screens[saved].layers.some((L) => L.n === '좋아!')).toBe(false)
  expect(layer(saved, '손가락').x).toBe(layer(base, '손가락').x + 712)
})

test('위아래 순서는 누구를 골라도 같다: 테두리는 모든 액자 아래, 체크는 모든 친구 위', () => {
  for (const now of [LEFT, MIDDLE, RIGHT]) {
    const { layers } = screens[friendScreen(3, LEFT, now)]
    const at = (test: (L: Layer) => boolean) => layers.flatMap((L, z) => (test(L) ? [z] : []))
    const [border] = at((L) => L.n.startsWith('초록 고름 테두리'))
    const [check] = at((L) => L.n.startsWith('고름 표시'))
    expect(border).toBeLessThan(Math.min(...at((L) => L.n === '나무 액자')))
    expect(check).toBeGreaterThan(Math.max(...at(isFriend)))
    expect(layers.filter((L) => L.n === '이름표').map((L) => L.txt)).toEqual(['콩이', '퐁이', '토토'])
  }
})

test('콩이가 말하는 화면은 모두, 다른 친구를 정했으면 그 친구가 말하는 그림으로 바뀐다', () => {
  const files = Object.keys(import.meta.glob('/public/assets/kid/layers/*.webp')).map((path) => path.split('/').at(-1))
  const talks = (def: (typeof screens)[string]) => def.layers.filter((L) => L.n.endsWith('내레이션') || /^(draw-friend|pebdf4a0a86)/.test(L.k ?? '')).map((L) => L.k!)
  const telling = Object.values(screens).filter((def) => talks(def).length)
  expect(new Set(telling.flatMap(talks))).toEqual(new Set(TALKS))
  for (const def of telling) {
    for (const friend of HOME_FRIENDS) {
      const keys = talks(withFriend(def, friend))
      expect(keys).toEqual(talks(def).map((k) => (friend.key ? `${k}-${friend.key}` : k)))
      for (const k of keys) expect(files).toContain(`${k}.webp`)
    }
  }
})

test('개발할 때만 주소로 친구 수를 바꾸고, 정한 친구는 아이 모드를 나갔다 와도 남는다', () => {
  expect(demoFriends('?friends=1', true)).toBe(1)
  expect(demoFriends('?friends=1', false)).toBe(FRIENDS)
  for (const wrong of ['', '?friends=0', '?friends=4', '?friends=a']) expect(demoFriends(wrong, true), wrong).toBe(FRIENDS)

  useKid.setState(({ vars }) => ({ vars: { ...vars, [FRIEND_PICK]: 'pung' } }))
  expect(freshKidState().vars).toMatchObject({ [FRIEND_COUNT]: FRIENDS, [FRIEND_PICK]: 'pung' })
})

test('정한 친구는 아이마다 따로 남고, 로그아웃이나 탈퇴로 세션을 비우면 모두 사라진다', () => {
  const enter = (id: string) => {
    useSession.setState({ profile: { id } })
    useKid.setState(freshKidState())
    return homeFriend(useKid.getState().vars).name
  }
  const pick = (id: string) => useKid.setState(({ vars }) => ({ vars: { ...vars, [FRIEND_PICK]: id } }))

  expect(enter('a')).toBe('콩이')
  pick('pung')
  expect(enter('b')).toBe('콩이')
  pick('toto')
  expect(enter('a')).toBe('퐁이')
  expect(enter('b')).toBe('토토')

  useSession.setState(useSession.getInitialState())
  expect(enter('a')).toBe('콩이')
  expect(enter('b')).toBe('콩이')
})

test('자리가 바뀌어도 정한 친구가 골라져 있고, 액자에서 빠지면 맨 왼쪽 친구가 나온다', () => {
  let tap = home(4)
  tap('액자')
  expect(names()).toEqual(expect.arrayContaining(['고른 친구 / 토토', '친구 / 퐁이', '친구 / 콩이']))
  tap('콩이')
  tap('좋아!')
  expect(state.vars[FRIEND_PICK]).toBe('kong')

  for (const [list, slot, name] of [[3, RIGHT, '토토'], [4, LEFT, '토토'], [2, LEFT, '콩이']] as const) {
    tap = home(list)
    state.vars[FRIEND_PICK] = 'toto'
    expect(homeFriend(state.vars).name).toBe(name)
    tap('액자')
    expect(state.cur).toBe(friendScreen(list, slot))
    expect(names()).toContain(`고른 친구 / ${name}`)
  }
})

test('자리가 바뀐 화면도 이름표와 그림이 함께 가고, 고른 친구만 크다', () => {
  const width = (id: string, slot: number) => friends(id).find((L) => Math.abs(middleX(L) - (241 + 356 * slot)) < 30)!.w
  for (const now of [LEFT, MIDDLE, RIGHT]) {
    const id = friendScreen(4, LEFT, now)
    const tags = screens[id].layers.filter((L) => L.n === '이름표').sort((a, b) => a.x - b.x)
    expect(tags.map((L) => L.txt)).toEqual(['토토', '퐁이', '콩이'])
    for (const slot of [LEFT, MIDDLE, RIGHT]) {
      const small = width(friendScreen(4, LEFT, slot === LEFT ? RIGHT : LEFT), slot)
      if (slot === now) expect(width(id, slot)).toBeGreaterThan(small)
      else expect(width(id, slot)).toBeCloseTo(small)
    }
  }
})
