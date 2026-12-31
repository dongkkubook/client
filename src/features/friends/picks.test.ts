import { isFriend } from '../../screen-player/kind'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { setFriendPick, useSession } from '../../stores/session'
import { createGuide, initialGuideState, type GuideHost, type GuideState } from '../../screen-player/guide'
import { freshState, usePlay } from '../../app/store'
import { FRIEND_PAPER, PLACE_ARRIVE } from '../../figma/ids'
import { HOME } from '../home/home'
import { DRAWN_SPOTS } from './draw'
import { FRIEND_DRAW } from '../drawing/screens'
import { demoFriends, drawnId, firstFriends, FRIEND_COUNT, FRIEND_PICK, friendIds, friendOf, FRIENDS, friendScreen, friendVars, GUIDES, HOME_FRIENDS, homeFriend, labelOf, lineUp, NEW_FRIEND, PLAIN_PAPER, TALK_PAPER, withFaces, withFriend, NEW_NAME, friendsOf } from './picks'
import { withLive, type Telling } from '../story/live'
import type { Layer, Say } from '../../screen-player/types'
import { screenData } from '../../app/screenData'

const { screens, flow } = screenData
const [LEFT, MIDDLE, RIGHT] = [0, 1, 2]
const layer = (id: string, name: string) => screens[id].layers.find((L) => L.n.startsWith(name))!
const friends = (id: string) => screens[id].layers.filter(isFriend)
const sayOf = (L: Layer) => L.say as Say
const middleX = (L: Layer) => L.x + L.w / 2

