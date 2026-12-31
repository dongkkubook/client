import { afterEach, expect, test, vi } from 'vitest'
import { createKeep } from '../../api/offline'
import { ApiError } from '../../api/request'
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
