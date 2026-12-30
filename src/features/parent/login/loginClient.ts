// 화면과 로그인 구현 사이의 약속. 실제 로그인은 ParentLoginClient를 구현해 끼운다.
export type LoginProvider = 'kakao' | 'google' | 'naver'

export interface LoginSessionResult {
  readonly provider: LoginProvider
  readonly accessToken: string
  readonly refreshToken?: string
}

export interface ParentLoginClient {
  startLogin: (provider: LoginProvider, signal: AbortSignal) => Promise<LoginSessionResult>
}

/** 보호자가 로그인 창을 닫거나 동의하지 않음. 실패(W-19C)가 아니라 취소(W-19D)로 보여 준다 */
export class LoginCancelled extends Error {}
