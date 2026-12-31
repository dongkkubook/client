import { existsSync } from 'node:fs'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { screenData } from '../../app/screenData'
import { PLACE_ARRIVE, PLACE_ASK, PLACE_SCREENS, SCREEN } from '../../figma/ids'
import { createGuide, initialGuideState, type GuideHost } from '../../screen-player/guide'
import type { Desk } from '../../screen-player/part'
import type { View } from '../../screen-player/view'
import { tint } from './floor'
import { createPlacesPart } from './part'
import { askAt, PLACES, startAt, withPlaces } from './places'

const { screens, flow } = screenData
const [FIRST, LAST] = [PLACE_SCREENS[0], PLACE_SCREENS.at(-1)!]
const signOf = (id: string, order = PLACES) => withPlaces(screens[id], order).layers.find((L) => L.id === 'place-sign')!.txt

beforeEach(() => vi.useFakeTimers())
afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks() })

const play = () => {
  let state = initialGuideState(flow)
  const toast = vi.fn()
  const host = { show: () => 0, joins: () => true, appears: () => null, arrive() {}, settled() {}, pressed() {}, ready: () => true, prepare: async () => {}, toast, toggle() {}, open() {} } as unknown as GuideHost
  const guide = createGuide({ screens, flow, host, store: { get: () => state, set: (part) => { state = { ...state, ...part } } } })
  guide.go(FIRST)
  return {
    toast,
    at: () => state.cur,
    hots: () => state.hots.map(({ name }) => name),
    tap(name: string) {
      vi.advanceTimersByTime(2000)
      guide.tap(state.hots.find((hot) => hot.name === name)!.index)
      vi.advanceTimersByTime(300)
    },
  }
}

test('일곱 장이 양쪽으로 빙 이어진다. 맨 끝 빈 종이에서 오른쪽은 처음 장소, 처음 장소에서 왼쪽은 빈 종이다', () => {
  const { at, tap } = play()
  const seen = PLACE_SCREENS.map(() => { const id = at()!; tap('다음 장소'); return id })
  expect(seen).toEqual(PLACE_SCREENS)
  expect(at()).toBe(FIRST)
  tap('앞 장소')
  expect(at()).toBe(LAST)
  tap('앞 장소')
  expect(at()).toBe(PLACE_SCREENS.at(-2))
})

test('장소의 "가자!"는 그 무대에 도착하고, 거기서는 홈으로 간다. 빈 종이의 "가자!"는 말할지 그릴지 묻고, 뒤로는 빈 종이다', () => {
  const arrived = play()
  arrived.tap('가자!')
  expect([arrived.at(), arrived.hots()]).toEqual([PLACE_ARRIVE, ['홈', '음악']])
  arrived.tap('홈')
  expect(arrived.at()).toBe(SCREEN.home)
  const { at, hots, tap, toast } = play()
  tap('앞 장소')
  tap('가자!')
  expect([at(), hots()]).toEqual([PLACE_ASK, ['뒤로', '말할래!', '그릴래!', '음악']])
  tap('말할래!')
  tap('그릴래!')
  expect([at(), toast.mock.calls.length]).toEqual([PLACE_ASK, 2])
  tap('뒤로')
  expect(at()).toBe(LAST)
  tap('홈')
  expect(at()).toBe(SCREEN.home)
})

test('양옆의 문을 누르면 그쪽으로 넘어간다', () => {
  const { at, tap } = play()
  tap('오른쪽 문')
  expect(at()).toBe(PLACE_SCREENS[1])
  tap('왼쪽 문')
  tap('왼쪽 문')
  expect(at()).toBe(LAST)
  tap('오른쪽 문')
  expect(at()).toBe(FIRST)
})

test('가운데 문을 눌러도 "가자!"와 같다. 문 앞의 주인공을 누르면 떠나지 않는다', () => {
  const arrived = play()
  arrived.tap('주인공 / 함께 갈 친구')
  expect(arrived.at()).toBe(FIRST)
  arrived.tap('가운데 문')
  expect(arrived.at()).toBe(PLACE_ARRIVE)
  const { at, tap } = play()
  tap('앞 장소')
  tap('가운데 문')
  expect(at()).toBe(PLACE_ASK)
})

