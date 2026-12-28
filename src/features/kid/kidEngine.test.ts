import { useSession } from '../../stores/session'
import { afterEach, expect, test, vi } from 'vitest'
import { endSession, sessionRevision, startSession } from '../../api/access'
import { kidData } from './data'
import { cloudNext, cloudOf } from './data/clouds'
import type { ShelfEntry } from './data/myBooks'
import { DRAW } from './data/drawScreens'
import { FIRST, PAGES, readingOf, SHELF } from './data/storyBook'
import { createKidEngine } from './kidEngine'
import { useKid } from './kidStore'
import { bindInput } from './layers/input'

vi.mock('./layers/input', async (original) => ({ ...(await original<typeof import('./layers/input')>()), bindInput: vi.fn(() => () => {}) }))
// 그림은 모두 받은 것으로 친다
vi.mock('./layers/images', async (original) => ({
  ...(await original<typeof import('./layers/images')>()),
  createImageCache: () => ({ take: () => document.createElement('img'), ready: () => true, ensure: async () => {}, keep() {}, clear() {} }),
}))

let end = () => {}
afterEach(() => {
  end()
  end = () => {}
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
  const engine = createKidEngine({ stage, views: stage.appendChild(document.createElement('div')), onOpenParentGate() {} })
  const { wins } = vi.mocked(bindInput).mock.lastCall![2]
  for (const id of [DRAW.confirm, DRAW.leave]) {
    const [stay, lose] = kidData.flow.screens[id].hots.map((hot) => hot.layer)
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
  const engine = createKidEngine({ stage, views: stage.appendChild(document.createElement('div')), onOpenParentGate() {} })
  end = engine.dispose
  engine.open(RIVER)
  await wait(0)
  const props = useKid.getState().stage!
  props[news]!()
  await wait(0)
  expect(useKid.getState().cur).toBe(RIVER)
  return props.scene
}

test('강을 다 건너면 책으로 간다. 건너는 동안에는 시간이 지나도 넘어가지 않는다', async () => {
  const scene = await sail('onReady')
  await wait(20000)
  expect(useKid.getState().cur).toBe(RIVER)
  for (let t = 0; t < 25; t += 0.1) scene.motion!.poseAt(t)
  await wait(0)
  expect(useKid.getState().cur).toBe(cloudNext(RIVER))
})

test('무대를 열지 못하면 강에 갇히지 않고 8초 뒤 책으로 간다', async () => {
  await sail('onError')
  await wait(7000)
  expect(useKid.getState().cur).toBe(RIVER)
  await wait(2000)
  expect(useKid.getState().cur).toBe(cloudNext(RIVER))
})

/** 책장을 연다 */
async function openShelf(entries: readonly ShelfEntry[], initial = SHELF) {
  vi.useFakeTimers()
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)
  Element.prototype.animate = vi.fn(() => ({ finish() {}, cancel() {}, finished: Promise.resolve() })) as unknown as Element['animate']
  const stage = document.body.appendChild(document.createElement('div'))
  const views = stage.appendChild(document.createElement('div'))
  const engine = createKidEngine({ stage, views, onOpenParentGate() {} })
  end = engine.dispose
  const guide = vi.mocked(bindInput).mock.lastCall![1]
  const cur = () => useKid.getState().cur
  const tap = async (name: string) => {
    const spot = useKid.getState().hots.filter((hot) => hot.name === name)
    expect(spot).toHaveLength(1)
    guide.tap(spot[0].index)
    await wait(800)
  }
  engine.setBooks(entries)
  engine.open(initial)
  await wait(800)
  return { cur, tap, views, books: () => views.querySelectorAll<HTMLButtonElement>('.kid-book') }
}

test('내 책장에서 꺼낸 책은 펼쳐져 읽히고, 끝까지 넘기면 꽂지 않고 책장으로 돌아온다', async () => {
  const { cur, tap, books } = await openShelf(['whale', 'flower'])
  books()[1].click()
  expect(useKid.getState().toast).toBe('이 책은 아직 펼칠 수 없어요')
  books()[0].click()
  // 꺼내는 동안에는 뒤로도 눌리지 않는다
  await tap('뒤로')
  expect(cur()).toBe(SHELF)
  await wait(4000)
  expect(cur()).toBe(FIRST)
  await wait(4000)
  await tap('다음 장 (귀퉁이)')
  await wait(4000)
  await tap('다음 장 (귀퉁이)')
  expect(cur()).toBe(SHELF)
  expect(books()).toHaveLength(2)
  await tap('뒤로')
  expect(cur()).not.toBe(SHELF)
})

test('서버의 책은 장면 수만큼 글과 그림을 바꿔 가며 넘기고, 앞 장으로도 돌아간다. 받지 못하면 책장에 머문다', async () => {
  const id = '00000000-0000-4000-8000-000000000001'
  const send = vi.fn<typeof fetch>().mockRejectedValueOnce(new TypeError('offline')).mockResolvedValueOnce(Response.json({
    id, title: '거북이의 강', my_drawings: [], credits: null,
    pages: [['하나.', 'forest'], ['둘.', 'river'], ['', 'river'], ['셋.', 'forest']].map(([line, prefab_key], i) => ({ scene_no: i + 1, lines: [line], background: { url: null, prefab_key } })),
  }))
  vi.stubGlobal('fetch', send)
  vi.stubEnv('VITE_API_BASE_URL', 'http://localhost:8000')
  startSession('synthetic', '팀 테스트')
  const { cur, tap, views, books } = await openShelf([{ id, title: '거북이의 강', date: '', cover: null, voiceId: null, classic: 'tortoise_hare' }])
  books()[0].click()
  await wait(5000)
  expect([cur(), useKid.getState().toast]).toEqual([SHELF, '인터넷 구름이 잠시 쉬고 있어요'])

  books()[0].click()
  await wait(5000)
  expect(String(send.mock.lastCall![0])).toBe(`http://localhost:8000/v1/stories/${id}/book`)
  const text = () => [...views.querySelectorAll('.say-book p')].at(-1)!.textContent
  const [first, second] = PAGES
  await wait(4000)
  expect([cur(), text()]).toEqual([first, '하나.'])
  await tap('다음 장 (귀퉁이)')
  expect([cur(), text()]).toEqual([readingOf(second), '둘.'])
  await wait(4000)
  await tap('다음 장 (귀퉁이)')
  expect([cur(), text()]).toEqual([readingOf(second), '셋.'])
  await wait(4000)
  await tap('앞 장 (귀퉁이)')
  expect([cur(), text()]).toEqual([second, '둘.'])
  await tap('앞 장 (귀퉁이)')
  expect([cur(), text()]).toEqual([first, '하나.'])
  await tap('다음 장 (귀퉁이)')
  await wait(4000)
  await tap('다음 장 (귀퉁이)')
  await wait(4000)
  await tap('다음 장 (귀퉁이)')
  expect(cur()).toBe(SHELF)
})

const child = '00000000-0000-4000-8000-000000000002'
const savedPages = Array.from({ length: 12 }, (_, i) => ({
  scene_no: i + 1, lines: [String(i + 1)], background: { prefab_key: 'forest', url: null },
})).reverse()

test('책을 다시 열 때마다 저장된 열두 장을 장면 번호 순으로 읽는다', async () => {
  const send = vi.fn(async () => Response.json({ pages: savedPages }))
  vi.stubGlobal('fetch', send)
  vi.stubEnv('VITE_API_BASE_URL', 'http://localhost:8000')
  startSession('synthetic', '팀 테스트')
  const { books, tap, views, cur } = await openShelf([{ id: child, title: '책', date: '', cover: null, voiceId: null, classic: 'red_hood' }])
  for (let read = 1; read <= 2; read++) {
    books()[0].click()
    await wait(5000)
    expect(send).toHaveBeenCalledTimes(read)
    for (let n = 1; n <= 12; n++) {
      await wait(4000)
      expect([...views.querySelectorAll('.say-book p')].at(-1)?.textContent).toBe(String(n))
      await tap('다음 장 (귀퉁이)')
    }
    expect(cur()).toBe(SHELF)
  }
})

test.each([['pung', true], ['kong', true], ['', false]] as const)('가자!에서 확정한 친구 %s 선택을 보낸다', async (pick, expected) => {
  const send = vi.fn<typeof fetch>().mockRejectedValue(new TypeError('offline'))
  vi.stubGlobal('fetch', send)
  vi.stubEnv('VITE_API_BASE_URL', 'http://localhost:8000')
  startSession('synthetic', '팀 테스트')
  const previous = useSession.getState()
  try {
    useSession.setState({ profile: { id: child }, friendPicks: new Map([[child, pick]]) })
    const { tap } = await openShelf([], '714:16246')
    await tap('가자!')
    expect(JSON.parse(String(send.mock.calls[0][1]?.body))).toMatchObject({ with_mascot: expected, classic_key: 'red_hood' })
  } finally {
    useSession.setState(previous)
  }
})

test('글이 한 장뿐인 저장 책은 한 번 넘기면 예시 장면 없이 책장에 돌아온다', async () => {
  vi.stubGlobal('fetch', async () => Response.json({ pages: [savedPages[11], { ...savedPages[10], lines: [] }] }))
  vi.stubEnv('VITE_API_BASE_URL', 'http://localhost:8000')
  startSession('synthetic', '팀 테스트')
  const { books, tap, cur } = await openShelf([{ id: child, title: '책', date: '', cover: null, voiceId: null, classic: 'red_hood' }])
  books()[0].click()
  await wait(9000)
  expect(cur()).toBe(PAGES[0])
  await tap('다음 장 (귀퉁이)')
  expect(cur()).toBe(SHELF)
})
