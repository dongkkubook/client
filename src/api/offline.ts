import { ApiError } from './request'

/** docs의 W-27 */
export const OFFLINE = '인터넷 구름이 잠시 쉬고 있어요'
/** 다시 하면 될 수도 있는 실패 */
export const passing = (error: unknown) => error instanceof ApiError && (error.code === 'NETWORK_ERROR' || error.code === 'TIMEOUT' || error.status === 429 || error.status >= 500)