test('가운데 문을 누르면 그 장소의 문이 튀어 오르고 주인공이 뛴다', () => {
  vi.spyOn(Math, 'random').mockReturnValue(0)
  const doc = withPlaces(screens[FIRST], PLACES)
  const items = doc.layers.map((L) => ({ L, g: document.createElement('div'), i: Object.assign(document.createElement('div'), { animate: vi.fn() }) }))
  const view = { items, find: (id: string) => items.find(({ L }) => L.id === id) } as unknown as View
  const move = vi.fn()
  const part = createPlacesPart({ view: () => view } as unknown as Desk, { move, speak: vi.fn() })
  part.attach(view, FIRST, false)
  move.mockClear()
  part.press(flow.screens[FIRST].hots.find(({ id }) => id === 'place-door')!)
  expect(items.filter(({ i }) => i.animate.mock.calls.length).map(({ L }) => L.id)).toEqual(['문 / forest'])
  expect(move.mock.calls.map(([, , how]) => how)).toEqual(['hop'])
})

test('어디서 시작해도 여섯 곳이 한 번씩 나오고 빈 종이가 맨 끝이다', () => {
  for (let n = 0; n < PLACES.length; n++) {
    const names = PLACE_SCREENS.map((id) => signOf(id, startAt(n)))
    expect(names[0]).toBe(PLACES[n].name)
    expect(names.at(-1)).toBe('내 마음대로!')
    expect(new Set(names).size).toBe(7)
  }
  expect(askAt(FIRST, startAt(3))).toBe('바닷가! 여기 갈까요?')
  expect(askAt(LAST, PLACES)).toBe('내 마음대로 갈까요?')
})

test('넘기면 옆에 보이던 문이 가운데로 오고, 층 이름은 겹치지 않고, 그림 파일은 모두 있다', () => {
  const gate = (id: string, key: string) => withPlaces(screens[id], PLACES).layers.find((L) => L.id === `문 / ${key}`)!
  for (const [slot, id] of [...PLACE_SCREENS, PLACE_ASK].entries()) {
    const { layers } = withPlaces(screens[id], PLACES)
    expect(new Set(layers.map((L) => L.n)).size).toBe(layers.length)
    // 말풍선 종이의 이름표와 말, 주인공 그림은 정한 친구에 맞춰 app이 바꾼다
    for (const { k } of layers) if (k) expect(existsSync(`public/assets/kid/layers/${k.split('~')[0]}.webp`), k).toBe(true)
    // 이어 그리는 장면이라 맨 앞 층이 모두 같다
    expect(screens[id].layers[0].k).toBe('place-sky')
    const spot = slot < PLACES.length - 1 && [gate(id, PLACES[slot + 1].key), gate(PLACE_SCREENS[slot + 1], PLACES[slot + 1].key)]
    if (spot) expect([spot[0].x > 900, spot[1].x, spot[0].w < spot[1].w]).toEqual([true, PLACES[slot + 1].gate[0], true])
  }
})

test('먼 배경은 장소마다 다르고, 나오지 않는 것은 바닥 뒤나 화면 위로 물러난다', () => {
  const seen = (key: string) => withPlaces(screens[PLACE_SCREENS[PLACES.findIndex((one) => one.key === key)]], PLACES).layers
    .slice(1, 18).filter(({ y, h }) => y < 454 && y + h > 0).map(({ n }) => n)
  expect(['forest', 'flower', 'village', 'beach', 'snow', 'space'].map(seen)).toEqual([['나무숲', '구름 2', '나뭇잎'], ['무지개 언덕', '구름 2', '나비'], ['풍차 언덕', '구름 2', '열기구'], ['바다', '구름 2', '해'], ['눈 산', '눈송이 1', '눈송이 2'], ['밤 언덕', '지구', '별']])
})

test('들어올 때마다 처음 장소를 다시 고른다. 넘기는 동안과 빈 종이에서 묻는 동안에는 그대로다', () => {
  const random = vi.spyOn(Math, 'random').mockReturnValue(0.5)
  const part = createPlacesPart({ view: () => null } as unknown as Desk, { move: vi.fn(), speak: vi.fn() })
  const first = () => part.dress(screens[FIRST]).layers.find((L) => L.id === 'place-sign')!.txt
  expect(first()).toBe('바닷가')
  random.mockReturnValue(0)
  part.enter(PLACE_SCREENS[1], FIRST)
  part.enter(PLACE_ASK, LAST)
  expect(first()).toBe('바닷가')
  part.enter(SCREEN.home, FIRST)
  expect(first()).toBe('숲')
})

