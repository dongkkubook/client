import { exchangeCode, loginUrl } from '../../../api/authClient'
import { loginReturn, openLogin } from '../../../native/loginWindow'
import { LoginCancelled, type ParentLoginClient } from './loginClient'

const base64url = (bytes: Uint8Array) =>
  btoa(String.fromCharCode(...bytes)).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '')

/** 서버가 소셜 로그인을 대신 확인한다. 앱은 창을 열고, 받아 온 코드를 토큰으로 바꾼다 */
export const socialLogin: ParentLoginClient = {
  async startLogin(provider, signal) {
    // 돌아오는 주소를 다른 앱이 가로채도 verifier가 없으면 토큰을 받지 못한다
    const verifier = base64url(crypto.getRandomValues(new Uint8Array(32)))
    const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier))
    const back = await openLogin(loginUrl(provider, base64url(new Uint8Array(hash)), loginReturn()), signal)
    const error = back?.get('error')
    if (!back || error === 'LOGIN_CANCELLED') throw new LoginCancelled()
    const code = back.get('code')
    if (error || !code) throw new Error(error ?? '로그인 코드가 없습니다.')
    return { provider, ...(await exchangeCode(code, verifier, signal)) }
  },
}
