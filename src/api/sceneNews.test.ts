import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { ApiError } from './request'
import { createSceneNews } from './sceneNews'

type Line = { send(text: string): void; end(): void; signal: AbortSignal }
let lines: Line[]
const connect = vi.fn(async (_child: string, signal: AbortSignal) => {
  let to!: ReadableStreamDefaultController<Uint8Array>
  const body = new ReadableStream<Uint8Array>({ start(controller) { to = controller } })
  signal.addEventListener('abort', () => { try { to.error(signal.reason) } catch { /* 이미 닫힘 */ } })
  lines.push({ send: (text) => to.enqueue(new TextEncoder().encode(text)), end: () => to.close(), signal })
  return body
})
const { signal } = new AbortController()
const SYNC = 'event: sync\ndata: {"event_seq":1}\n\n'
const updated = (id: string) => `event: scene.updated\ndata: {"event_seq":2,"scene_id":"${id}","status":"ready"}\n\n`
const tick = (ms = 0) => vi.advanceTimersByTimeAsync(ms)
let news: ReturnType<typeof createSceneNews>
/** 기다리기 시작하고, 끝났는지 본다 */
const waitFor = (id: string, slow?: number, by = signal) => {
  const state = { done: false }
  news.next(id, by, slow).then(() => { state.done = true }, () => {})
  return state
}
const online = async () => {
  news.open('child')
  await tick()
  lines.at(-1)!.send(SYNC)
  await tick()
  news.reading('a')
}

beforeEach(() => {
  vi.useFakeTimers()
  connect.mockClear()
  lines = []
  news = createSceneNews(connect)
})
afterEach(() => {
  news.close()
  vi.useRealTimers()
})

test('연결하지 않았으면 1초마다 물어보는 것과 같다', async () => {
  const one = waitFor('a', 5000)
  await tick(999)
  expect(one.done).toBe(false)
  await tick(1)
  expect(one.done).toBe(true)
})

test('그 장면의 알림이 오면 바로 끝나고, 다른 장면의 알림과 빈 신호는 기다린다', async () => {
  await online()
  const one = waitFor('a')
  // 알림 하나가 여러 조각으로 오기도 한다
  lines[0].send(`: ping\n\n${updated('b')}event: scene.upd`)
  await tick(10)
  expect(one.done).toBe(false)
  lines[0].send(updated('a').slice('event: scene.upd'.length).replaceAll('\n', '\r\n'))
  await tick()
  expect(one.done).toBe(true)
})

test('읽는 사이에 온 소식은 놓치지 않고, 이미 읽은 소식은 다시 알리지 않는다', async () => {
  await online()
  lines[0].send(updated('a'))
  await tick()
  const missed = waitFor('a')
  await tick()
  expect(missed.done).toBe(true)
  const again = waitFor('a')
  await tick(999)
  expect(again.done).toBe(false)
})

test('연결돼 있는 동안만 드물게 물어보고, 끊기면 바로 한 번 읽은 뒤 1초로 돌아갔다가 다시 연결한다', async () => {
  await online()
  const slow = waitFor('a', 5000)
  await tick(4000)
  expect(slow.done).toBe(false)
  lines[0].end()
  await tick()
  expect(slow.done).toBe(true)
  const poll = waitFor('a', 5000)
  await tick(1000)
  expect(poll.done).toBe(true)
  await tick(2000)
  expect(connect).toHaveBeenCalledTimes(2)
  const back = waitFor('a', 5000)
  lines[1].send(SYNC)
  await tick()
  expect(back.done).toBe(true)
})

test('40초 동안 빈 신호도 없으면 끊긴 것으로 보고 다시 연결한다', async () => {
  await online()
  await tick(30_000)
  lines[0].send(': ping\n\n')
  await tick(39_000)
  expect(connect).toHaveBeenCalledTimes(1)
  await tick(4000)
  expect(connect).toHaveBeenCalledTimes(2)
})

test('서버가 잠깐 안 되면 다시 연결하고, 거절하면 그만둔다', async () => {
  connect.mockRejectedValueOnce(new ApiError('INTERNAL_ERROR', 503)).mockRejectedValueOnce(new ApiError('NOT_FOUND', 404))
  news.open('child')
  await tick(3000)
  expect(connect).toHaveBeenCalledTimes(2)
  await tick(60_000)
  expect(connect).toHaveBeenCalledTimes(2)
})

test('닫으면 연결을 끊고, 기다리던 것은 1초 간격으로 돌아간다. 떠나면 기다리지 않는다', async () => {
  await online()
  const left = new AbortController()
  const [stay, gone] = [waitFor('a', 5000), waitFor('a', 5000, left.signal)]
  await tick(500)
  news.close()
  left.abort()
  expect(lines[0].signal.aborted).toBe(true)
  await tick(500)
  expect([stay.done, gone.done]).toEqual([true, false])
  await tick(60_000)
  expect(connect).toHaveBeenCalledTimes(1)
})