test('도착한 무대와 말은 "가자!"를 누른 장소의 것이고, 다음에 들어올 때는 처음 장소를 다시 고른다', () => {
  const random = vi.spyOn(Math, 'random').mockReturnValue(0)
  const view = { items: [], find: () => ({ g: { style: {} } }) } as unknown as View
  const part = createPlacesPart({ view: () => null } as unknown as Desk, { move: vi.fn(), speak: vi.fn() })
  const came = PLACES.map((_, slot) => {
    part.enter(PLACE_SCREENS[slot], null)
    part.attach(view, PLACE_SCREENS[slot], false)
    part.enter(PLACE_ARRIVE, PLACE_SCREENS[slot])
    const { layers } = part.dress(screens[PLACE_ARRIVE])
    part.enter(SCREEN.home, PLACE_ARRIVE)
    return [layers[0].k, layers.find(({ n }) => n === '안내 친구 내레이션')!.txt]
  })
  expect(came).toEqual([
    ['stage-forest~forest', '우리는 숲에 / 도착했어요!'],
    ['stage-flower~flower_field', '우리는 꽃밭에 / 도착했어요!'],
    ['story-v-sky~place_village', '우리는 마을에 / 도착했어요!'],
    ['stage-beach~place_beach', '우리는 바닷가에 / 도착했어요!'],
    ['stage-snow~place_snow', '우리는 눈 나라에 / 도착했어요!'],
    ['stage-space~place_space', '우리는 우주에 / 도착했어요!'],
  ])
  random.mockReturnValue(0.5)
  part.enter(PLACE_SCREENS[0], null)
  part.enter(PLACE_ARRIVE, PLACE_SCREENS[0])
  part.enter(SCREEN.home, PLACE_ARRIVE)
  expect(part.dress(screens[FIRST]).layers.find((L) => L.id === 'place-sign')!.txt).toBe('바닷가')
})

test('"골라줘!"는 한 바퀴 넘게 돌다가 다른 장소에서 멈춰 한 번 묻는다. 도는 동안 바닥은 그대로이고, 화면을 보고 있지 않으면 묻지 않고, 홈으로 가면 그만 돈다', () => {
  const random = vi.spyOn(Math, 'random').mockReturnValue(0)
  const speak = vi.fn()
  const view = { items: [], find: () => ({ g: { style: {} } }) } as unknown as View
  const seen: string[] = []
  const go = (id: string) => {
    part.enter(id, seen.at(-1) ?? null)
    seen.push(id)
    part.attach(view, id, true)
  }
  const part = createPlacesPart({ view: () => null, go } as unknown as Desk, { move: vi.fn(), speak })
  const hot = (id: string) => flow.screens[FIRST].hots.find((one) => one.id === id)!
  const floor = () => part.dress(screens[seen.at(-1)!]).layers.find((L) => L.id === 'place-floor')!.k
  go(FIRST)
  const before = floor()
  random.mockReturnValue(0.5)
  part.press(hot('place-pick'))
  vi.advanceTimersByTime(300)
  expect([floor(), part.shuts(hot('place-next')), part.shuts(hot('place-go'))]).toEqual([before, true, true])
  vi.advanceTimersByTime(5000)
  // 처음 장소를 뺀 다섯 곳 가운데 셋째이고, 그 앞에 한 바퀴를 돈다
  expect(seen).toEqual([FIRST, ...PLACE_SCREENS.slice(1), ...PLACE_SCREENS.slice(0, 4)])
  expect([floor() === before, part.shuts(hot('place-go')), speak.mock.calls.map(([text]) => text)]).toEqual([false, false, ['숲! 여기 갈까요?', '바닷가! 여기 갈까요?']])
  part.press(hot('place-pick'))
  part.pause(true)
  vi.advanceTimersByTime(5000)
  part.pause(false)
  expect([part.shuts(hot('place-go')), speak.mock.calls.length]).toEqual([false, 2])
  part.press(hot('place-pick'))
  part.press(flow.screens[FIRST].hots.find(({ n }) => n.startsWith('홈'))!)
  const { length } = seen
  vi.advanceTimersByTime(5000)
  expect(seen.length).toBe(length)
})

test('바닥은 그 장소의 색으로 칠한다: 풀밭은 풀밭 색, 길은 길 색, 앞면의 빈 곳은 골판지', () => {
  // 결의 밝기 0.75(191)가 색을 그대로 두는 값이다. 100줄 가운데 앞의 35줄이 풀밭이다
  const grain = new Uint8ClampedArray(400).fill(191)
  const cut = new Uint8ClampedArray(400)
  cut[5] = 255
  cut[6] = 128
  tint(grain, cut, { land: ['#102030', '#405060', '#708090'], way: ['#000000', '#a0b0c0', '#ffffff', '#ffffff'], front: ['#000000', '#ffffff'] })
  const near = (at: number, rgb: number[]) => rgb.forEach((v, i) => expect(Math.abs(grain[at * 4 + i] - v)).toBeLessThan(3))
  near(0, [0x10, 0x20, 0x30])
  near(1, [0xa0, 0xb0, 0xc0])
  near(99, [0xc9, 0x9a, 0x66])
})
