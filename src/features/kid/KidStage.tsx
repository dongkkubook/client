import { useEffect, useRef } from 'react'
import { useParams } from 'react-router-dom'
import { PaperShell } from '../../components/paper'
import './kid.css'
import { createKidApp } from './kidApp'
import { HotSpots, Toast, Waiting } from './KidChrome'
import { resolveKidScreen } from './kidScreen'

export interface KidStageProps {
  /** 연결 자료의 { "open": "parentGate" }를 눌렀을 때. 지금은 자물쇠가 알림만 띄워 부르는 곳이 없다 */
  onOpenParentGate: () => void
}

/** 아이 화면 엔진(kidApp)을 감싸는 얇은 컴포넌트. 비율 맞춤과 세로 회전 안내는 PaperShell이 맡는다. */
export function KidStage({ onOpenParentGate }: KidStageProps) {
  const stageRef = useRef<HTMLDivElement>(null)
  const viewsRef = useRef<HTMLDivElement>(null)
  const openGateRef = useRef(onOpenParentGate)
  const screen = resolveKidScreen(useParams()['*'], import.meta.env.DEV)

  useEffect(() => {
    openGateRef.current = onOpenParentGate
  }, [onOpenParentGate])

  useEffect(() => {
    const stage = stageRef.current
    const views = viewsRef.current
    if (!stage || !views) return
    const app = createKidApp({ stage, views, onOpenParentGate: () => openGateRef.current() })
    app.open(screen)
    return app.dispose
  }, [screen])

  return (
    <PaperShell>
      <div ref={stageRef} data-testid="kid-stage" className="absolute inset-0 touch-none overflow-hidden text-[var(--text-primary)] select-none">
        <div ref={viewsRef} className="absolute inset-0" />
        <HotSpots />
        <Waiting />
        <Toast />
      </div>
    </PaperShell>
  )
}
