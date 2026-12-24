import { useEffect, useRef, useState } from 'react'
import { ParentGateView } from './ParentGateView'
import { ParentLoginView } from './ParentLoginView'
import { defaultParentLoginClient, GATE_PROBLEMS, LOCKOUT_SECONDS, MAX_GATE_ATTEMPTS, parseInitialParentScreen, PREVIEW_LOCKOUT_REMAINING, type LoginProvider, type LoginSessionResult, type ParentLoginClient, type ParentScreen } from './parentGateAuth'

export interface ParentGateLoginFlowProps {
  initialScreen?: ParentScreen; loginClient?: ParentLoginClient
  onExitToKidMode?: () => void; onPreviewStory?: () => void; onLoginSuccess?: (result: LoginSessionResult) => void
}
const CANVAS_W = 1194, CANVAS_H = 834

export function ParentGateLoginFlow({ initialScreen, loginClient = defaultParentLoginClient, onExitToKidMode, onPreviewStory, onLoginSuccess }: ParentGateLoginFlowProps) {
  const startScreen = initialScreen ?? parseInitialParentScreen(typeof window !== 'undefined' ? window.location.search : '')
  const viewportRef = useRef<HTMLDivElement>(null), abortRef = useRef<AbortController | null>(null), attemptIdRef = useRef(0)
  const [scale, setScale] = useState(1)
  const [screen, setScreen] = useState<ParentScreen>(startScreen)
  const [problemIndex, setProblemIndex] = useState(startScreen === 'W-18B' ? 1 : 0)
  const [digits, setDigits] = useState(''), [wrongAttempts, setWrongAttempts] = useState(0)
  const [remainingSeconds, setRemainingSeconds] = useState(startScreen === 'W-18C' ? PREVIEW_LOCKOUT_REMAINING : LOCKOUT_SECONDS)
  const [lastProvider, setLastProvider] = useState<LoginProvider>('kakao')
  const problem = GATE_PROBLEMS[problemIndex % GATE_PROBLEMS.length]

  useEffect(() => {
    const updateScale = () => {
      const box = viewportRef.current, s = box ? getComputedStyle(box) : null
      const w = (box?.clientWidth || window.innerWidth) - (parseFloat(s?.paddingLeft ?? '0') + parseFloat(s?.paddingRight ?? '0'))
      const h = (box?.clientHeight || window.innerHeight) - (parseFloat(s?.paddingTop ?? '0') + parseFloat(s?.paddingBottom ?? '0'))
      setScale(w > 0 && h > 0 ? Math.min(w / CANVAS_W, h / CANVAS_H) : 1)
    }
    updateScale(); window.addEventListener('resize', updateScale); return () => window.removeEventListener('resize', updateScale)
  }, [])
  useEffect(() => () => { abortRef.current?.abort() }, [])
  useEffect(() => {
    if (screen !== 'W-18C') return
    const timer = window.setInterval(() => setRemainingSeconds((prev) => {
      if (prev <= 1) { window.clearInterval(timer); setScreen('W-18'); return LOCKOUT_SECONDS }
      return prev - 1
    }), 1000)
    return () => window.clearInterval(timer)
  }, [screen])

  const handleSubmit = () => {
    if (digits.length < 2) return
    if (digits === problem.answer) { setDigits(''); setWrongAttempts(0); setScreen('W-19'); return }
    const next = wrongAttempts + 1; setDigits(''); setProblemIndex((i) => (i + 1) % GATE_PROBLEMS.length)
    if (next >= MAX_GATE_ATTEMPTS) { setWrongAttempts(0); setRemainingSeconds(LOCKOUT_SECONDS); setScreen('W-18C'); return }
    setWrongAttempts(next); setScreen('W-18B')
  }
  const startProviderLogin = (provider: LoginProvider) => {
    abortRef.current?.abort(); const controller = new AbortController(); const id = ++attemptIdRef.current
    abortRef.current = controller; setLastProvider(provider); setScreen('W-19B')
    loginClient.startLogin(provider, controller.signal).then(
      (res) => { if (attemptIdRef.current === id && !controller.signal.aborted) onLoginSuccess?.(res) },
      () => { if (attemptIdRef.current === id && !controller.signal.aborted) setScreen('W-19C') },
    )
  }
  const cancelLogin = () => { attemptIdRef.current += 1; abortRef.current?.abort(); setScreen('W-19D') }
  const handleBack = () => { if (screen === 'W-19D') { setScreen('W-19'); return } setDigits(''); setWrongAttempts(0); setScreen('W-18') }
  const isGate = screen === 'W-18' || screen === 'W-18B' || screen === 'W-18C'

  return (
    <main ref={viewportRef} className="parent-stage-viewport flex h-dvh w-screen items-center justify-center overflow-hidden">
      <div className="relative shrink-0" style={{ width: CANVAS_W * scale, height: CANVAS_H * scale }}>
        <div data-testid="parent-stage" data-screen={screen} className="relative overflow-hidden bg-[var(--border-scenery)]" style={{ width: CANVAS_W, height: CANVAS_H, transform: `scale(${scale})`, transformOrigin: 'top left' }}>
          {isGate
            ? <ParentGateView screen={screen} problem={problem} digits={digits} remainingSeconds={remainingSeconds} onDigit={(d) => setDigits((p) => (p.length < 2 ? p + d : p))} onBackspace={() => setDigits((p) => p.slice(0, -1))} onSubmit={handleSubmit} onExitToKidMode={onExitToKidMode} />
            : <ParentLoginView screen={screen} onSelectProvider={startProviderLogin} onCancelLogin={cancelLogin} onRetryLogin={() => startProviderLogin(lastProvider)} onChooseOtherMethod={() => setScreen('W-19')} onBack={handleBack} onPreviewStory={onPreviewStory} />}
        </div>
      </div>
    </main>
  )
}
