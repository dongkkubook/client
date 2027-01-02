import { screenData } from '../../app/screenData'
import { MATE, withLive } from './live'
import { createNarration, lineSource } from './narration'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { AWAKE_MS, createKeep } from '../../api/offline'
import { ApiError } from '../../api/request'
import { sceneNews } from '../../api/sceneNews'
import type { Scene, StoryClient } from '../../api/storyClient'
import { BOOK_COVER } from '../shelf/bookScreens'
import { HOME } from '../home/home'
import { createLiveStory } from './liveStory'

const [START, EVENT, QUESTION] = ['685:19973', '685:19992', '685:20009']
const [ASK, TELL, CLOUD, OPEN, PLAY] = ['ask', 'tell', 'cloud', 'open', 'play'].map((step) => `${QUESTION}-${step}`)
const PICK = '714:16246'

const scene = (no: number, part: Partial<Scene> = {}): Scene => ({
  id: `scene-${no}`, scene_no: no, status: 'ready', question: null, lines: [`${no}번 이야기`], background: { url: null, prefab_key: 'forest', turns: [], cast: [] }, ...part,
})
const asked = (part: Partial<Scene> = {}) => scene(2, { status: 'waiting_input', lines: [], question: { text: '무엇을 담을까?', audio_url: null, recall_cutout_url: null, hints: [{ key: 'bread', keyword: '빵' }] }, ...part })
const outline = ['watch', 'participate', 'watch'] as const
const offline = () => new ApiError('NETWORK_ERROR')

let cur: string | null
let drawing: Blob | null
/** 서버에 있는 장면 */
let now: Scene | null
const ready = vi.fn(() => true)
const prepare = vi.fn(async () => {})
const defaultActor = vi.fn(async () => {})
const toast = vi.fn()
const go = vi.fn((id: string) => show(id))
/** 구름 화면 */
const cloud = vi.fn()
/** 받아 둔 그림으로 바꾸는 일 */
const dress = vi.fn()
const paint = vi.fn()
const client = { start: vi.fn(), scene: vi.fn(), answer: vi.fn(), next: vi.fn() } satisfies Record<keyof StoryClient, unknown>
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
  ;[cur, drawing, now] = [PICK, null, scene(1)]
  client.start.mockImplementation(async () => story())
  client.next.mockImplementation(async () => story())
  client.scene.mockImplementation(async () => now)
  client.answer.mockImplementation(async () => 'accepted')
  paint.mockImplementation(async () => dress)
  live = createLiveStory({ ready, prepare, defaultActor, child: () => 'child', cur: () => cur, go, toast, keep: createKeep(cloud), drawing: async () => drawing, paint, begin: () => {} }, client as unknown as StoryClient)
})
afterEach(() => {
  live.dispose()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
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
  expect(cur).toBe(CLOUD)
  now = scene(2, { question: asked().question, lines: ['가득 찼어요.', '친구 등장!'] })
  await vi.advanceTimersByTimeAsync(1000)
  // 강이 아닌 장면은 구름 뒤에서 바로 원래 무대로 간다
  expect([cur, live.now()?.page, live.now()?.stars, live.now()?.asks]).toEqual([TELL, 0, 1, 1])
  await move(BOOK_COVER)
  expect([cur, live.now()?.page, client.next.mock.calls.length]).toEqual([TELL, 1, 1])
  now = null
  client.scene.mockRejectedValue(offline())
  await move(BOOK_COVER)
  expect([cur, live.now()?.book.map(({ scene }) => scene.lines.join(' '))]).toEqual([BOOK_COVER, ['1번 이야기', '가득 찼어요. 친구 등장!']])
})

test('장면이 다 됐다는 알림이 오면 1초를 기다리지 않고 가고, 이야기를 떠나거나 화면을 보지 않으면 연결을 닫는다', async () => {
  const [open, close] = [vi.spyOn(sceneNews, 'open'), vi.spyOn(sceneNews, 'close')]
  let news!: () => void
  const next = vi.spyOn(sceneNews, 'next').mockImplementation(() => new Promise<void>((done) => { news = done }))
  await toQuestion()
  expect(open.mock.calls).toEqual([['child']])
  drawing = new Blob(['png'])
  now = asked({ status: 'generating' })
  await move(CLOUD)
  await vi.advanceTimersByTimeAsync(3000)
  expect([cur, client.scene.mock.lastCall?.[0], next.mock.lastCall?.[0]]).toEqual([CLOUD, 'scene-2', 'scene-2'])
  now = scene(2, { question: asked().question })
  news()
  await vi.advanceTimersByTimeAsync(0)
  expect(cur).toBe(TELL)
  close.mockClear()
  live.hold(true)
  expect([open.mock.calls.length, close.mock.calls.length]).toEqual([1, 1])
  live.hold(false)
  live.hold(false)
  expect(open).toHaveBeenCalledTimes(2)
  await move(HOME)
  expect(close).toHaveBeenCalledTimes(2)
  // 이야기가 없으면 돌아와도 연결하지 않는다
  live.hold(true)
  live.hold(false)
  expect(open).toHaveBeenCalledTimes(2)
})