let state: GuideState
let guide: ReturnType<typeof createGuide>
let toast: ReturnType<typeof vi.fn<GuideHost['toast']>>
let settled: ReturnType<typeof vi.fn<GuideHost['settled']>>
function home(count: number) {
  state = initialGuideState(flow)
  Object.assign(state.vars, friendVars(firstFriends(count)))
  toast = vi.fn()
  settled = vi.fn()
  const host = { show: () => 0, joins: (id: string) => id !== HOME && state.cur !== HOME, appears: () => null, arrive() {}, settled, pressed() {}, ready: () => true, prepare: async () => {}, toast, toggle() {}, open() {} }
  guide = createGuide({ screens, flow, host, store: { get: () => state, set: (part) => { state = { ...state, ...part } } } })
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
  usePlay.setState({ vars: initialGuideState(flow).vars })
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

test('고른 친구를 누르면 화면이 그대로이고, "친구 그릴래!"를 누르면 빈 도화지로 간다', () => {
  for (const count of [1, 2, 3]) {
    const tap = home(count)
    tap('액자')
    tap('콩이')
    expect(state.cur).toBe(friendScreen(count))
    tap('친구 그릴래!')
    expect(state.cur, `${count}명`).toBe(FRIEND_DRAW.blank)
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

test('어느 화면에서나 정한 친구가 이름표를 달고 말한다. 종이만 그림이고 이름과 말은 텍스트다', () => {
  const files = Object.keys(import.meta.glob('/public/assets/kid/layers/*.webp')).map((path) => path.split('/').at(-1))
  const talks = (def: (typeof screens)[string]) => def.layers.filter((L) => L.n.endsWith('내레이션') || /^(draw-friend|pebdf4a0a86|pick-friend)/.test(L.k ?? '')).map((L) => L.k!)
  const telling = Object.values(screens).filter((def) => talks(def).length)
  expect(new Set(telling.flatMap(talks))).toEqual(new Set([...GUIDES, PLAIN_PAPER, TALK_PAPER]))
  for (const def of telling) {
    for (const friend of HOME_FRIENDS) {
      const keys = talks(withFriend(def, friend))
      expect(keys).toEqual(talks(def).map((k) => (friend.key && k !== PLAIN_PAPER ? `${k}-${friend.key}` : k)))
      for (const k of keys) expect(files).toContain(`${k}.webp`)
    }
    for (const L of withFriend(def, friendOf(drawnId(3))).layers.filter((one) => one.k?.endsWith('~3'))) expect(DRAWN_SPOTS[L.k!.split('~')[0]], L.k).toBeDefined()
    for (const friend of [...HOME_FRIENDS, friendOf(drawnId(3))]) {
      for (const L of withFriend(def, friend).layers.filter((one) => one.k?.startsWith(TALK_PAPER))) {
        expect([L.w, L.h, sayOf(L).name]).toEqual([756, 241, friend.name])
        expect(sayOf(L).lines.length, L.txt).toBeGreaterThan(1)
        expect([...sayOf(L).lines, '콩이'].join(' / ')).toBe(L.txt!.endsWith(' / 콩이') ? L.txt : `${L.txt} / 콩이`)
      }
    }
  }
})

test('서버가 만든 글도 정한 친구가 이름표를 달고 말한다', () => {
  const now = { scene: { scene_no: 1, lines: ['숲에 왔어요'], background: {} }, page: 0, again: false, stars: 0, asks: 0, book: [] } as unknown as Telling
  const told = (id: string) => withLive(withFriend(screens['685:19973'], friendOf(id)), now).layers.find((L) => L.say)!
  expect(told(drawnId(3))).toMatchObject({ k: 'say-bubble-mine~3', say: { name: '내 친구', lines: ['숲에 왔어요'] } })
  expect(told('toto')).toMatchObject({ k: 'say-bubble-turtle', say: { name: '토토', lines: ['숲에 왔어요'] } })
})

test('개발할 때만 주소로 친구 수를 바꾸고, 정한 친구는 아이 모드를 나갔다 와도 남는다', () => {
  expect(demoFriends('?friends=1', true)).toBe(1)
  expect(demoFriends('?friends=1', false)).toBe(FRIENDS)
  for (const wrong of ['', '?friends=0', '?friends=4', '?friends=a']) expect(demoFriends(wrong, true), wrong).toBe(FRIENDS)

  usePlay.setState(({ vars }) => ({ vars: { ...vars, [FRIEND_PICK]: 'pung' } }))
  expect(freshState().vars).toMatchObject({ [FRIEND_COUNT]: FRIENDS, [FRIEND_PICK]: 'pung' })
})

test('정한 친구는 아이마다 따로 남고, 로그아웃이나 탈퇴로 세션을 비우면 모두 사라진다', () => {
  const enter = (id: string) => {
    useSession.setState({ profile: { id } })
    usePlay.setState(freshState())
    return homeFriend(usePlay.getState().vars).name
  }
  const pick = (id: string) => usePlay.setState(({ vars }) => ({ vars: { ...vars, [FRIEND_PICK]: id } }))

  expect(enter('a')).toBe('콩이')
  pick('pung')
  expect(enter('b')).toBe('콩이')
  pick('kong')
  expect(enter('a')).toBe('퐁이')
  expect(enter('b')).toBe('콩이')

  useSession.setState(useSession.getInitialState())
  expect(enter('a')).toBe('콩이')
  expect(enter('b')).toBe('콩이')
})

test('그린 친구는 빈 액자에 들어가 바로 정한 친구가 된다. 다른 친구를 골랐다가 다시 고를 수도 있다', () => {
  for (const count of [1, 2]) {
    const tap = home(count)
    state.vars[NEW_FRIEND] = drawnId(7)
    guide.go(FRIEND_PAPER.named)
    tap('좋아!')
    expect(state).toMatchObject({ cur: friendScreen(count + 1, count), vars: { [FRIEND_PICK]: 'mine~7' } })
    expect(friendIds(state.vars)).toEqual([...firstFriends(count), 'mine~7'])
    expect(homeFriend(state.vars)).toMatchObject({ name: '내 친구', key: 'mine~7' })
    tap('콩이')
    tap('좋아!')
    expect(homeFriend(state.vars).name).toBe('콩이')
    tap('액자')
    expect(state.cur).toBe(friendScreen(count + 1))
  }
})

test('그린 친구의 액자에는 아이 그림이 걸리고 이름을 알 때만 이름표가 있다. 고르면 커지고, 다른 친구의 액자는 그대로다', () => {
  const vars = friendVars(['kong', drawnId(3), 'toto'])
  const [chosen, other] = [friendScreen(3, MIDDLE), friendScreen(3)].map((id) => withFaces(screens[id], vars).layers)
  const face = (layers: Layer[]) => layers.filter((L) => L.k === 'friend-face~3')
  expect([face(chosen).length, face(other).length]).toEqual([1, 1])
  expect(face(chosen)[0].w).toBeGreaterThan(face(other)[0].w)
  expect(middleX(face(other)[0])).toBeCloseTo(middleX(screens[friendScreen(3)].layers.filter((L) => L.n === '나무 액자')[MIDDLE]), 0)
  expect(other.filter((L) => L.n === '이름표').map((L) => L.txt)).toEqual(['콩이', '토토'])
  expect(other.filter(isFriend)).toHaveLength(3)
  expect([labelOf('고른 친구 / 퐁이', vars), labelOf('친구 / 토토', vars)]).toEqual(['고른 친구 / 가운데 내 친구', '친구 / 토토'])
  const named = friendVars(['kong', drawnId(3), 'toto'], ['', '초록이'])
  expect(withFaces(screens[friendScreen(3)], named).layers.filter((L) => L.n === '이름표').map((L) => L.txt)).toEqual(['콩이', '초록이', '토토'])
  expect(labelOf('친구 / 퐁이', named)).toBe('친구 / 가운데 초록이')
  expect([labelOf('새 친구', { ...named, [NEW_NAME]: '초코' }), labelOf('새 친구', named)]).toEqual(['새 친구 / 초코', '새 친구'])
  const plain = screens[friendScreen(3)]
  expect(withFaces(plain, friendVars(firstFriends(3)))).toBe(plain)
})

test('그린 친구의 그림은 아이마다 따로 남고, 액자에서 빠지거나 아이를 지우면 함께 사라진다', () => {
  const enter = (id: string) => {
    useSession.setState({ profile: { id } })
    usePlay.setState(freshState())
    const { vars, drawings } = usePlay.getState()
    return [friendIds(vars), [...drawings.keys()]]
  }
  const hang = (...ids: string[]) => usePlay.setState(({ vars }) => ({ vars: { ...vars, ...friendVars(ids) }, drawings: new Map(['mine~1', 'mine~2'].map((one) => [one, [{ type: 'clear' }]])) }))
  expect(enter('a')).toEqual([firstFriends(FRIENDS), []])
  hang('kong', 'pung', 'mine~1')
  expect(enter('b')).toEqual([firstFriends(FRIENDS), []])
  expect(enter('a')).toEqual([['kong', 'pung', 'mine~1'], ['mine~1']])
  usePlay.setState(({ vars }) => ({ vars: { ...vars, ...friendVars(['kong', 'mine~1', 'toto'], ['', '초록이']) } }))
  enter('b')
  enter('a')
  expect(friendsOf(usePlay.getState().vars).map(({ name }) => name)).toEqual(['콩이', '초록이', '토토'])
  hang('kong', 'pung', 'mine~2')
  expect(enter('a')[1]).toEqual(['mine~2'])
  setFriendPick('a', null)
  expect(enter('a')).toEqual([firstFriends(FRIENDS), []])
  hang('mine~1', 'pung', 'toto')
  useSession.setState(useSession.getInitialState())
  expect(enter('a')).toEqual([firstFriends(FRIENDS), []])
})

test('말풍선은 어느 자리에서나 체크 위에 떠 있고, 말꼬리는 자리에 따라 왼쪽, 가운데, 오른쪽에 있다', () => {
  for (const now of [0, 1, 2]) {
    const { layers } = screenData.screens[friendScreen(3, 0, now)]
    const bubble = layers.find((L) => L.n.startsWith('친구의 말풍선'))!
    const check = layers.find((L) => L.n.startsWith('고름 표시'))!
    // 종이의 아래 4분의 1쯤은 가는 말꼬리다
    expect(bubble.y + bubble.h * 0.66).toBeLessThan(check.y)
    expect(bubble.k).toBe(['say-friend-left', 'say-friend-mid', 'say-friend'][now])
  }
})

test('도착한 무대에는 직접 그린 주인공이 서고, 아래 말풍선에서는 정한 친구가 말한다', () => {
  const { layers } = withFriend(screens[PLACE_ARRIVE], friendOf('pung'), friendOf(drawnId(3), '파랑이'))
  expect(layers.find((L) => L.n === '안내 친구 내레이션')).toMatchObject({ k: `${TALK_PAPER}-whale`, say: { name: '퐁이' } })
  const hero = { ...layers[0], n: '주인공 / 도착한 친구', k: 'pebdf4a0a86' }
  expect(withFriend({ ...screens[PLACE_ARRIVE], layers: [hero] }, friendOf('pung'), friendOf(drawnId(3))).layers[0].k).toBe('pebdf4a0a86-mine~3')
})
