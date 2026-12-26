import { useEffect, useRef, useSyncExternalStore } from 'react'
import { useKid } from './kidStore'
import { HOME } from './layers/screens/home'
import { startScreen } from './layers/screens/loading'
import { useLocation, useParams } from 'react-router-dom'
import { PaperShell, useIsPortrait } from '../../components/paper'
import PaperStage from '../../components/paper/PaperStage'
import { useSession } from '../../stores/session'
import './kid.css'
import { HOME_BASE } from './data'
import { demoBooks } from './data/books'
import { homeFriend } from './data/friendPicks'
import { createKidApp } from './kidApp'
import { HotSpots, Toast, Waiting } from './KidChrome'
import { resolveKidScreen } from './kidScreen'

const watchHidden = (onChange: () => void) => {
  document.addEventListener('visibilitychange', onChange)
  return () => document.removeEventListener('visibilitychange', onChange)
}

export interface KidStageProps {
  /** 연결 자료의 { "open": "parentGate" }를 눌렀을 때. 취소 시 복귀할 화면을 전달한다. */
  onOpenParentGate: (screen: string | null) => void
}

/** 아이 화면 엔진(kidApp)을 감싸는 얇은 컴포넌트. 비율 맞춤과 세로 회전 안내는 PaperShell이 맡는다. */
export function KidStage({ onOpenParentGate }: KidStageProps) {
  const stageRef = useRef<HTMLDivElement>(null)
  const viewsRef = useRef<HTMLDivElement>(null)
  const appRef = useRef<ReturnType<typeof createKidApp> | null>(null)
  const openGateRef = useRef(onOpenParentGate)
  // 세로 안내에서도 홈에 서 있는 친구가 말한다. 친구 자료가 생겨 친구가 없을 수 있게 되면, 그때는 비워 토끼 친구가 말하게 한다
  const { name: friend, key } = useKid((s) => homeFriend(s.vars))
  const hidden = useSyncExternalStore(watchHidden, () => document.hidden)
  /** 태블릿을 세워 들었거나 다른 앱으로 나가 화면을 보고 있지 않다 */
  const away = useIsPortrait() || hidden
  const resume = useLocation().state?.kidScreen
  const name = useParams()['*']
  const child = useSession((state) => (state.profile as { id: string } | null)?.id)
  const story = useKid((state) => state.stage)
  const screen = resume === HOME || resume === startScreen ? resume : resolveKidScreen(name, import.meta.env.DEV)

  useEffect(() => {
    openGateRef.current = onOpenParentGate
  }, [onOpenParentGate])

  useEffect(() => {
    const stage = stageRef.current
    const views = viewsRef.current
    if (!stage || !views) return
    const app = createKidApp({
      stage,
      views,
      books: demoBooks(window.location.search, import.meta.env.DEV),
      onOpenParentGate: () => openGateRef.current(useKid.getState().cur),
    })
    appRef.current = app
    app.open(screen)
    return app.dispose
    // 아이 화면을 연 채 아이가 바뀌면 새로 열어, 앞 아이가 정한 친구가 남지 않게 한다
  }, [screen, child])

  // 앱을 새로 만든 뒤에도 알려야 하므로 위의 효과보다 뒤에 둔다
  useEffect(() => appRef.current?.hold(away), [away, screen, child])

  return (
    <PaperShell friend={{ name: friend, image: `${HOME_BASE}friend${key ? `-${key}` : ''}.webp` }}>
      <div ref={stageRef} data-testid="kid-stage" className="absolute inset-0 touch-none overflow-hidden text-[var(--text-primary)] select-none">
        {story && <div className="absolute inset-0 flex"><PaperStage {...story} /></div>}
        <div ref={viewsRef} className="absolute inset-0" />
        <HotSpots />
        <Waiting />
        <Toast />
      </div>
    </PaperShell>
  )
}
