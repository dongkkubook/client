import { afterEach, expect, test, vi } from 'vitest'
import { storyClient, type Scene } from '../../api/storyClient'
import type { Telling } from './data/live'
import { createNarration, lineSource } from './narration'

const id = '685:20009-tell'
const pending = (): Telling => ({
  scene: {
    id: 'one', scene_no: 1, status: 'ready', question: null,
    background: { prefab_key: 'forest', url: null }, lines: ['첫 줄', '둘째 줄'],
    narration: { status: 'generating', url: null, voice_id: null, line_urls: [null, null] },
  },
  page: 0, again: false, book: [], stars: 0,
})

afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

test('다른 줄이 생성 중이거나 실패해도 현재 줄 파일이 있으면 사용한다', () => {
  const now = pending()
  now.scene.narration!.line_urls = ['one', null]
  expect(lineSource(id, now)?.url).toBe('one')
  now.scene.narration!.status = 'failed'
  expect(lineSource(id, now)?.url).toBe('one')
  expect(lineSource(id, { ...now, page: 1 })).toBeUndefined()
})

test.each(['dispose', 'manual', 'scene', 'timeout'])('요청을 겹치지 않고 %s 뒤의 응답은 무시한다', async reason => {
  vi.useFakeTimers()
  const now = pending()
  let resolve!: (scene: Scene) => void
  const response = new Promise<Scene>(done => { resolve = done })
  const get = vi.spyOn(storyClient, 'scene').mockReturnValue(response)
  const next = vi.fn()
  const reader = createNarration(next)
  reader.read(id, now)
  await vi.advanceTimersByTimeAsync(5000)
  expect(get).toHaveBeenCalledTimes(1)
  if (reason === 'manual') reader.read(id, { ...now, page: 1 })
  if (reason === 'scene') reader.read(id, pending())
  if (reason === 'dispose') reader.stop()
  if (reason === 'timeout') await vi.advanceTimersByTimeAsync(10000)
  expect(get.mock.calls[0][1].aborted).toBe(true)
  resolve({ ...now.scene, narration: { ...now.scene.narration!, status: 'ready', line_urls: ['late'] } })
  await vi.advanceTimersByTimeAsync(0)
  expect(now.scene.narration?.status).toBe('generating')
  expect(next).not.toHaveBeenCalled()
  reader.stop()
  expect(vi.getTimerCount()).toBe(0)
})

test('조회 오류 뒤 재시도하고 낭독 실패가 확정되면 멈춘다', async () => {
  vi.useFakeTimers()
  const now = pending()
  const get = vi.spyOn(storyClient, 'scene').mockRejectedValueOnce(new Error('offline'))
    .mockResolvedValueOnce({ ...now.scene, narration: { ...now.scene.narration!, status: 'failed' } })
  const next = vi.fn()
  createNarration(next).read(id, now)
  await vi.advanceTimersByTimeAsync(30000)
  expect(get).toHaveBeenCalledTimes(2)
  expect(next).not.toHaveBeenCalled()
  expect(vi.getTimerCount()).toBe(0)
})
