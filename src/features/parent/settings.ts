export type AccountStatus = 'active' | 'deleted'
/** 삭제 후 확인한 전체 계정의 ID 스냅샷. 이전 세대 ID는 차단하고 이후 신규 생성 ID는 허용한다. */
export type ContentSnapshot = {
  generation: number
  /** 호스트는 이 인증·삭제 세대에서 생성이 확인된 책만 해당 아이의 Set에 추가한다. 목록 응답 자체는 근거가 아니다. */
  books: ReadonlyMap<string, ReadonlySet<string>>
  voices: ReadonlySet<string>
}
export type SettingsClient = {
  /** 미적용이 확실할 때만 notApplied를 반환한다. */
  clearContents?: (signal: AbortSignal) => Promise<void | 'notApplied'>
  /** 해당 요청에 대한 확증만 허용한다. 목록이나 로그인 여부로 추론하지 않는다. */
  checkClearResult?: (signal: AbortSignal) => Promise<'cleared' | 'notApplied' | 'unknown'>
  /** 이전 읽기와 연결 캐시를 즉시 폐기하고 모든 아이의 책장과 음성을 새로 읽는다.
   * 인증 종료·중단 시 반영 금지. 삭제 전 시작한 모든 읽기를 무효화하고, 보지 않은 항목까지
   * 포함해 새 세대임을 확증할 수 없으면 거부한다. 재시도 시 읽기만 반복한다. */
  onContentsCleared?: (signal: AbortSignal, generation: number) => Promise<ContentSnapshot>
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
