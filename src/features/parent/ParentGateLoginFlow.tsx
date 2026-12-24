import { useEffect, useRef, useState } from 'react'
import { readLockoutUntil } from './gateRules'
import { ParentGate, type ParentGateProps } from './ParentGate'
import { ParentLogin, type ParentLoginProps } from './ParentLogin'
import { isLoginScreen, resolveInitialScreen, type ParentScreen } from './parentScreen'

type GateOptions = Pick<ParentGateProps, 'initialProblemIndex' | 'randomFn' | 'onExitToKidMode'>
type LoginOptions = Pick<ParentLoginProps, 'loginClient' | 'onPreviewStory' | 'onLoginSuccess'>
export interface ParentGateLoginFlowProps extends GateOptions, LoginOptions {
  initialScreen?: ParentScreen
}

const CANVAS_W = 1194
const CANVAS_H = 834

/** 부모 확인을 통과하면 로그인을 보인다. 둘의 내부 상태는 각 컴포넌트가 맡는다. */
export function ParentGateLoginFlow({
  initialScreen,
  initialProblemIndex,
  randomFn,
  onExitToKidMode,
  ...loginOptions
}: ParentGateLoginFlowProps) {
  const [firstScreen] = useState(() => initialScreen ?? resolveInitialScreen(window.location.search, import.meta.env.DEV))
  const [passed, setPassed] = useState(() => isLoginScreen(firstScreen) && readLockoutUntil() === null)
  const viewportRef = useRef<HTMLElement>(null)
  const [scale, setScale] = useState(1)

  useEffect(() => {
    const updateScale = () => {
      const box = viewportRef.current
      if (!box) return
      const style = getComputedStyle(box)
      const w = box.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight)
      const h = box.clientHeight - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom)
      setScale(w > 0 && h > 0 ? Math.min(w / CANVAS_W, h / CANVAS_H) : 1)
    }
    updateScale()
    window.addEventListener('resize', updateScale)
    return () => window.removeEventListener('resize', updateScale)
  }, [])

  return (
    <main ref={viewportRef} className="parent-stage-viewport flex h-dvh w-screen items-center justify-center overflow-hidden">
      <div className="relative shrink-0" style={{ width: CANVAS_W * scale, height: CANVAS_H * scale }}>
        <div
          data-testid="parent-stage"
          className="relative overflow-hidden bg-[var(--border-scenery)]"
          style={{ width: CANVAS_W, height: CANVAS_H, transform: `scale(${scale})`, transformOrigin: 'top left' }}
        >
          {passed ? (
            <ParentLogin
              initialScreen={isLoginScreen(firstScreen) ? firstScreen : undefined}
              onBack={() => setPassed(false)}
              {...loginOptions}
            />
          ) : (
            <ParentGate
              initialScreen={isLoginScreen(firstScreen) ? undefined : firstScreen}
              initialProblemIndex={initialProblemIndex}
              randomFn={randomFn}
              onPass={() => setPassed(true)}
              onExitToKidMode={onExitToKidMode}
            />
          )}
        </div>
      </div>
    </main>
  )
}