test('책에는 첫 장면과 답한 장면 모두와 마지막 장면을 담고, 늦게 붙은 그림은 다시 읽어 담는다', async () => {
  await move(START)
  // 1 듣기, 2·3 답하기, 4 듣기, 5 답하기, 6·7 듣기
  const question = asked().question
  const all = [1, 2, 3, 4, 5, 6, 7].map((no) => scene(no, [2, 3, 5].includes(no) ? { question } : {}))
  for (const one of all.slice(1)) {
    now = one
    await move(EVENT)
  }
  const drawn = { role: 'drawn', bundled_key: null, asset: { cutout_url: 'https://art.example/me.png' } } as NonNullable<Scene['actors']>[number]
  // 3번은 다시 읽지 못해도 들려준 글로 담는다
  client.scene.mockImplementation(async (id: string) => { if (id === 'scene-3') throw offline(); return { ...all.find((one) => one.id === id), actors: [drawn] } })
  now = null
  await move(BOOK_COVER)
  expect(cur).toBe(BOOK_COVER)
  expect(live.now()?.book.map(({ scene: { id }, drawing }) => [id, !!drawing])).toEqual([['scene-1', true], ['scene-2', true], ['scene-3', false], ['scene-5', true], ['scene-7', true]])
})

test('강이 나오는 질문은 강가에서 묻고 배로 건넌다', async () => {
  await toQuestion({ background: { url: null, prefab_key: 'river', turns: [], cast: [] } })
  expect(cur).toBe(QUESTION)
  drawing = new Blob(['png'])
  now = scene(2, { background: { url: null, prefab_key: 'river', turns: [], cast: [] } })
  await move(CLOUD)
  expect(cur).toBe(PLAY)
})

test('답은 닿고 응답만 끊겼으면 같은 답을 다시 보내지 않는다', async () => {
  await toQuestion()
  drawing = new Blob(['png'])
  client.answer.mockRejectedValueOnce(offline())
  now = scene(2)
  await move(CLOUD)
  await vi.advanceTimersByTimeAsync(3000)
  expect([cur, client.answer.mock.calls.length]).toEqual([TELL, 1])
  // 구름을 걷으며 노는 동안 다시 이어졌으면 끊긴 것을 알리지 않는다
  expect([cloud.mock.calls, toast.mock.calls]).toEqual([[], []])
})

test('구름 놀이를 다 했는데 끊겨 있으면 쉬는 구름을 띄우고, 다시 이어지면 깬 구름을 보여 준 뒤 이어 간다', async () => {
  await toQuestion()
  drawing = new Blob(['png'])
  client.answer.mockRejectedValue(offline())
  await move(CLOUD)
  await vi.advanceTimersByTimeAsync(9000)
  expect(cloud).not.toHaveBeenCalled()
  await move(OPEN)
  await vi.advanceTimersByTimeAsync(3000)
  expect([cur, cloud.mock.calls]).toEqual([CLOUD, [['lost']]])
  client.answer.mockImplementation(async () => { now = scene(2); return 'accepted' })
  await vi.advanceTimersByTimeAsync(3000)
  expect([cur, cloud.mock.lastCall]).toEqual([CLOUD, ['awake']])
  await vi.advanceTimersByTimeAsync(AWAKE_MS)
  expect([cur, cloud.mock.lastCall]).toEqual([TELL, [null]])
})

test('답이 닿지 않았으면 다시 이어졌을 때 한 번 더 보낸다', async () => {
  await toQuestion()
  drawing = new Blob(['png'])
  client.answer.mockRejectedValueOnce(offline()).mockImplementationOnce(async () => { now = scene(2); return 'accepted' })
  await move(CLOUD)
  await vi.advanceTimersByTimeAsync(3000)
  expect([cur, client.answer.mock.calls.length]).toEqual([TELL, 2])
})

test('다시 물어보기를 받으면 질문으로 돌아가고, 다시 답할 수 있다', async () => {
  await toQuestion()
  drawing = new Blob(['png'])
  client.answer.mockResolvedValueOnce('retry')
  await move(CLOUD)
  expect([cur, live.now()?.again]).toEqual([ASK, true])
  now = asked({ status: 'generating' })
  await move(CLOUD)
  expect([cur, client.answer.mock.calls.length]).toEqual([CLOUD, 2])
})

test('나가기 확인을 보는 동안에는 넘어가지 않고, 돌아오면 이어 간다', async () => {
  await toQuestion()
  drawing = new Blob(['png'])
  now = asked({ status: 'generating' })
  await move(CLOUD)
  await move(`${CLOUD}-leave`)
  now = scene(2)
  await vi.advanceTimersByTimeAsync(1000)
  expect(cur).toBe(`${CLOUD}-leave`)
  await move(CLOUD)
  expect(cur).toBe(TELL)
})

test('시작할 때 끊기면 구름이 쉬는 동안 고르던 화면에 있다가, 다시 이어지면 같은 이야기로 저절로 시작한다', async () => {
  client.start.mockRejectedValueOnce(offline())
  await move(START)
  expect([cur, cloud.mock.calls]).toEqual([PICK, [['lost']]])
  await vi.advanceTimersByTimeAsync(3000 + AWAKE_MS)
  expect([cur, cloud.mock.calls]).toEqual([START, [['lost'], ['awake'], [null]]])
  // 끊기기 전에 서버에 닿았어도 이야기가 두 개 생기지 않는다
  const [first, again] = client.start.mock.calls
  expect(again[1]).toBe(first[1])
})

test('구름이 쉬는 동안 홈으로 가면 구름을 걷고 더 해 보지 않는다', async () => {
  client.start.mockRejectedValue(offline())
  await move(START)
  await move(HOME)
  await vi.advanceTimersByTimeAsync(9000)
  expect([cur, cloud.mock.lastCall, client.start.mock.calls.length]).toEqual([HOME, [null], 1])
})

