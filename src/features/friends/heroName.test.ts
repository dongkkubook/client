import { afterEach, expect, test, vi } from 'vitest'
import { ApiError } from '../../api/request'
import { hearStart } from '../../api/storyClient'
import { screenData } from '../../app/screenData'
import { FRIEND_PAPER, HERO_PAPER, PLACE_SCREENS } from '../../figma/ids'
import { nameSize } from '../../screen-player/say'
import type { Action } from '../../screen-player/types'
import { HELLO_SPOT, withFriendArt } from './draw'
import { helloOf, nameIn, withHeroName } from './heroName'
import { createHeroNaming } from './heroNaming'
import { FRIEND_DRAW } from '../drawing'
import { friendScreen, HOME_FRIENDS, withFriend } from './picks'
import { SWAP } from './swap'

vi.mock('../../api/storyClient', () => ({ hearStart: vi.fn() }))
afterEach(() => { vi.mocked(hearStart).mockReset() })

const { screens, flow } = screenData
const { hello, turn, talking, named } = HERO_PAPER
const goals = (a: Action[]): string[] => a.flatMap((x) => ('go' in x ? [x.go] : 'toggle' in x ? [x.toggle] : 'if' in x ? x.if.flatMap((branch) => goals(branch.a)) : []))
const links = (id: string) => Object.fromEntries(flow.screens[id].hots.filter((hot) => !hot.self).map(({ n, on }) => [n, on.flatMap(({ a }) => goals(a))]))
const said = (id: string, name?: string, again?: boolean) => withFriend(withHeroName(screens[id], name, again), HOME_FRIENDS[1]).layers.find((L) => L.say)

test('"다 그렸어!" 다음에 이름을 말하고, 말하던 것과 붙은 이름은 다시 할 수 있다', () => {
  expect([turn, talking, named].map((id) => screens[id].code)).toEqual(['SCR-60', 'SCR-60B', 'SCR-61'])
  for (const id of [turn, talking]) expect(screens[id].layers.filter((L) => /종이 틀|진행 별|주인공/.test(L.n))).toEqual([])
  expect(links(hello)['다 그렸어!']).toEqual([turn, named])
  expect(links(turn)).toEqual({ 뒤로: [hello], '큰 마이크': [talking], 음악: ['music'] })
  expect(links(talking)).toEqual({ 뒤로: [hello], '다 했어요!': [named], 음악: ['music'] })
  expect(links(named)).toEqual({ 뒤로: [hello], '바꿀래!': [turn], '좋아!': [PLACE_SCREENS[0]], 음악: ['music'] })
})

test('내 친구에서 그린 친구도 같은 차례로 이름을 짓고, "좋아!"는 빈 액자나 바꿀 친구 고르기로 간다', () => {
  const mine = FRIEND_PAPER
  expect(links(mine.hello)).toMatchObject({ '다 그렸어!': [mine.turn, mine.named], '더 그릴래!': [FRIEND_DRAW.drawn] })
  expect(links(mine.turn)).toMatchObject({ 뒤로: [mine.hello], '큰 마이크': [mine.talking] })
  expect(links(mine.talking)).toMatchObject({ 뒤로: [mine.hello], '다 했어요!': [mine.named] })
  expect(links(mine.named)).toMatchObject({ 뒤로: [mine.hello], '바꿀래!': [mine.turn], '좋아!': [friendScreen(2, 1), friendScreen(3, 2), SWAP] })
  for (const step of ['turn', 'talking', 'named'] as const) expect(screens[mine[step]].layers).toEqual(screens[HERO_PAPER[step]].layers)
})

test('그림은 모두 파일이 있고, 누를 곳은 모두 있는 층에 놓인다', () => {
  const files = Object.keys(import.meta.glob('/public/assets/kid/layers/*.webp')).map((path) => path.split('/').at(-1))
  for (const id of [turn, talking, named]) {
    for (const { k } of screens[id].layers) if (k) expect(files, k).toContain(`${k.replace(/x$/, '')}.webp`)
    for (const hot of flow.screens[id].hots) if (!hot.self) expect(screens[id].layers.map((L) => L.id), hot.n).toContain(hot.layer)
  }
})

test('이름은 정한 친구가 묻고, 그 친구의 그림은 나오지 않는다. 그린 주인공은 이름이 붙으면 왼쪽으로 가며 작아진다', () => {
  expect(said(turn)).toMatchObject({ k: 'say-bubble-mine', say: { name: '퐁이', lines: ['친구 이름이 뭐예요?', '말해 봐요!'] } })
  expect(said(turn, '', true)).toMatchObject({ say: { lines: ['또 듣고 싶어요!', '이름이 뭐예요?'] } })
  const [cx, cy, w, h] = HELLO_SPOT
  const art = { n: 4, box: [cx - w / 2, cy - h / 2, w, h], light: 'friend-light-green' }
  const [before, after] = [talking, named].map((id) => withFriendArt(screens[id], art).layers.find((L) => L.k === 'friend-art~4')!)
  expect(before).toMatchObject({ x: 393, w: 408 })
  expect([after.x + after.w / 2, Math.round(after.w)]).toEqual([411, 357])
  expect(withFriendArt(screens[named], art).layers.filter((L) => L.k === art.light)).toHaveLength(1)
})

