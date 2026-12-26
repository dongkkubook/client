import { useEffect, useState } from 'react'
import {
  GATE_PROBLEMS,
  LOCKOUT_SECONDS,
  MAX_GATE_ATTEMPTS,
  pickRandomProblemIndex,
  gateStorage,
} from './gateRules'
import { ParentGateView } from './ParentGateView'
import type { GateScreen } from '../parentScreen'

export interface ParentGateProps {
  storage?: typeof gateStorage
  initialScreen?: GateScreen
  initialProblemIndex?: number
  randomFn?: () => number
  onPass: () => void
  onExitToKidMode?: () => void
  exitLabel?: string
}

const lockoutFromNow = () => Date.now() + LOCKOUT_SECONDS * 1000

export function ParentGate({ storage = gateStorage, initialScreen, initialProblemIndex, randomFn, onPass, onExitToKidMode, exitLabel }: ParentGateProps) {
  const { readLockoutUntil, readWrongAttempts, writeLockoutUntil, writeWrongAttempts } = storage
  const [problemIndex, setProblemIndex] = useState(() => initialProblemIndex ?? pickRandomProblemIndex(undefined, randomFn))
  const [digits, setDigits] = useState('')
  const [isWrong, setIsWrong] = useState(initialScreen === 'W-18B')
  const [lockedUntil, setLockedUntil] = useState(() => readLockoutUntil() ?? (initialScreen === 'W-18C' ? lockoutFromNow() : null))
  const [now, setNow] = useState(Date.now)

  useEffect(() => {
    if (lockedUntil === null) return
    const timer = window.setInterval(() => {
      setNow(Date.now())
      if (Date.now() < lockedUntil) return
      writeLockoutUntil(null)
      setLockedUntil(null)
      setIsWrong(false)
    }, 250)
    return () => window.clearInterval(timer)
  }, [lockedUntil, writeLockoutUntil])

  const submit = () => {
    if (digits.length < 2) return
    setDigits('')
    if (digits === GATE_PROBLEMS[problemIndex].answer) {
      writeWrongAttempts(0)
      onPass()
      return
    }
    setProblemIndex(pickRandomProblemIndex(problemIndex, randomFn))
    const attempts = readWrongAttempts() + 1
    if (attempts < MAX_GATE_ATTEMPTS) {
      writeWrongAttempts(attempts)
      setIsWrong(true)
      return
    }
    const until = lockoutFromNow()
    writeWrongAttempts(0)
    writeLockoutUntil(until)
    setNow(Date.now())
    setLockedUntil(until)
  }

  return (
    <ParentGateView
      screen={lockedUntil !== null ? 'W-18C' : isWrong ? 'W-18B' : 'W-18'}
      problem={GATE_PROBLEMS[problemIndex]}
      digits={digits}
      remainingSeconds={lockedUntil === null ? 0 : Math.ceil((lockedUntil - now) / 1000)}
      onDigit={(digit) => setDigits((prev) => (prev.length < 2 ? prev + digit : prev))}
      onBackspace={() => setDigits((prev) => prev.slice(0, -1))}
      onSubmit={submit}
      onExitToKidMode={onExitToKidMode}
      exitLabel={exitLabel}
    />
  )
}