test('시작하지 못하면 고르던 화면에 남아 다시 누를 수 있고, 하던 이야기를 잃으면 홈으로 간다', async () => {
  client.start.mockRejectedValueOnce(new ApiError('BAD_REQUEST', 400))
  await move(START)
  expect([cur, cloud.mock.calls, toast.mock.calls.length]).toEqual([PICK, [], 1])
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
  live = createLiveStory({ ready, prepare, defaultActor, child: () => 'child', cur: () => cur, go: (id) => { setTimeout(show, 300, id) }, toast, keep: createKeep(cloud), drawing: async () => drawing, paint, begin: () => {} }, client as unknown as StoryClient)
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

const FRIEND = (id: string) => ({ role: 'drawn' as const, bundled_key: null, asset: { asset_id: id, revision: 1, status: 'cutout_ready' as const, cutout_url: `https://s3/${id}`, coordinate_space: null, rig_url: null } })
const RIVER = { url: null, prefab_key: 'river', turns: [], cast: [] }
/** 말로 답한다 */
const say = async (word: string) => {
  live.entered(CLOUD, cur, word)
  cur = CLOUD
  await vi.advanceTimersByTimeAsync(0)
}

test('말로 답하면 서버가 그린 그림을 받아 두었다가, 구름이 걷힌 뒤에 바꾼다', async () => {
  await toQuestion()
  now = scene(2, { actors: [FRIEND('a')] })
  await say('솜사탕')
  expect(paint.mock.calls).toEqual([['https://s3/a']])
  expect([cur, dress.mock.calls.length]).toEqual([TELL, 1])
  // 다음 장면에서 같은 그림을 다시 받지 않는다
  now = scene(3, { actors: [FRIEND('a')] })
  await move(BOOK_COVER)
  expect([live.now()?.scene.scene_no, paint.mock.calls.length, dress.mock.calls.length]).toEqual([3, 1, 1])
})

test('늦게 그려진 그림은 다음 장면에서 나온다', async () => {
  await toQuestion()
  now = scene(2, { actors: [] })
  await say('솜사탕')
  expect([cur, paint.mock.calls.length]).toEqual([TELL, 0])
  now = scene(3, { actors: [FRIEND('a')] })
  await move(BOOK_COVER)
  expect(paint.mock.calls).toEqual([['https://s3/a']])
})

test('그려서 답했으면 기기에 있는 그림을 그대로 쓴다', async () => {
  await toQuestion()
  drawing = new Blob(['png'])
  now = scene(2, { actors: [FRIEND('a')] })
  await move(CLOUD)
  expect([cur, paint.mock.calls.length]).toEqual([TELL, 0])
})

test.each([
  ['솜사탕', [FRIEND('a')], [['https://s3/a']]],
  ['솜사탕', [], [[null]]],
  ['큰 고래', [FRIEND('a')], []],
])('강에서 %s라고 말하면 말하지 않은 고래가 나오지 않는다', async (word, actors, asks) => {
  await toQuestion({ background: RIVER })
  now = scene(2, { background: RIVER, actors })
  await say(word)
  expect([cur, paint.mock.calls]).toEqual([PLAY, asks])
})

describe('두 번째 답의 그림', () => {
  /** 서버에 있는 장면들. 다시 물어보면 늦게 붙은 그림도 들어 있다 */
  let made: Record<string, Scene>
  const put = (one: Scene) => { made[one.id] = now = one }
  /** 첫 답을 하고 두 번째 질문까지 간다 */
  const toSecond = async (first: Scene, answer: () => Promise<void>, part?: Partial<Scene>) => {
    made = {}
    client.scene.mockImplementation(async (id: string) => made[id] ?? now)
    client.start.mockImplementation(async () => ({ ...story(), outline: ['watch', 'participate', 'participate', 'watch'] }))
    await toQuestion()
    put(first)
    await answer()
    put({ ...asked(part), id: 'scene-3', scene_no: 3 })
    await move(BOOK_COVER)
    paint.mockClear()
    dress.mockClear()
  }
  const second = (actors: Scene['actors'], part?: Partial<Scene>) => scene(3, { actors, ...part })
  const byHand = async () => {
    drawing = new Blob(['png'])
    await move(CLOUD)
    drawing = null
  }

  test.each([
    ['말로 답한', () => say('자전거')],
    ['직접 그린', byHand],
  ])('아직 없으면 첫 답에서 %s 그림을 다시 꺼내지 않는다', async (_, answer) => {
    await toSecond(scene(2, { actors: [FRIEND('a')] }), answer)
    put(second([FRIEND('a')]))
    await say('사탕 나무')
    expect([cur, paint.mock.calls.length, dress.mock.calls.length]).toEqual([TELL, 0, 0])
    // 질문 둘에 모두 답했다
    expect([live.now()?.stars, live.now()?.asks]).toEqual([2, 2])
    // 다음 장면에 제 그림이 오면 그때 나온다
    put(scene(4, { actors: [FRIEND('b')] }))
    await move(BOOK_COVER)
    expect([paint.mock.calls, dress.mock.calls.length]).toEqual([[['https://s3/b']], 1])
  })

  test('첫 답의 그림이 두 번째 답 뒤에야 와도 두 번째 장면에 나오지 않는다', async () => {
    await toSecond(scene(2, { actors: [] }), () => say('자전거'))
    // 늦은 그림은 제 장면에 붙고, 다음 장면은 가장 최근 그림이라 그것을 받는다
    made['scene-2'] = scene(2, { actors: [FRIEND('a')] })
    put(second([FRIEND('a')]))
    await say('사탕 나무')
    expect([cur, paint.mock.calls.length]).toEqual([TELL, 0])
  })

  test('제 그림이 있으면 그것이 나온다', async () => {
    await toSecond(scene(2, { actors: [FRIEND('a')] }), () => say('자전거'))
    put(second([FRIEND('a'), FRIEND('b')]))
    await say('사탕 나무')
    expect(paint.mock.calls).toEqual([['https://s3/b']])
  })

  test('강에서는 앞 그림도 고래도 나오지 않는다', async () => {
    await toSecond(scene(2, { actors: [FRIEND('a')] }), () => say('자전거'), { background: RIVER })
    put(second([FRIEND('a')], { background: RIVER }))
    await say('사탕 나무')
    expect([cur, paint.mock.calls]).toEqual([PLAY, [[null]]])
  })

  test('앞 장면을 다시 읽지 못하면 그림 없이 이야기를 이어 간다', async () => {
    await toSecond(scene(2, { actors: [FRIEND('a')] }), () => say('자전거'))
    put(second([FRIEND('b')]))
    client.scene.mockImplementation(async (id: string) => {
      if (id === 'scene-2') throw offline()
      return now
    })
    await say('사탕 나무')
    expect([cur, live.now()?.scene.scene_no, paint.mock.calls.length]).toEqual([TELL, 3, 0])
  })
})

test.each([2000, 11999, 12000, 12001, 14000])('%ims에 준비된 답은 자동 이동이나 마지막 탭 없이 한 번만 연다', async (delay) => {
  await toQuestion()
  drawing = new Blob(['png'])
  client.scene.mockImplementationOnce(() => new Promise((resolve) => setTimeout(resolve, delay, scene(2))))
  go.mockClear()
  await move(CLOUD)
  await vi.advanceTimersByTimeAsync(Math.min(delay - 1, 12000))
  expect(cur).toBe(CLOUD)
  await move(OPEN, false)
  expect(cur).toBe(CLOUD)
  await vi.advanceTimersByTimeAsync(delay - Math.min(delay - 1, 12000))
  expect(cur).toBe(TELL)
  await move(OPEN, false)
  await move(PLAY, false)
  await vi.advanceTimersByTimeAsync(20000)
  expect(cur).toBe(TELL)
  expect(go).toHaveBeenCalledTimes(1)
})

test('마지막 구름까지 지우고 12초가 지나도 첫 낭독을 기다리고 리깅은 기다리지 않는다', async () => {
  await toQuestion()
  drawing = new Blob(['png'])
  now = scene(2, { actors: [FRIEND('a')], narration: { status: 'generating', line_urls: [], voice_id: null, url: null } })
  await move(CLOUD)
  await move(QUESTION + '-last')
  await move(OPEN)
  await vi.advanceTimersByTimeAsync(13000)
  expect(cur).toBe(QUESTION + '-last')
  const file = document.createElement('audio')
  file.pause = file.load = vi.fn()
  vi.stubGlobal('Audio', function () { return file })
  now.narration!.line_urls = ['line.wav']
  await vi.advanceTimersByTimeAsync(1000)
  expect(cur).toBe(QUESTION + '-last')
  file.dispatchEvent(new Event('canplay'))
  await vi.advanceTimersByTimeAsync(0)
  expect(cur).toBe(TELL)
})

test('혼합 답의 이미지가 늦게 준비되면 복귀할 때 한 번만 열고 이전 이동은 버린다', async () => {
  await toQuestion()
  drawing = new Blob(['png'])
  now = scene(2, { actors: [FRIEND('a')] })
  ready.mockReturnValueOnce(false)
  prepare.mockImplementationOnce(() => new Promise(resolve => setTimeout(resolve, 1000)))
  go.mockClear()
  await say('연')
  expect(client.answer).toHaveBeenCalledWith(now.id, { drawing, keyword: '연' }, expect.any(AbortSignal))
  expect(live.now()?.scene.status).toBe('waiting_input')
  expect(live.now(TELL)?.scene).toBe(now)
  live.hold(true)
  await vi.advanceTimersByTimeAsync(1000)
  expect(cur).toBe(CLOUD)
  live.hold(false)
  live.hold(false)
  await move(QUESTION + '-last')
  expect([cur, go.mock.calls.length]).toEqual([TELL, 1])
  expect(defaultActor).not.toHaveBeenCalled()
})

test.each(['홈', '폐기', '새 이야기'])('%s 뒤에 도착한 옛 답은 장면을 열지 않는다', async (exit) => {
  await toQuestion()
  drawing = new Blob(['png'])
  now = scene(2)
  ready.mockReturnValueOnce(false)
  prepare.mockImplementationOnce(() => new Promise(resolve => setTimeout(resolve, 1000)))
  await move(CLOUD)
  if (exit === '폐기') live.dispose()
  else await move(HOME)
  if (exit === '새 이야기') {
    cur = PICK
    now = scene(1)
    await move(START)
  }
  go.mockClear()
  await vi.advanceTimersByTimeAsync(1000)
  expect(go).not.toHaveBeenCalled()
  expect(live.now()?.scene.id).toBe(exit === '새 이야기' ? 'scene-1' : undefined)
})

test('그림 처리 중에는 가리고 3초에 기본 인물을 쓴다', async () => {
  await toQuestion()
  drawing = new Blob(['png'])
  const actor = FRIEND('a')
  now = scene(2, { actors: [{ ...actor, asset: { ...actor.asset, status: 'processing', cutout_url: null } }] })
  await move(CLOUD)
  await vi.advanceTimersByTimeAsync(2999)
  expect(cur).toBe(CLOUD)
  await vi.advanceTimersByTimeAsync(1)
  expect(defaultActor).toHaveBeenCalledOnce()
  expect(cur).toBe(TELL)
})

test('답과 다른 장면이 오면 공개하지 않는다', async () => {
  await toQuestion()
  drawing = new Blob(['png'])
  now = scene(3)
  await move(CLOUD)
  expect([cur, live.now()]).toEqual([HOME, null])
})

test('낭독을 열지 못하면 대체로 한 번만 열고 뒤늦은 준비를 무시한다', async () => {
  await toQuestion()
  const audio = document.createElement('audio')
  audio.pause = audio.load = vi.fn()
  vi.stubGlobal('Audio', function () { return audio })
  now = scene(2, { narration: { status: 'ready', line_urls: ['broken.wav'], url: null, voice_id: null } })
  go.mockClear()
  await say('우산')
  expect(cur).toBe(CLOUD)
  audio.dispatchEvent(new Event('error'))
  await vi.advanceTimersByTimeAsync(0)
  audio.dispatchEvent(new Event('canplay'))
  await vi.advanceTimersByTimeAsync(16000)
  expect([cur, go.mock.calls.length]).toEqual([TELL, 1])
})

const generating = () => scene(2, { narration: { status: 'generating', line_urls: [], url: null, voice_id: null } })

test.each(['계속 생성', '조회 지연', '파일 지연', '통신 재시도'])('첫 ready부터 15초 안에 준비한다 (%s)', async mode => {
  await toQuestion()
  now = generating()
  go.mockClear()
  await say('우산')
  await vi.advanceTimersByTimeAsync(13000)
  let late: (scene: Scene) => void = () => {}
  const audio = document.createElement('audio')
  audio.pause = audio.load = vi.fn()
  vi.stubGlobal('Audio', function () { return audio })
  if (mode === '조회 지연') client.scene.mockImplementationOnce(() => new Promise(resolve => { late = resolve }))
  if (mode === '파일 지연') now.narration!.line_urls = ['late.wav']
  if (mode === '통신 재시도') client.scene.mockRejectedValueOnce(offline())
  await vi.advanceTimersByTimeAsync(1999)
  expect(cur).toBe(CLOUD)
  await vi.advanceTimersByTimeAsync(1)
  if (mode === '통신 재시도') {
    expect([cur, cloud.mock.lastCall]).toEqual([CLOUD, ['lost']])
    await vi.advanceTimersByTimeAsync(2000 + AWAKE_MS)
    expect(cloud.mock.lastCall).toEqual([null])
  }
  expect(cur).toBe(TELL)
  const calls = client.scene.mock.calls.length
  late(scene(2))
  audio.dispatchEvent(new Event('canplay'))
  await vi.advanceTimersByTimeAsync(30000)
  expect([go.mock.calls.length, client.scene.mock.calls.length, live.now()?.scene]).toEqual([1, calls, now])
})

test('재생 거부 뒤 기기 발화는 실제 끝까지 기다리며 멈춤과 복귀를 따른다', async () => {
  await toQuestion()
  const audio = document.createElement('audio')
  audio.load = audio.pause = vi.fn()
  audio.play = vi.fn().mockRejectedValue(new Error())
  vi.stubGlobal('Audio', function () { return audio })
  const synth = { speak: vi.fn(), pause: vi.fn(), resume: vi.fn(), cancel: vi.fn() }
  vi.stubGlobal('speechSynthesis', synth)
  vi.stubGlobal('SpeechSynthesisUtterance', class { constructor(public text: string) {} })
  now = generating()
  now.narration!.line_urls = ['bad.wav']
  await say('우산')
  audio.dispatchEvent(new Event('canplay'))
  await vi.advanceTimersByTimeAsync(0)
  const next = vi.fn()
  const reader = createNarration(next)
  reader.read(TELL, live.now())
  await vi.advanceTimersByTimeAsync(0)
  synth.speak.mock.calls[0][0].onstart()
  await vi.advanceTimersByTimeAsync(6100)
  expect(synth.speak).toHaveBeenCalledOnce()
  expect(lineSource(TELL, live.now())).toBeTruthy()
  const line = synth.speak.mock.calls[0][0]
  expect([line.lang, line.text]).toEqual(['ko-KR', now.lines[0]])
  reader.hold(true)
  await vi.advanceTimersByTimeAsync(9000)
  reader.hold(false)
  expect(synth.pause).toHaveBeenCalledOnce()
  expect(synth.resume).toHaveBeenCalledOnce()
  expect(next).not.toHaveBeenCalled()
  const end = line.onend
  end()
  end()
  expect(next).toHaveBeenCalledOnce()
})

test.each(['정상', '실패'])('한 줄이면 줄별 파일 오류 뒤 같은 대사의 전체 음원을 먼저 준비한다 (%s)', async mode => {
  await toQuestion()
  const files: HTMLAudioElement[] = []
  vi.stubGlobal('Audio', function () {
    const audio = document.createElement('audio')
    audio.pause = audio.load = vi.fn()
    audio.play = vi.fn().mockResolvedValue(undefined)
    files.push(audio)
    return audio
  })
  const synth = { speak: vi.fn(), cancel: vi.fn() }
  vi.stubGlobal('speechSynthesis', synth)
  vi.stubGlobal('SpeechSynthesisUtterance', class {})
  now = scene(2, { narration: { status: 'ready', line_urls: ['broken.wav'], url: 'default.wav', voice_id: null } })
  await say('우산')
  files[0].dispatchEvent(new Event('error'))
  await vi.advanceTimersByTimeAsync(0)
  expect(cur).toBe(CLOUD)
  expect(files[1].src).toMatch(/default.wav$/)
  files[1].dispatchEvent(new Event(mode === '정상' ? 'canplay' : 'error'))
  await vi.advanceTimersByTimeAsync(0)
  expect(cur).toBe(TELL)
  const next = vi.fn()
  const reader = createNarration(next)
  reader.read(TELL, live.now())
  reader.read(TELL, live.now())
  if (mode === '정상') {
    expect(synth.speak).not.toHaveBeenCalled()
    expect(files[1].play).toHaveBeenCalledOnce()
    files[1].dispatchEvent(new Event('ended'))
  } else {
    expect(synth.speak).toHaveBeenCalledOnce()
    const line = synth.speak.mock.calls[0][0]
    const end = line.onend
    line.onerror()
    end()
    await vi.advanceTimersByTimeAsync(6999)
    expect(next).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(1)
  }
  expect(next).toHaveBeenCalledOnce()
})

test('첫 발화 중 나가면 늦은 종료·오류가 다음 장을 열지 않는다', async () => {
  await toQuestion()
  const synth = { speak: vi.fn(), cancel: vi.fn() }
  vi.stubGlobal('speechSynthesis', synth)
  vi.stubGlobal('SpeechSynthesisUtterance', class {})
  now = scene(2, { narration: { status: 'failed', url: null, line_urls: [], voice_id: null } })
  await say('우산')
  const next = vi.fn()
  const reader = createNarration(next)
  reader.read(TELL, live.now())
  const { onend, onerror } = synth.speak.mock.calls[0][0]
  reader.stop()
  expect(synth.cancel).toHaveBeenCalledOnce()
  onend()
  onerror()
  await vi.advanceTimersByTimeAsync(15000)
  expect(next).not.toHaveBeenCalled()
})

test.each([0, 2900])('첫 ready가 %dms일 때 음원은 즉시 열고 인물은 제출 3초에 확정한다', async delay => {
  await toQuestion()
  go.mockClear()
  drawing = new Blob(['png'])
  const friend = FRIEND('a')
  const audio = document.createElement('audio')
  audio.load = audio.pause = vi.fn()
  const opened = vi.fn()
  vi.stubGlobal('Audio', function () { opened(); return audio })
  now = scene(2, {
    actors: [{ ...friend, asset: { ...friend.asset, status: 'processing', cutout_url: null } }],
    narration: { status: 'ready', line_urls: ['ok.wav'], url: null, voice_id: null },
  })
  let late: (s: Scene) => void = () => {}
  client.scene.mockImplementationOnce(() => new Promise(resolve => setTimeout(resolve, delay, now)))
    .mockImplementationOnce(() => new Promise(resolve => { late = resolve }))
  await move(CLOUD)
  await vi.advanceTimersByTimeAsync(delay)
  expect(opened).toHaveBeenCalledOnce()
  audio.dispatchEvent(new Event('canplay'))
  await vi.advanceTimersByTimeAsync(2999 - delay)
  expect(cur).toBe(CLOUD)
  await vi.advanceTimersByTimeAsync(1)
  expect(defaultActor).toHaveBeenCalledOnce()
  expect(cur).toBe(TELL)
  late(scene(2, { actors: [friend] }))
  await vi.advanceTimersByTimeAsync(16000)
  expect(go).toHaveBeenCalledOnce()
  expect(opened).toHaveBeenCalledOnce()
  expect(live.now()?.scene.actors?.[0].asset?.status).toBe('processing')
})

test('이전 그림 조회가 멎어도 새 음원을 한 번만 준비하고 뒤늦은 그림을 적용하지 않는다', async () => {
  await toQuestion()
  drawing = new Blob(['png'])
  const first = now = scene(2, { actors: [FRIEND('a')] })
  await move(CLOUD)
  now = { ...asked(), id: 'scene-3', scene_no: 3 }
  await move(BOOK_COVER)
  now = scene(3, { actors: [FRIEND('b')], narration: generating().narration })
  client.scene.mockImplementation(async id => id === first.id ? new Promise(resolve => setTimeout(resolve, 16000, first)) : now)
  const audio = document.createElement('audio')
  audio.load = audio.pause = vi.fn()
  const opened = vi.fn()
  vi.stubGlobal('Audio', function () { opened(); return audio })
  go.mockClear()
  await move(CLOUD)
  await vi.advanceTimersByTimeAsync(3000)
  expect(defaultActor).toHaveBeenCalledOnce()
  await vi.advanceTimersByTimeAsync(6999)
  now = { ...now, narration: { status: 'ready', line_urls: ['ok.wav'], url: null, voice_id: null } }
  await vi.advanceTimersByTimeAsync(1)
  expect(opened).toHaveBeenCalledOnce()
  audio.dispatchEvent(new Event('canplay'))
  await vi.advanceTimersByTimeAsync(0)
  expect(cur).toBe(TELL)
  await vi.advanceTimersByTimeAsync(6000)
  expect(go).toHaveBeenCalledOnce()
})

test('연결이 끊긴 채 인물 기한이 지나도 복구 뒤에만 한 번 열고 준비한 음원을 쓴다', async () => {
  await toQuestion()
  go.mockClear()
  drawing = new Blob(['png'])
  const friend = FRIEND('a')
  now = scene(2, {
    actors: [{ ...friend, asset: { ...friend.asset, status: 'processing', cutout_url: null } }],
    narration: { status: 'ready', line_urls: ['ok.wav'], url: null, voice_id: null },
  })
  const audio = document.createElement('audio')
  audio.load = audio.pause = vi.fn()
  audio.play = vi.fn().mockResolvedValue(undefined)
  vi.stubGlobal('Audio', function () { return audio })
  await move(CLOUD)
  audio.dispatchEvent(new Event('canplay'))
  await move(OPEN)
  client.scene.mockRejectedValue(offline())
  await vi.advanceTimersByTimeAsync(15999)
  expect(defaultActor).toHaveBeenCalledOnce()
  expect([cur, cloud.mock.lastCall]).toEqual([CLOUD, ['lost']])
  client.scene.mockResolvedValue(now)
  await vi.advanceTimersByTimeAsync(1)
  expect([cur, cloud.mock.lastCall]).toEqual([CLOUD, ['awake']])
  await vi.advanceTimersByTimeAsync(AWAKE_MS)
  expect(go).toHaveBeenCalledOnce()
  expect([cur, live.now()?.stars, live.now()?.asks]).toEqual([TELL, 1, 1])
  const reader = createNarration(vi.fn())
  reader.read(TELL, live.now())
  reader.read(TELL, live.now())
  expect(audio.play).toHaveBeenCalledOnce()
  reader.stop()
})

test.each(['답변 확인', '장면 조회'])('%s 재연결 안내 중에는 음원만 준비하고 복구 후 한 번 공개한다', async mode => {
  await toQuestion()
  drawing = new Blob(['png'])
  go.mockClear()
  const audio = document.createElement('audio')
  audio.load = audio.pause = vi.fn()
  const opened = vi.fn()
  vi.stubGlobal('Audio', function () { opened(); return audio })
  if (mode === '답변 확인') client.answer.mockRejectedValue(offline())
  client.scene.mockRejectedValue(offline())
  await move(CLOUD)
  await move(OPEN)
  await vi.advanceTimersByTimeAsync(3000)
  expect(cloud.mock.lastCall).toEqual(['lost'])
  now = scene(2, { narration: { status: 'ready', line_urls: ['ok.wav'], url: null, voice_id: null } })
  client.scene.mockResolvedValue(now)
  await vi.advanceTimersByTimeAsync(3000)
  expect(cloud.mock.lastCall).toEqual(['awake'])
  expect(opened).toHaveBeenCalledOnce()
  audio.dispatchEvent(new Event('canplay'))
  await vi.advanceTimersByTimeAsync(AWAKE_MS - 1)
  expect(go).not.toHaveBeenCalled()
  await vi.advanceTimersByTimeAsync(1)
  expect([cur, go.mock.calls.length, client.answer.mock.calls.length]).toEqual([TELL, 1, 1])
})

const mateKey = () => withLive(screenData.screens[TELL], live.now()).layers.find(layer => layer.n === MATE)?.k

test.each(['failed', 'processing'] as const)('숲의 그림이 %s이면 원본 대신 번들 친구를 세운다', async status => {
  await toQuestion()
  drawing = new Blob(['png'])
  const friend = FRIEND('a')
  now = scene(2, { actors: [{ ...friend, asset: { ...friend.asset, status, cutout_url: null } }] })
  await move(CLOUD)
  if (status === 'processing') {
    await vi.advanceTimersByTimeAsync(2999)
    expect(cur).toBe(CLOUD)
    await vi.advanceTimersByTimeAsync(1)
  }
  expect(defaultActor).toHaveBeenCalledOnce()
  expect(mateKey()).toBe('p64a030d5a8')
  now = scene(2, { actors: [friend] })
  await vi.advanceTimersByTimeAsync(3000)
  expect(mateKey()).toBe('p64a030d5a8')
})

test.each(['미접수', '늦은 첫 승인', '재전송 후 처리'])('%s이면 승인된 그림을 보존한다', async mode => {
  await toQuestion()
  drawing = new Blob(['png'])
  const friend = FRIEND('a')
  const approved = scene(2, { actors: [friend] })
  if (mode === '늦은 첫 승인') {
    client.scene.mockImplementationOnce(() => new Promise(resolve => setTimeout(resolve, 4000, approved)))
  } else {
    client.answer.mockRejectedValueOnce(offline()).mockImplementationOnce(async () => {
      now = mode === '미접수' ? approved : scene(2, { actors: [{ ...friend, asset: { ...friend.asset, status: 'processing', cutout_url: null } }] })
      return 'accepted'
    })
  }
  await move(CLOUD)
  await vi.advanceTimersByTimeAsync(3000)
  if (mode === '재전송 후 처리') {
    expect(cur).toBe(CLOUD)
    now = approved
  }
  await vi.advanceTimersByTimeAsync(1000)
  expect(cur).toBe(TELL)
  expect(client.answer).toHaveBeenCalledTimes(mode === '늦은 첫 승인' ? 1 : 2)
  expect(defaultActor).not.toHaveBeenCalled()
})

test.each(['accepted', 'generating'])('%s 확인은 재전송하지 않고 최초 그림 기한을 유지한다', async mode => {
  await toQuestion()
  drawing = new Blob(['png'])
  const friend = FRIEND('a')
  const processing = scene(2, { actors: [{ ...friend, asset: { ...friend.asset, status: 'processing', cutout_url: null } }] })
  if (mode === 'generating') {
    client.answer.mockRejectedValueOnce(offline())
    client.scene.mockResolvedValueOnce(scene(2, { status: 'generating' }))
  } else {
    client.answer.mockImplementationOnce(() => new Promise(resolve => setTimeout(resolve, 3000, 'accepted')))
  }
  now = processing
  await move(CLOUD)
  await vi.advanceTimersByTimeAsync(3000)
  expect(client.answer).toHaveBeenCalledOnce()
  expect(defaultActor).toHaveBeenCalledOnce()
  expect(cur).toBe(TELL)
})

test('돼지 들판의 그림 자리에는 대체 고래만 놓고 다음 장면에서 늦은 그림을 되살리지 않는다', async () => {
  await toQuestion()
  drawing = new Blob(['png'])
  now = scene(2, { background: { ...RIVER, prefab_key: 'pig_field', cast: ['pig_first', 'drawn_lot'] } })
  await move(CLOUD)
  const layers = withLive(screenData.screens[TELL], live.now(), { n: 1, box: [0, 0, 100, 100] }).layers
  const friend = layers.find(layer => layer.n === MATE)!
  expect(friend.x + friend.w / 2).toBeCloseTo(500)
  expect(friend.y + friend.h).toBeCloseTo(578)
  expect(friend.k).toBe('p64a030d5a8')
  expect(layers.some(layer => layer.k?.startsWith('story-art'))).toBe(false)
  now = scene(3, { actors: [FRIEND('late')] })
  await move(BOOK_COVER)
  expect(mateKey()).toBeUndefined()
  expect(paint).not.toHaveBeenCalled()
})

test('말로만 답한 숲에는 그림 대체 고래를 넣지 않는다', async () => {
  await toQuestion()
  now = scene(2)
  await say('우산')
  expect(defaultActor).not.toHaveBeenCalled()
  expect(mateKey()).toBeUndefined()
})

test.each(['새 그림', '이전 그림', '미승인', '단절'])('둘째 답이 4초 뒤 준비돼도 이전 장면과 대조한다 (%s)', async mode => {
  await toQuestion()
  drawing = new Blob(['png'])
  const first = now = scene(2, { actors: [FRIEND('a')] })
  await move(CLOUD)
  now = { ...asked(), id: 'scene-3', scene_no: 3 }
  await move(BOOK_COVER)
  const friend = FRIEND(mode === '이전 그림' ? 'a' : 'b')
  const second = scene(3, { actors: mode === '미승인' ? [{ ...friend, asset: { ...friend.asset, status: 'processing' } }] : [friend] })
  now = scene(3, { status: 'generating' })
  client.scene.mockImplementation(async id => {
    if (id !== first.id) return now
    if (mode === '단절') throw offline()
    return first
  })
  go.mockClear()
  await move(CLOUD)
  await vi.advanceTimersByTimeAsync(3999)
  now = second
  await vi.advanceTimersByTimeAsync(1)
  if (mode === '단절') {
    expect(go).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(1000)
  }
  expect(go).toHaveBeenCalledOnce()
  expect(live.now()?.defaultFriend).toBe(mode !== '새 그림')
  expect(client.answer).toHaveBeenCalledTimes(2)
})

test.each(['복구', '영구 실패', '이탈'])('필수 그림 실패 때 안내하고 요청을 제한한다 (%s)', async mode => {
  await toQuestion()
  now = scene(2)
  drawing = new Blob(['png'])
  ready.mockReturnValue(false)
  go.mockClear()
  await move(CLOUD)
  expect(cloud).toHaveBeenCalledWith('broken')
  expect(cur).toBe(CLOUD)
  if (mode === '복구') ready.mockReturnValue(true)
  if (mode === '이탈') await move(HOME)
  await vi.advanceTimersByTimeAsync(30000)
  expect(prepare).toHaveBeenCalledTimes(mode === '이탈' ? 1 : mode === '복구' ? 2 : 3)
  expect(cur).toBe(mode === '복구' ? TELL : HOME)
  expect(go.mock.calls.filter(([id]) => id === TELL)).toHaveLength(mode === '복구' ? 1 : 0)
  ready.mockReturnValue(true)
})

test.each([3000, 5000])('그림 재연결이 404면 음원이 %dms에 와도 예전 장면을 열지 않는다', async ms => {
  await toQuestion()
  drawing = new Blob(['png'])
  const actor = FRIEND('a')
  now = scene(2, {
    actors: [{ ...actor, asset: { ...actor.asset, status: 'processing' } }],
    narration: { status: 'ready', line_urls: ['line.wav'], url: null, voice_id: null },
  })
  const audio = document.createElement('audio')
  audio.pause = audio.load = vi.fn()
  const play = audio.play = vi.fn()
  vi.stubGlobal('Audio', function () { return audio })
  go.mockClear()
  await move(CLOUD)
  client.scene.mockRejectedValueOnce(offline()).mockRejectedValue(new ApiError('NOT_FOUND', 404))
  await vi.advanceTimersByTimeAsync(ms)
  audio.dispatchEvent(new Event('canplay'))
  await vi.advanceTimersByTimeAsync(16000)
  expect(go.mock.calls).toEqual([[HOME]])
  expect(play).not.toHaveBeenCalled()
})
