// 화면과 로그인 구현 사이의 약속. 실제 로그인은 ParentLoginClient를 구현해 끼운다.
export type LoginProvider = 'kakao' | 'google' | 'naver'

export interface LoginSessionResult {
  readonly provider: LoginProvider
  readonly accessToken: string
}

export interface ParentLoginClient {
  startLogin: (provider: LoginProvider, signal: AbortSignal) => Promise<LoginSessionResult>
}

// shortcut: 실제 로그인이 없어 항상 실패 화면(W-19C)으로 보낸다. 카카오·구글·네이버 연동 때 교체.
export const defaultParentLoginClient: ParentLoginClient = {
  startLogin: () => Promise.reject(new Error('로그인이 아직 연결되지 않았습니다.')),
}
