import { afterEach, expect, test, vi } from 'vitest'
import { createKeep } from '../../api/offline'
import { ApiError } from '../../api/request'
import { sceneNews } from '../../api/sceneNews'
import { storyClient, type Scene } from '../../api/storyClient'
import { pollReady } from './scenePolling'

afterEach(() => vi.useRealTimers())

test.each([3000, 5000])('복구 404를 음원 준비 %dms 전후에 잃지 않는다', async ms => {
  vi.useFakeTimers()
  const scene = { id: 'a', scene_no: 2, status: 'ready', lines: ['안녕'] } as Scene
  const get = vi.fn().mockRejectedValueOnce(new ApiError('NETWORK_ERROR')).mockRejectedValue(new ApiError('NOT_FOUND', 404))
  const poll = pollReady(scene, new AbortController().signal, createKeep(vi.fn()), () => true, { ...storyClient, scene: get }, Promise.resolve())
  const lookup = poll.next().catch(() => undefined)
  await vi.advanceTimersByTimeAsync(ms)
  const result = expect(poll.recovered()).rejects.toMatchObject({ status: 404 })
  await vi.advanceTimersByTimeAsync(4000)
  await Promise.all([lookup, result])
  expect(get).toHaveBeenCalledTimes(2)
  poll.stop()
})

test('첫 음성이 준비됐다는 알림이 오면 1초를 기다리지 않고 읽는다', async () => {
  const scene = { id: 'a', scene_no: 2, status: 'ready', lines: ['안녕'] } as Scene
  const wait = vi.spyOn(sceneNews, 'next').mockResolvedValue()
  const get = vi.fn().mockResolvedValue({ ...scene, narration: { line_urls: ['a.mp3'] } })
  const poll = pollReady(scene, new AbortController().signal, createKeep(vi.fn()), () => true, { ...storyClient, scene: get }, Promise.resolve())
  expect((await poll.next()).narration?.line_urls).toEqual(['a.mp3'])
  expect(wait.mock.calls.map(([id]) => id)).toEqual(['a'])
  poll.stop()
  wait.mockRestore()
})
