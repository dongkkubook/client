export type AccountStatus = 'active' | 'deleted'
export type SettingsClient = {
  /** 미적용이 확실할 때만 notApplied를 반환한다. */
  clearContents?: (signal: AbortSignal) => Promise<void | 'notApplied'>
  ownsPreview?: (url: string) => boolean
  logout: (signal?: AbortSignal) => Promise<void>
  withdraw: (signal?: AbortSignal) => Promise<void>
  checkAccountStatus?: (signal?: AbortSignal) => Promise<AccountStatus>
}
export class SettingsRequestError extends Error {
  readonly uncertain: boolean
  constructor(message: string, options?: { uncertain?: boolean; cause?: unknown }) {
    super(message, options?.cause !== undefined ? { cause: options.cause } : undefined)
    this.name = 'SettingsRequestError'
    this.uncertain = Boolean(options?.uncertain)
  }
}
export function isUncertainSettingsError(error: unknown): boolean {
  if (error instanceof SettingsRequestError) return error.uncertain
  if (error instanceof TypeError) return true
  if (typeof error !== 'object' || error === null) return false
  if ('uncertain' in error && (error as { uncertain?: unknown }).uncertain === true) return true
  return 'name' in error && ['AbortError', 'TimeoutError', 'TypeError'].includes(String((error as { name?: unknown }).name))
}
const unlinked = () => Promise.reject(new Error('설정 API가 아직 연결되지 않았습니다.'))
export const defaultSettingsClient: SettingsClient = { logout: unlinked, withdraw: unlinked }
