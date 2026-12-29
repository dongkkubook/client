import { currentRefresh } from './access'
import { apiRequest, apiUrl, publicRequest, readTokens } from './request'

/** 브라우저 창으로 열 소셜 로그인 주소 */
export function loginUrl(provider: 'kakao' | 'google' | 'naver', challenge: string, returnTo: string) {
  const url = apiUrl(`/v1/auth/${provider}/start`)
  url.search = new URLSearchParams({ challenge, return_to: returnTo }).toString()
  return url.href
}

export const exchangeCode = async (code: string, verifier: string, signal: AbortSignal) =>
  readTokens(await publicRequest('/v1/auth/login', { code, verifier }, signal))

/** 서버의 갱신 토큰을 끊는다. 실패해도 기기에서는 로그아웃하므로 오류를 내지 않는다 */
export async function logout(signal?: AbortSignal) {
  const send = async () => {
    const sent = currentRefresh()
    if (sent) await apiRequest('/v1/auth/logout', { method: 'POST', body: { refresh_token: sent }, signal })
    return sent
  }
  try {
    // 보내는 사이에 토큰이 갱신됐으면 새 토큰도 끊는다
    if ((await send()) !== currentRefresh()) await send()
  } catch {
    // 오프라인이거나 이미 만료됨
  }
}
