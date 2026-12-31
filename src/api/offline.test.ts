import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { AWAKE_MS, createKeep, lost } from './offline'
import { ApiError } from './request'

const [cut, down] = [new ApiError('NETWORK_ERROR'), new ApiError('INTERNAL', 500)]
const show = vi.fn()
let left: AbortController

beforeEach(() => {
  vi.useFakeTimers()
  show.mockReset()
  left = new AbortController()
})
afterEach(() => { vi.useRealTimers() })

test('바로 되면 구름을 띄우지 않는다', async () => {
  expect(await createKeep(show)(async () => '답', left.signal)).toBe('답')
  expect(show).not.toHaveBeenCalled()
})

test('인터넷이 끊긴 것과 서버가 안 되는 것을 나눠 알리고, 이어지면 구름을 깨운 뒤에 답을 준다', async () => {
  const ask = vi.fn(async () => '답').mockRejectedValueOnce(cut).mockRejectedValueOnce(down)
  const done = vi.fn()
  void createKeep(show)(ask, left.signal).then(done)
  await vi.advanceTimersByTimeAsync(6000 + AWAKE_MS - 1)
  expect([show.mock.calls, done.mock.calls]).toEqual([[['lost'], ['broken'], ['awake']], []])
  await vi.advanceTimersByTimeAsync(1)
  expect([show.mock.lastCall, done.mock.calls]).toEqual([[null], [['답']]])
})

test('서버가 보낸 실패는 답을 읽지 못했어도 끊긴 것으로 보지 않는다', async () => {
  const [refused, gateway] = [403, 502].map((status) => new ApiError('NETWORK_ERROR', status))
  await expect(createKeep(show)(async () => { throw refused }, left.signal)).rejects.toBe(refused)
  expect(show).not.toHaveBeenCalled()
  void createKeep(show)(vi.fn(async () => '답').mockRejectedValueOnce(gateway), left.signal).catch(() => {})
  await vi.advanceTimersByTimeAsync(0)
  expect(show.mock.calls).toEqual([['broken']])
  left.abort()
})

test('떠나면 구름을 걷고 그만둔다', async () => {
  const ask = vi.fn().mockRejectedValue(cut)
  const failed = vi.fn()
  createKeep(show)(ask, left.signal).catch(failed)
  await vi.advanceTimersByTimeAsync(0)
  left.abort()
  await vi.advanceTimersByTimeAsync(9000)
  expect([show.mock.calls, ask.mock.calls.length, failed.mock.calls.length]).toEqual([[['lost'], [null]], 1, 1])
})

test('다시 해도 안 될 실패는 구름을 걷고 그대로 알린다', async () => {
  const gone = new ApiError('NOT_FOUND', 404)
  const failed = vi.fn()
  createKeep(show)(vi.fn().mockRejectedValueOnce(cut).mockRejectedValueOnce(gone), left.signal).catch(failed)
  await vi.advanceTimersByTimeAsync(3000)
  expect([show.mock.calls, failed.mock.lastCall]).toEqual([[['lost'], [null]], [gone]])
  // when을 정하면 그 실패만 다시 한다
  await expect(createKeep(show)(async () => { throw down }, left.signal, { when: lost })).rejects.toBe(down)
})
