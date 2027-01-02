import { ApiError } from './request'

/** docs의 W-27 */
export const OFFLINE = '인터넷 구름이 잠시 쉬고 있어요'
/** 인터넷이 끊겼거나 너무 느리다. 서버가 거절했거나(4xx) 고장 났으면(5xx) 답을 읽지 못했어도 끊긴 것이 아니다 */
export const lost = (error: unknown) => error instanceof ApiError && error.status < 400 && (error.code === 'NETWORK_ERROR' || error.code === 'TIMEOUT')
/** 다시 하면 될 수도 있는 실패. 서버가 잠깐 안 되는 것도 든다 */
export const passing = (error: unknown) => lost(error) || (error instanceof ApiError && (error.status === 429 || error.status >= 500))

export const wait = (ms: number, signal: AbortSignal) =>
  new Promise<void>((done, fail) => {
    signal.throwIfAborted()
    const abort = () => { clearTimeout(timer); fail(signal.reason) }
    const timer = setTimeout(() => {
      signal.removeEventListener('abort', abort)
      done()
    }, ms)
    signal.addEventListener('abort', abort, { once: true })
  })

/** 끊겼을 때 다시 해 보는 간격(ms) */
const RETRY_MS = 3000
/** 다시 이어진 뒤 구름이 깨는 것을 보여 주는 시간(ms) */
export const AWAKE_MS = 2500

/** 구름 화면(app/RestingCloud.tsx): lost 인터넷이 끊겨 쉰다, broken 서버가 안 되어 쉰다, awake 다시 이어져 깼다 */
export type Cloud = 'lost' | 'broken' | 'awake'
type Waits = {
  /** 아이가 이것 때문에 멈춰 있는지. 아니면 구름을 띄우지 않고 뒤에서 다시 한다 */
  stuck?: () => boolean
  /** 될 때까지 다시 할 실패 */
  when?: (error: unknown) => boolean
}

/** 될 때까지 다시 하고, 그동안 구름 화면을 띄운다. 떠나면(signal) 구름도 걷는다 */
export const createKeep = (show: (cloud: Cloud | null) => void) =>
  async <T>(ask: () => Promise<T>, signal: AbortSignal, { stuck = () => true, when = passing }: Waits = {}): Promise<T> => {
    let shown = false
    try {
      for (;;) {
        try {
          const result = await ask()
          signal.throwIfAborted()
          if (shown) {
            show('awake')
            await wait(AWAKE_MS, signal)
          }
          return result
        } catch (error) {
          signal.throwIfAborted()
          if (!when(error)) throw error
          if (shown || stuck()) {
            shown = true
            show(lost(error) ? 'lost' : 'broken')
          }
        }
        await wait(RETRY_MS, signal)
      }
    } finally {
      if (shown) show(null)
    }
  }
export type Keep = ReturnType<typeof createKeep>
