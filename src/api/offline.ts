import { ApiError } from './request'

/** docs의 W-27 */
export const OFFLINE = '인터넷 구름이 잠시 쉬고 있어요'
/** 다시 하면 될 수도 있는 실패 */
export const passing = (error: unknown) => error instanceof ApiError && (error.code === 'NETWORK_ERROR' || error.code === 'TIMEOUT' || error.status === 429 || error.status >= 500)
/** 늦을 뿐이면(TIMEOUT) 답이 올 때까지 다시 부른다. 그동안 로딩창이 떠 있다 */
export const patiently = async <T>(ask: () => Promise<T>, signal: AbortSignal): Promise<T> => {
  for (;;) {
    try {
      return await ask()
    } catch (error) {
      if (signal.aborted || !(error instanceof ApiError) || error.code !== 'TIMEOUT') throw error
    }
  }
}
