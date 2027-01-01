import { passing, wait } from './offline'
import { childPath } from './profileClient'
import { ApiError, apiStream } from './request'

/** 알림이 없을 때 다시 물어보는 간격(ms) */
const POLL_MS = 1000
const RETRY_MS = 3000
/** 서버는 15초마다 빈 신호를 보낸다. 이만큼(ms) 조용하면 끊긴 것이다 */
const SILENT_MS = 40_000

type Connect = (childId: string, signal: AbortSignal) => Promise<ReadableStream<Uint8Array>>
const connectTo: Connect = (childId, signal) => apiStream(`${childPath(childId)}/events`, signal)

/** SSE 글에서 알림을 하나씩 꺼낸다 */
async function* messages(body: ReadableStream<Uint8Array>, signal: AbortSignal) {
  const reader = body.getReader()
  const decoder = new TextDecoder()
  let text = ''
  try {
    for (;;) {
      let timer: ReturnType<typeof setTimeout> | undefined
      const silent = new Promise<never>((_, fail) => { timer = setTimeout(() => fail(new Error('알림이 끊김')), SILENT_MS) })
      const { done, value } = await Promise.race([reader.read(), silent]).finally(() => clearTimeout(timer))
      signal.throwIfAborted()
      if (done) return
      text = (text + decoder.decode(value, { stream: true })).replace(/\r\n/g, '\n')
      const blocks = text.split('\n\n')
      text = blocks.pop()!
      for (const block of blocks) {
        const field = (name: string) => block.split('\n').find((line) => line.startsWith(`${name}:`))?.slice(name.length + 1).trim()
        const event = field('event')
        if (event) yield { event, data: field('data') ?? '' }
      }
    }
  } finally {
    void reader.cancel().catch(() => {})
  }
}

/** 장면이 바뀌었다는 서버의 알림(SSE). 무엇이 바뀌었는지만 오므로 내용은 장면을 다시 읽는다. 연결하지 못하면 1초마다 물어보는 것과 같다 */
export function createSceneNews(connect = connectTo) {
  let line: AbortController | undefined
  let connected = false
  let count = 0
  /** 끊긴 사이의 일은 알 수 없어, 모든 장면에 소식이 있다고 본다 */
  let all = 0
  const heard = new Map<string, number>()
  const read = new Map<string, number>()
  const waiting = new Set<() => void>()

  const tell = (id?: string) => {
    count++
    if (id) heard.set(id, count)
    else all = count
    recheck()
  }
  const recheck = () => { for (const check of [...waiting]) check() }
  const isNew = (id: string) => Math.max(all, heard.get(id) ?? 0) > (read.get(id) ?? 0)

  const listen = async (childId: string, signal: AbortSignal) => {
    while (!signal.aborted) {
      try {
        for await (const { event, data } of messages(await connect(childId, signal), signal)) {
          if (event === 'sync') {
            connected = true
            tell()
          } else if (event === 'scene.updated') tell(JSON.parse(data).scene_id)
        }
      } catch (error) {
        if (signal.aborted) return
        // 권한이 없거나 없는 주소면 다시 해도 같다
        if (error instanceof ApiError && !passing(error)) return
      }
      if (signal.aborted) return
      if (connected) {
        connected = false
        tell()
      }
      await wait(RETRY_MS, signal).catch(() => {})
    }
  }
  const close = () => {
    line?.abort()
    line = undefined
    connected = false
    recheck()
  }

  return {
    open(childId: string) {
      close()
      line = new AbortController()
      void listen(childId, line.signal)
    },
    close,
    /** 장면을 읽기 바로 전에 부른다. 읽는 사이에 온 소식을 놓치지 않는다 */
    reading: (id: string) => void read.set(id, count),
    /** 마지막으로 읽은 뒤의 소식을 기다린다. 소식이 없어도 1초 뒤에는 끝난다. slow는 연결돼 있을 때 대신 쓸 시간(ms) */
    async next(id: string, signal: AbortSignal, slow = POLL_MS) {
      signal.throwIfAborted()
      const began = performance.now()
      await new Promise<void>((done, fail) => {
        let timer: ReturnType<typeof setTimeout> | undefined
        const finish = (end: () => void) => {
          clearTimeout(timer)
          waiting.delete(check)
          signal.removeEventListener('abort', abort)
          end()
        }
        const abort = () => finish(() => fail(signal.reason))
        const check = () => {
          if (isNew(id)) return finish(done)
          clearTimeout(timer)
          timer = setTimeout(() => finish(done), Math.max(0, began + (connected ? slow : POLL_MS) - performance.now()))
        }
        signal.addEventListener('abort', abort, { once: true })
        waiting.add(check)
        check()
      })
      read.set(id, count)
    },
  }
}

export const sceneNews = createSceneNews()
