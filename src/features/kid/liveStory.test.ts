import { kidData } from './data'
import { withLive } from './data/live'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { ApiError } from '../../api/request'
import type { Scene, StoryClient } from '../../api/storyClient'
import { createSavedBook } from './savedBook'
import { BOOK_COVER, BOOK_SLOT, FIRST, PAGES, readingOf } from './data/storyBook'
import { HOME } from './layers/screens/home'
import { createLiveStory } from './liveStory'

const [START, EVENT, QUESTION] = ['685:19973', '685:19992', '685:20009']
const [ASK, TELL, CLOUD, OPEN, PLAY] = ['ask', 'tell', 'cloud', 'open', 'play'].map((step) => `${QUESTION}-${step}`)
const PICK = '714:16246'

const scene = (no: number, part: Partial<Scene> = {}): Scene => ({
  id: `scene-${no}`, scene_no: no, status: 'ready', question: null, lines: [`${no}번 이야기`], background: { url: null, prefab_key: 'forest' }, ...part,
})
const asked = (part: Partial<Scene> = {}) => scene(2, { status: 'waiting_input', lines: [], question: { text: '무엇을 담을까?', audio_url: null, recall_cutout_url: null, hints: [{ key: 'bread', keyword: '빵' }] }, ...part })
const outline = ['watch', 'participate', 'watch'] as const
const offline = () => new ApiError('NETWORK_ERROR')

let cur: string | null
let drawing: Blob | null
/** 서버에 있는 장면 */
let now: Scene | null
const toast = vi.fn()
const completed = vi.fn()
const client = { book: vi.fn(), start: vi.fn(), scene: vi.fn(), answer: vi.fn(), next: vi.fn() } satisfies Record<keyof StoryClient, unknown>
let live: ReturnType<typeof createLiveStory>

/** 길잡이처럼 물어보고, 갈 수 있으면 간다 */
const show = (id: string) => {
  live.entered(id, cur)
  cur = id
}
const move = async (to: string, tapped = true) => {
  const next = live.route(to, cur, tapped)
  if (next) show(next)
  await vi.advanceTimersByTimeAsync(0)
}
const story = () => ({ id: 'story', outline: [...outline], status: now ? 'in_progress' : 'completed', current_scene: now && { id: now.id, scene_no: now.scene_no, kind: 'watch', status: now.status } })

beforeEach(async () => {
  vi.useFakeTimers()
  vi.resetAllMocks()
  ;[cur, drawing, now] = [PICK, new Blob(['png']), scene(1)]
  client.start.mockImplementation(async () => story())
  client.next.mockImplementation(async () => story())
  client.scene.mockImplementation(async () => now)
  client.answer.mockImplementation(async () => 'accepted')
  live = createLiveStory({ child: () => 'child', withMascot: () => true, completed, cur: () => cur, go: show, toast, drawing: async () => drawing, begin: () => {} }, client as unknown as StoryClient)
})
afterEach(() => {
  live.dispose()
  vi.useRealTimers()
})

const toQuestion = async (part?: Partial<Scene>) => {
  await move(START)
  now = asked(part)
  await move(EVENT, false)
}

