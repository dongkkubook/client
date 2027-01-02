import { passing, type Keep } from '../../api/offline'
import { ApiError } from '../../api/request'
import { sceneNews } from '../../api/sceneNews'
import type { Scene, StoryClient } from '../../api/storyClient'

/** 기한이 지나면 진행 중인 조회와 무관하게 대체를 확정한다. */
export async function until<T>(deadline: number, signal: AbortSignal, job: (active: AbortSignal) => Promise<T>) {
  signal.throwIfAborted()
  const remaining = deadline - performance.now()
  if (remaining <= 0) return
  const controller = new AbortController()
  const abort = () => controller.abort()
  signal.addEventListener('abort', abort, { once: true })
  const timer = setTimeout(abort, remaining)
  const stopped = new Promise<undefined>(resolve => controller.signal.addEventListener('abort', () => resolve(undefined), { once: true }))
  try {
    return await Promise.race([job(controller.signal), stopped])
  } finally {
    clearTimeout(timer)
    signal.removeEventListener('abort', abort)
    abort()
  }
}

// keep은 재연결 안내를 마친 뒤 끝난다. 그동안 받은 장면의 파일은 바로 준비할 수 있다.
export function readAhead<T>(ask: () => Promise<T>, keep: Keep, signal: AbortSignal, stuck: () => boolean) {
  return new Promise<{ result: T; done: Promise<void> }>((resolve, reject) => {
    const done = keep(async () => {
      const result = await ask()
      signal.throwIfAborted()
      resolve({ result, done })
    }, signal, { stuck })
    done.catch(reject)
  })
}

export function pollReady(scene: Scene, signal: AbortSignal, keep: Keep, stuck: () => boolean, client: StoryClient, initial: Promise<void>) {
  const polling = new AbortController()
  const abort = () => polling.abort()
  signal.addEventListener('abort', abort, { once: true })
  let pending: Promise<Scene> | undefined
  let offline = false
  let failure: unknown
  let awake = initial
  const refresh = async () => {
    await awake
    await sceneNews.next(scene.id, polling.signal)
    const { result: fresh, done } = await readAhead(async () => {
      try {
        return await client.scene(scene.id, polling.signal)
      } catch (error) {
        if (passing(error)) offline = true
        throw error
      }
    }, keep, polling.signal, stuck)
    awake = done
    polling.signal.throwIfAborted()
    if (fresh.id !== scene.id || fresh.scene_no !== scene.scene_no || fresh.status !== 'ready' || fresh.lines[0] !== scene.lines[0]) throw new ApiError('INVALID_RESPONSE')
    offline = false
    return fresh
  }
  const next = () => pending ??= refresh().catch(error => {
    failure = error
    throw error
  }).finally(() => { pending = undefined })
  return {
    next,
    // 이전 그림 조회에서 발견한 단절도 현재 장면을 다시 확인해야 풀린다.
    disconnected() { offline = true },
    async recovered() {
      if (failure) throw failure
      if (offline) await next()
      await awake
    },
    stop() {
      signal.removeEventListener('abort', abort)
      abort()
    },
  }
}
