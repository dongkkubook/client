import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { AWAKE_MS, createKeep } from '../../api/offline'
import { ApiError } from '../../api/request'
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
const toast = vi.fn()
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
  live = createLiveStory({ child: () => 'child', cur: () => cur, go: show, toast, keep: createKeep(cloud), drawing: async () => drawing, paint, begin: () => {} }, client as unknown as StoryClient)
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
  // 강이 아닌 장면은 구름 뒤에서 바로 원래 무대로 간다
  expect([cur, live.now()?.page, live.now()?.stars, live.now()?.asks]).toEqual([TELL, 0, 1, 1])
  await move(BOOK_COVER)
  expect([cur, live.now()?.page, client.next.mock.calls.length]).toEqual([TELL, 1, 1])
  now = null
  client.scene.mockRejectedValue(offline())
  await move(BOOK_COVER)
  expect([cur, live.now()?.book.map(({ scene }) => scene.lines.join(' '))]).toEqual([BOOK_COVER, ['1번 이야기', '가득 찼어요. 친구 등장!']])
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
  now = scene(2, { background: { url: null, prefab_key: 'river', turns: [], cast: [] } })
  await move(CLOUD)
  await move(OPEN)
  await move(PLAY, false)
  expect(cur).toBe(PLAY)
})

test('답은 닿고 응답만 끊겼으면 같은 답을 다시 보내지 않는다', async () => {
  await toQuestion()
  drawing = new Blob(['png'])
  client.answer.mockRejectedValueOnce(offline())
  now = scene(2)
  await move(CLOUD)
  await vi.advanceTimersByTimeAsync(3000)
  await move(OPEN)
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
  await move(OPEN)
  expect([cur, client.answer.mock.calls.length]).toEqual([TELL, 2])
})

test('다시 물어보기를 받으면 질문으로 돌아가고, 다시 답할 수 있다', async () => {
  await toQuestion()
  drawing = new Blob(['png'])
  client.answer.mockResolvedValueOnce('retry')
  await move(CLOUD)
  expect([cur, live.now()?.again]).toEqual([ASK, true])
  await move(CLOUD)
  expect([cur, client.answer.mock.calls.length]).toEqual([CLOUD, 2])
})

test('나가기 확인을 보는 동안에는 넘어가지 않고, 돌아오면 이어 간다', async () => {
  await toQuestion()
  drawing = new Blob(['png'])
  now = asked({ status: 'generating' })
  await move(CLOUD)
  await move(OPEN)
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
  live = createLiveStory({ child: () => 'child', cur: () => cur, go: (id) => { setTimeout(show, 300, id) }, toast, keep: createKeep(cloud), drawing: async () => drawing, paint, begin: () => {} }, client as unknown as StoryClient)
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
  expect([paint.mock.calls, dress.mock.calls.length]).toEqual([[['https://s3/a']], 0])
  await move(OPEN)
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
  await move(OPEN)
  expect([cur, paint.mock.calls.length]).toEqual([TELL, 0])
  now = scene(3, { actors: [FRIEND('a')] })
  await move(BOOK_COVER)
  expect([paint.mock.calls, dress.mock.calls.length]).toEqual([[['https://s3/a']], 1])
})

test('그려서 답했으면 기기에 있는 그림을 그대로 쓴다', async () => {
  await toQuestion()
  drawing = new Blob(['png'])
  now = scene(2, { actors: [FRIEND('a')] })
  await move(CLOUD)
  await move(OPEN)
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
  await move(OPEN)
  expect([cur, paint.mock.calls]).toEqual([OPEN, asks])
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
    await move(OPEN)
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
    await move(OPEN)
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
    await move(OPEN)
    expect([cur, paint.mock.calls.length]).toEqual([TELL, 0])
  })

  test('제 그림이 있으면 그것이 나온다', async () => {
    await toSecond(scene(2, { actors: [FRIEND('a')] }), () => say('자전거'))
    put(second([FRIEND('a'), FRIEND('b')]))
    await say('사탕 나무')
    await move(OPEN)
    expect(paint.mock.calls).toEqual([['https://s3/b']])
  })

  test('강에서는 앞 그림도 고래도 나오지 않는다', async () => {
    await toSecond(scene(2, { actors: [FRIEND('a')] }), () => say('자전거'), { background: RIVER })
    put(second([FRIEND('a')], { background: RIVER }))
    await say('사탕 나무')
    await move(OPEN)
    expect([cur, paint.mock.calls]).toEqual([OPEN, [[null]]])
  })

  test('앞 장면을 다시 읽지 못하면 그림 없이 이야기를 이어 간다', async () => {
    await toSecond(scene(2, { actors: [FRIEND('a')] }), () => say('자전거'))
    put(second([FRIEND('b')]))
    client.scene.mockImplementation(async (id: string) => {
      if (id === 'scene-2') throw offline()
      return now
    })
    await say('사탕 나무')
    await move(OPEN)
    expect([cur, live.now()?.scene.scene_no, paint.mock.calls.length]).toEqual([TELL, 3, 0])
  })
})