test('질문에 답하면 서버가 만든 장면이 나오고, 끝나면 책으로 간다', async () => {
  await toQuestion()
  expect([cur, live.now()?.scene.question?.text]).toEqual([ASK, '무엇을 담을까?'])
  drawing = new Blob(['png'])
  now = asked({ status: 'generating' })
  await move(CLOUD)
  expect(client.answer.mock.calls.map(([id, answer]) => [id, answer])).toEqual([['scene-2', { drawing }]])
  // 아직 만드는 중이면 구름에 머물고, 다 되면 저절로 간다
  await move(OPEN)
  expect([cur, toast.mock.lastCall]).toEqual([CLOUD, ['이야기를 만들고 있어요!']])
  now = scene(2, { question: asked().question, lines: ['가득 찼어요.', '친구 등장!'] })
  await vi.advanceTimersByTimeAsync(1000)
  expect(cur).toBe(OPEN)
  await move(PLAY, false)
  expect([cur, live.now()?.page, live.now()?.stars]).toEqual([TELL, 0, 1])
  await move(BOOK_COVER)
  expect([cur, live.now()?.page, client.next.mock.calls.length]).toEqual([TELL, 1, 1])
  now = null
  const pages = Array.from({ length: 12 }, (_, i) => ({ text: String(i + 1), river: false }))
  const saved = createSavedBook(toast)
  completed.mockImplementationOnce(saved.completed)
  client.book.mockResolvedValueOnce(pages)
  await move(BOOK_COVER)
  expect(cur).toBe(BOOK_COVER)
  expect(completed).toHaveBeenCalledWith(pages)
  let from = BOOK_COVER
  const turn = (target: string) => {
    from = saved.route(target, from)
    saved.entered(from)
  }
  saved.entered(from)
  turn(FIRST)
  for (let n = 1; n <= 12; n++) {
    expect(saved.now()?.text).toBe(String(n))
    turn(PAGES[n === 1 ? 0 : 1])
    turn(n === 1 ? readingOf(PAGES[1]) : BOOK_SLOT)
  }
  expect(from).toBe(BOOK_SLOT)
  turn('685:18918')
  turn(FIRST)
  expect(saved.now()?.text).toBe('1')
})

test('강이 나오는 질문은 강가에서 묻고 배로 건넌다', async () => {
  await toQuestion({ background: { url: null, prefab_key: 'river' } })
  expect(cur).toBe(QUESTION)
  now = scene(2, { background: { url: null, prefab_key: 'river' } })
  await move(CLOUD)
  await move(OPEN)
  await move(PLAY, false)
  expect(cur).toBe(PLAY)
})

test('답은 닿고 응답만 끊겼으면 같은 답을 다시 보내지 않는다', async () => {
  await toQuestion()
  client.answer.mockRejectedValueOnce(offline())
  now = scene(2)
  await move(CLOUD)
  expect(toast).toHaveBeenLastCalledWith('인터넷 구름이 잠시 쉬고 있어요')
  await vi.advanceTimersByTimeAsync(3000)
  await move(OPEN)
  expect([cur, client.answer.mock.calls.length]).toEqual([OPEN, 1])
})

test('답이 닿지 않았으면 다시 이어졌을 때 한 번 더 보낸다', async () => {
  await toQuestion()
  client.answer.mockRejectedValueOnce(offline()).mockImplementationOnce(async () => { now = scene(2); return 'accepted' })
  await move(CLOUD)
  await vi.advanceTimersByTimeAsync(3000)
  await move(OPEN)
  expect([cur, client.answer.mock.calls.length]).toEqual([OPEN, 2])
})

test('다시 물어보기를 받으면 질문으로 돌아가고, 다시 답할 수 있다', async () => {
  await toQuestion()
  client.answer.mockResolvedValueOnce('retry')
  await move(CLOUD)
  expect([cur, live.now()?.again]).toEqual([ASK, true])
  await move(CLOUD)
  expect([cur, client.answer.mock.calls.length]).toEqual([CLOUD, 2])
})

test('나가기 확인을 보는 동안에는 넘어가지 않고, 돌아오면 이어 간다', async () => {
  await toQuestion()
  now = asked({ status: 'generating' })
  await move(CLOUD)
  await move(OPEN)
  await move(`${CLOUD}-leave`)
  now = scene(2)
  await vi.advanceTimersByTimeAsync(1000)
  expect(cur).toBe(`${CLOUD}-leave`)
  await move(CLOUD)
  expect(cur).toBe(OPEN)
})

