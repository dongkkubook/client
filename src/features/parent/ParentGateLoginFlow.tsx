import { useState } from 'react'
import { PaperShell } from '../../components/paper'
import { gateStorage } from './gate/gateRules'
import { ParentGate, type ParentGateProps } from './gate/ParentGate'
import { ParentLogin, type ParentLoginProps } from './login/ParentLogin'
import { isLoginScreen, resolveInitialScreen, type ParentScreen } from './parentScreen'

type GateOptions = Pick<ParentGateProps, 'storage' | 'initialProblemIndex' | 'randomFn' | 'onExitToKidMode'>
type LoginOptions = Pick<ParentLoginProps, 'loginClient' | 'onPreviewStory' | 'onLoginSuccess'>
export interface ParentGateLoginFlowProps extends GateOptions, LoginOptions {
  initialScreen?: ParentScreen
  onVerified?: () => void
}

/** 부모 확인을 통과하면 로그인을 보인다. 둘의 내부 상태는 각 컴포넌트가 맡는다. */
export function ParentGateLoginFlow({
  storage = gateStorage,
  initialScreen,
  onVerified,
  initialProblemIndex,
  randomFn,
  onExitToKidMode,
  ...loginOptions
}: ParentGateLoginFlowProps) {
  const [firstScreen] = useState(() => initialScreen ?? resolveInitialScreen(window.location.search, import.meta.env.DEV))
  const [passed, setPassed] = useState(() => isLoginScreen(firstScreen) && storage.readLockoutUntil() === null)

  return (
    <PaperShell>
      {passed ? (
        <ParentLogin
          initialScreen={isLoginScreen(firstScreen) ? firstScreen : undefined}
          onBack={() => setPassed(false)}
          {...loginOptions}
        />
      ) : (
        <ParentGate
          storage={storage}
          initialScreen={isLoginScreen(firstScreen) ? undefined : firstScreen}
          initialProblemIndex={initialProblemIndex}
          randomFn={randomFn}
          onPass={onVerified ?? (() => setPassed(true))}
          onExitToKidMode={onExitToKidMode}
        />
      )}
    </PaperShell>
  )
}
