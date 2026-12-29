import { existsSync } from 'node:fs'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { screenData } from '../../app/screenData'
import { FRIEND_HERO, SCREEN } from '../../figma/ids'
import { HERO_DRAW } from '../drawing'
import { createGuide, initialGuideState, type GuideHost } from '../../screen-player/guide'
import { FRIENDS, friendOf, friendVars, HOME_FRIENDS, withFriend } from './picks'

const { screens, flow } = screenData
const { before, after, easel } = FRIEND_HERO
const DOLL = '고르기 / 내 친구'
const ALL = [...HOME_FRIENDS, friendOf('mine~7'), friendOf('mine~7', '초록이'), friendOf('mine~7', '별님')]
const layer = (id: string, name: string, friend = ALL[0]) => withFriend(screens[id], friend).layers.find((L) => L.n === name)!

beforeEach(() => vi.useFakeTimers())
afterEach(() => vi.useRealTimers())

const play = (first: string) => {
  let state = initialGuideState(flow)
  Object.assign(state.vars, friendVars(HOME_FRIENDS.slice(0, FRIENDS).map(({ id }) => id)))
  const toast = vi.fn()
  const host = { show: () => 0, joins: () => false, appears: () => 0, arrive() {}, settled() {}, pressed() {}, ready: () => true, prepare: async () => {}, toast, toggle() {}, open() {} } as unknown as GuideHost
  const guide = createGuide({ screens, flow, host, custom: { [SCREEN.homeInvite]: { group: 'home', busy: () => false } }, store: { get: () => state, set: (part) => { state = { ...state, ...part } } } })
  guide.go(first)
  return {
    toast,
    at: () => state.cur,
    tap(name: string) {
      vi.advanceTimersByTime(2000)
      guide.tap(state.hots.find((hot) => hot.name.includes(name))!.index)
      vi.advanceTimersByTime(300)
    },
  }
}

test.each([['홈', SCREEN.home], ['빈 책장에서 온 홈', SCREEN.homeInvite]])('%s의 이젤에서 내 친구를 고르거나 이젤을 고른다. 뒤로는 홈이고, 내 친구의 "가자!"는 알림만 띄우고 이젤의 "가자!"는 도화지로 간다', (_, home) => {
  const { at, tap, toast } = play(home)
  tap('이젤')
  expect(at()).toBe(before)
  tap('뒤로')
  expect(at()).toBe(SCREEN.home)
  tap('이젤')
  tap('고르기 / 이젤')
  expect(at()).toBe(easel)
  tap(DOLL)
  expect(at()).toBe(after)
  tap('가자!')
  expect([at(), toast.mock.calls]).toEqual([after, [['"내가 만들어요!"는 아직 구현하지 않았어요']]])
  tap('고르기 / 이젤')
  tap('뒤로')
  expect(at()).toBe(SCREEN.home)
  tap('이젤')
  tap('고르기 / 이젤')
  tap('가자!')
  expect(at()).toBe(HERO_DRAW.blank)
})

test('정한 친구가 빨간 모자와 같은 자리에 서고, 이젤은 이야기 고르기와 같다', () => {
  for (const [id, from] of [[before, '714:15973'], [after, '714:16246']]) {
    const { x, y, w, h, b } = layer(from, '고르기 / 빨간 모자')
    expect(layer(id, DOLL)).toMatchObject({ x, y, w, h, b })
    expect(layer(id, '고르기 / 이젤')).toEqual(layer(from, '고르기 / 이젤'))
    expect(ALL.map((friend) => layer(id, DOLL, friend).k)).toEqual(['pick-friend', 'pick-friend-whale', 'pick-friend-turtle', ...Array(3).fill('pick-friend-mine~7')])
    expect(JSON.stringify([screens[id], flow.screens[id]])).not.toContain('빨간 모자')
  }
  for (const key of ['', '-whale', '-turtle', '-mine']) expect(existsSync(`public/assets/kid/layers/pick-friend${key}.webp`)).toBe(true)
})

test('이젤을 고르면 이젤만 앞으로 나오고, 내 친구는 고르기 전 크기로 남고, 띠의 글이 바뀐다', () => {
  expect(layer(easel, '고르기 / 이젤')).toMatchObject({ k: 'xeasel', x: 178, y: 179, w: 417, h: 497 })
  const { x, y, w, h } = layer(before, DOLL)
  expect(layer(easel, DOLL)).toMatchObject({ x, y, w, h })
  expect(ALL.map((friend) => layer(easel, DOLL, friend).k)).toEqual(['pick-friend', 'pick-friend-whale', 'pick-friend-turtle', ...Array(3).fill('pick-friend-mine~7')])
  expect(layer(easel, '안내 띠')).toMatchObject({ k: 'xband-easel', txt: '내가 그려 / 볼까요!' })
})

test('고른 뒤의 안내 띠에는 정한 친구의 이름을 텍스트로 쓴다. 띠의 가운데는 이름이 길어도 그대로다', () => {
  const bands = ALL.map((friend) => layer(after, '안내 띠', friend))
  expect(bands.map(({ say }) => (typeof say === 'object' ? say.lines : say))).toEqual(['콩이랑', '퐁이랑', '토토랑', '내 친구랑', '초록이랑', '별님이랑'].map((name) => [name, '갈까요?']))
  // 네 글자면 두 글자 이름보다 한 글자만큼 넓다
  expect(bands.map(({ w }) => w)).toEqual([280, 280, 280, 313, 306, 306])
  expect(bands[3].txt).toBe('내 친구랑 / 갈까요?')
  for (const { k, x, w, say } of bands) expect([k, x + w / 2, say]).toEqual(['say-strip', 601, expect.objectContaining({ at: w / 2 })])
  expect(layer(before, '안내 띠')).toEqual(layer('714:15973', '안내 띠'))
})