test('시작하지 못하면 고르던 화면에 남아 다시 누를 수 있고, 하던 이야기를 잃으면 홈으로 간다', async () => {
  client.start.mockRejectedValueOnce(offline())
  await move(START)
  expect([cur, toast.mock.lastCall]).toEqual([PICK, ['인터넷 구름이 잠시 쉬고 있어요']])
  await move(START)
  expect(cur).toBe(START)
  client.next.mockRejectedValueOnce(new ApiError('NOT_FOUND', 404))
  await move(EVENT, false)
  expect([cur, live.now()]).toEqual([HOME, null])
})

test('홈으로 떠나면 하던 요청을 그만둔다', async () => {
  await toQuestion()
  now = asked({ status: 'generating' })
  await move(CLOUD)
  const { length } = client.scene.mock.calls
  await move(HOME)
  await vi.advanceTimersByTimeAsync(5000)
  expect([cur, client.scene.mock.calls.length]).toEqual([HOME, length])
})

test('첫 장면의 그림을 받는 사이에 "가자!"를 또 눌러도 이야기를 두 번 시작하지 않는다', async () => {
  live.dispose()
  // 길잡이는 그림을 다 받을 때까지 앞 화면에 머문다
  live = createLiveStory({ child: () => 'child', withMascot: () => false, completed, cur: () => cur, go: (id) => { setTimeout(show, 300, id) }, toast, drawing: async () => drawing, begin: () => {} }, client as unknown as StoryClient)
  client.start.mockImplementation(() => new Promise((done) => { setTimeout(() => done(story()), 400) }))
  await move(START)
  await vi.advanceTimersByTimeAsync(500)
  await move(START)
  await vi.advanceTimersByTimeAsync(1000)
  expect(client.start).toHaveBeenCalledOnce()
  expect([cur, live.now()?.scene.lines]).toEqual([START, ['1번 이야기']])
  // 홈에 다녀오면 새 이야기다
  await move(HOME)
  cur = PICK
  await move(START)
  expect(client.start).toHaveBeenCalledTimes(2)
})

test('그림도 확인한 낱말도 없으면 첫 힌트를 보내지 않고 질문으로 돌아온다', async () => {
  await toQuestion()
  drawing = null
  await move(CLOUD)
  expect(client.answer).not.toHaveBeenCalled()
  expect(cur).toBe(ASK)
})

test.each(['무엇을 담을까?', '누가 도와줄까?'])('다시 물을 때 현재 질문을 표시한다 %s', async text => {
  await toQuestion({ question: { ...asked().question!, text } })
  client.answer.mockResolvedValueOnce('retry')
  await move(CLOUD)
  const screen = withLive(kidData.screens[cur!], live.now())
  expect(screen.layers.find(layer => layer.n === '안내 친구 내레이션')?.say).toBe(text)
})

test('마스코트가 등록되지 않았으면 시작을 취소하고 임의로 혼자 시작하지 않는다', async () => {
  client.start.mockRejectedValueOnce(new ApiError('NO_MASCOT', 409))
  await move(START)
  expect(cur).toBe(PICK)
  expect(client.start).toHaveBeenCalledOnce()
  expect(client.start.mock.calls[0][3]).toBe(true)
  expect(client.scene).not.toHaveBeenCalled()
  expect(toast).toHaveBeenCalledWith('이야기를 처음부터 다시 해 볼까요?')
})

test.each([true, false])('한 장으로 완성한 책의 끝과 그림 장에서 돌아가기 (그림 %s)', hasDrawing => {
  const saved = createSavedBook(toast)
  saved.completed([{ text: '한 장', river: false }], hasDrawing)
  saved.entered(FIRST)
  saved.entered(PAGES[0])
  const end = saved.route(readingOf(PAGES[1]), PAGES[0])
  expect(end).toBe(hasDrawing ? readingOf(PAGES[2]) : BOOK_SLOT)
  if (hasDrawing) {
    saved.entered(end)
    saved.entered(PAGES[2])
    expect(saved.route(PAGES[1], PAGES[2])).toBe(PAGES[0])
    expect(saved.now()?.text).toBe('한 장')
  }
})