test('받침이 있으면 "이야!", 없으면 "야!"를 붙이고, 이름이 길면 "야!"를 내려쓰며 작아진다', () => {
  const shown = (name: string) => {
    const [, strong, ...rest] = helloOf(name)
    return [[strong, ...rest], nameSize(strong, !!rest.length)]
  }
  expect(['초코', '콩', '초록', '무지개', '반짝이공주님', '가나다라마바사아'].map(shown)).toEqual([[['초코야!'], 84], [['콩이야!'], 84], [['초록이야!'], 68], [['무지개야!'], 68], [['반짝이공주님', '이야!'], 44], [['가나다라마바사아', '야!'], 38]])
  expect(said(named, '초록')).toMatchObject({ say: { lines: ['안녕! 나는', '초록이야!'] } })
})

test('말로 바꿀 수 없으면 "바꿀래!"만 빠지고 "좋아!"의 자리는 그대로다', () => {
  const { layers } = screens[named]
  expect(withHeroName(screens[named], '', false, false).layers).toEqual(layers.filter(({ n }) => n !== '바꿀래!'))
  expect(withHeroName(screens[named], '초록').layers).toHaveLength(layers.length)
})

test('알아들은 말이 여덟 글자를 넘으면 마지막 낱말만 쓰고, 그것도 넘으면 못 알아들은 것이다', () => {
  expect(['초코!', ' 반짝이 공주 ', '우리 집 강아지 초코', '아주아주아주아주긴이름', ''].map(nameIn)).toEqual(['초코', '반짝이 공주', '초코', undefined, undefined])
})

const sound = async () => new Blob(['소리'])
/** 말하기를 차례로 하고, 그때마다 붙은 이름과 간 화면을 적는다 */
async function talk(turns: { hear?: string | null | Error; silent?: boolean }[], child = '아이') {
  const news: unknown[] = []
  const naming = createHeroNaming({ child: () => child, record: sound, keep: (name) => news.push(name ?? '색'), go: (step) => { news.push(HERO_PAPER[step]); naming.cancel(); naming.entered(HERO_PAPER[step]) } })
  for (const { hear, silent = false } of turns) {
    if (hear instanceof Error) vi.mocked(hearStart).mockRejectedValueOnce(hear)
    else if (hear !== undefined) vi.mocked(hearStart).mockResolvedValueOnce(hear)
    await naming.listen(silent)
  }
  return [news, vi.mocked(hearStart).mock.calls.length, naming.again()]
}

test('서버가 알아들은 이름을 붙인다', async () => {
  expect(await talk([{ hear: '초코' }])).toEqual([['초코', named], 1, false])
})

test('말이 없거나 못 알아들으면 한 번만 다시 묻고, 또 안 되면 색 이름을 붙인다', async () => {
  const quiet = new ApiError('NO_SPEECH', 422)
  for (const [one, asked] of [[{ hear: null }, 1], [{ hear: quiet }, 1], [{ silent: true }, 0]] as const) {
    vi.mocked(hearStart).mockClear()
    expect(await talk([one])).toEqual([[turn], asked, true])
    vi.mocked(hearStart).mockClear()
    expect(await talk([one, one])).toEqual([[turn, '색', named], asked * 2, false])
  }
  vi.mocked(hearStart).mockClear()
  expect(await talk([{ hear: null }, { hear: '초코' }])).toEqual([[turn, '초코', named], 2, false])
})

test('말한 뒤에 로그인, 동의, 인터넷이 안 되는 것을 알면 다시 묻지 않고 색 이름을 붙인다', async () => {
  for (const code of ['CONSENT_REQUIRED', 'LOGIN_REQUIRED', 'NETWORK_ERROR', 'TIMEOUT', 'STT_UNAVAILABLE']) expect((await talk([{ hear: new ApiError(code) }]))[0], code).toEqual(['색', named])
  vi.mocked(hearStart).mockClear()
  expect(await talk([{}], '')).toEqual([['색', named], 0, false])
})

test('기다리는 사이에 화면을 떠나면 늦게 온 이름을 쓰지 않고, 거듭 눌러도 한 번만 묻는다', async () => {
  let answer!: (name: string) => void
  vi.mocked(hearStart).mockImplementation(() => new Promise((resolve) => { answer = resolve }))
  const [keep, go] = [vi.fn(), vi.fn()]
  const naming = createHeroNaming({ child: () => '아이', record: sound, keep, go })
  const heard = naming.listen(false)
  void naming.listen(false)
  await vi.waitFor(() => expect(hearStart).toHaveBeenCalledTimes(1))
  naming.cancel()
  answer('초코')
  await heard
  expect([keep.mock.calls, go.mock.calls]).toEqual([[], []])
  // 이름을 붙이고 화면이 바뀌기 전에 눌러도 다시 보내거나 이름을 바꾸지 않는다
  vi.mocked(hearStart).mockReset().mockResolvedValue('초코')
  await naming.listen(false)
  await naming.listen(false)
  expect([vi.mocked(hearStart).mock.calls.length, keep.mock.calls, go.mock.calls]).toEqual([1, [['초코']], [['named']]])
})
