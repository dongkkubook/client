import { useEffect, useRef, useState } from 'react'
import { LoginCancelled, type LoginProvider, type LoginSessionResult, type ParentLoginClient } from './loginClient'
import { ParentLoginView } from './ParentLoginView'
import { socialLogin } from './socialLogin'
import type { LoginScreen } from '../parentScreen'

export interface ParentLoginProps {
  initialScreen?: LoginScreen
  loginClient?: ParentLoginClient
  onBack: () => void
  onPreviewStory?: () => void
  onLoginSuccess?: (result: LoginSessionResult) => void
}

export function ParentLogin({
  initialScreen = 'W-19',
  loginClient = socialLogin,
  onBack,
  onPreviewStory,
  onLoginSuccess,
}: ParentLoginProps) {
  const [screen, setScreen] = useState<LoginScreen>(initialScreen)
  const [lastProvider, setLastProvider] = useState<LoginProvider>('kakao')
  const abortRef = useRef<AbortController | null>(null)

  useEffect(() => () => abortRef.current?.abort(), [])

  const start = (provider: LoginProvider) => {
    abortRef.current?.abort()
    const controller = new AbortController()
    abortRef.current = controller
    setLastProvider(provider)
    setScreen('W-19B')
    loginClient.startLogin(provider, controller.signal).then(
      (result) => {
        if (!controller.signal.aborted) onLoginSuccess?.(result)
      },
      (error) => {
        if (!controller.signal.aborted) setScreen(error instanceof LoginCancelled ? 'W-19D' : 'W-19C')
      },
    )
  }
  const cancel = () => {
    abortRef.current?.abort()
    setScreen('W-19D')
  }

  return (
    <ParentLoginView
      screen={screen}
      onSelectProvider={start}
      onCancelLogin={cancel}
      onRetryLogin={() => start(lastProvider)}
      onChooseOtherMethod={() => setScreen('W-19')}
      onBack={() => (screen === 'W-19D' ? setScreen('W-19') : onBack())}
      onPreviewStory={onPreviewStory}
    />
  )
}
