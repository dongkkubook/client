import { App } from '@capacitor/app'
import { Browser } from '@capacitor/browser'
import { Capacitor } from '@capacitor/core'

// AndroidManifest.xml과 서버의 LOGIN_RETURN_URLS에도 같은 주소가 있다
const APP_RETURN = 'com.dongkkubook.app://login'
const WEB_RETURN = '/login'
const CHANNEL = 'dongkkubook.login'

/** 로그인을 마치고 돌아올 주소 */
export const loginReturn = () => Capacitor.isNativePlatform() ? APP_RETURN : location.origin + WEB_RETURN

/** 로그인 창을 열고, 돌아온 주소에 든 값을 준다. 그냥 닫으면 undefined */
export async function openLogin(url: string, signal: AbortSignal): Promise<URLSearchParams | undefined> {
  signal.throwIfAborted()
  const cleanups: (() => unknown)[] = []
  try {
    return await new Promise((resolve, reject) => {
      signal.addEventListener('abort', () => reject(signal.reason), { once: true })
      if (!Capacitor.isNativePlatform()) {
        // 소셜 화면을 거치면 창끼리 연결이 끊길 수 있어서 opener 대신 채널로 받는다
        const channel = new BroadcastChannel(CHANNEL)
        cleanups.push(() => channel.close())
        channel.onmessage = ({ data }) => resolve(new URLSearchParams(String(data)))
        if (!window.open(url, 'dongkkubook-login', 'popup,width=480,height=720')) reject(new Error('로그인 창이 막혔습니다.'))
        return
      }
      const listening = [
        App.addListener('appUrlOpen', (opened) => {
          if (opened.url.startsWith(`${APP_RETURN}?`)) resolve(new URL(opened.url).searchParams)
        }),
        // 로그인을 마치고 돌아올 때도 창이 닫혔다고 알려 줘서, 주소가 올 때까지 조금 기다린다
        Browser.addListener('browserFinished', () => { setTimeout(resolve, 1000) }),
      ]
      cleanups.push(...listening.map((handle) => () => handle.then((it) => it.remove())))
      Promise.all(listening).then(() => Browser.open({ url })).catch(reject)
    })
  } finally {
    for (const cleanup of cleanups) cleanup()
  }
}

/** 브라우저에서 로그인 창이 돌아온 것이면 원래 창에 알리고 닫는다 */
export function returnFromLogin() {
  if (Capacitor.isNativePlatform() || location.pathname !== WEB_RETURN) return false
  const channel = new BroadcastChannel(CHANNEL)
  channel.postMessage(location.search)
  channel.close()
  // 주소에 든 코드를 방문 기록에 남기지 않는다
  history.replaceState(null, '', WEB_RETURN)
  document.body.textContent = '로그인을 확인했어요. 이 창을 닫아 주세요.'
  window.close()
  return true
}
