import { useEffect, useRef, useState } from 'react'
import { useKid } from './kidStore'
import { HOME } from './layers/screens/home'
import { startScreen } from './layers/screens/loading'
import { useLocation, useParams } from 'react-router-dom'
import { PaperShell } from '../../components/paper'
import './kid.css'
import { HOME_BASE } from './data'
import { useSession } from '../../stores/session'
import type { ChildProfile } from '../parent/ChildProfiles'
import type { ShelfBook } from '../parent/BookShelf'
import { BookReader } from '../parent/BookReader'
import { useChildLibrary } from './useChildLibrary'
import { homeFriend } from './data/friendPicks'
import { createKidApp } from './kidApp'
import { HotSpots, Toast, Waiting } from './KidChrome'
import { resolveKidScreen } from './kidScreen'

export interface KidStageProps {
  /** 연결 자료의 { "open": "parentGate" }를 눌렀을 때. 취소 시 복귀할 화면을 전달한다. */
  onOpenParentGate: (screen: string | null) => void
}

/** 아이 화면 엔진(kidApp)을 감싸는 얇은 컴포넌트. 비율 맞춤과 세로 회전 안내는 PaperShell이 맡는다. */
export function KidStage(props: KidStageProps) {
  const childId = useSession(s => (s.profile as ChildProfile | null)?.id)
  return <ChildStage key={childId} childId={childId} {...props} />
}

function ChildStage({ onOpenParentGate, childId }: KidStageProps & { childId?: string }) {
  const stageRef = useRef<HTMLDivElement>(null)
  const viewsRef = useRef<HTMLDivElement>(null)
  const openGateRef = useRef(onOpenParentGate)
  // 세로 안내에서도 홈에 서 있는 친구가 말한다. 친구 자료가 생겨 친구가 없을 수 있게 되면, 그때는 비워 토끼 친구가 말하게 한다
  const { name: friend, key } = useKid((s) => homeFriend(s.vars))
  const resume = useLocation().state?.kidScreen
  const name = useParams()['*']
  const screen = resume === HOME || resume === startScreen ? resume : resolveKidScreen(name, import.meta.env.DEV)

  const { library, failed, retry } = useChildLibrary(childId, screen)
  const [reading, setReading] = useState<ShelfBook | null>(null)
  const openBook = reading && library?.books.some(b => typeof b !== 'string' && b.id === reading.id) ? reading : null

  useEffect(() => {
    openGateRef.current = onOpenParentGate
  }, [onOpenParentGate])

  useEffect(() => {
    const stage = stageRef.current
    const views = viewsRef.current
    if (!stage || !views || !library) return
    const app = createKidApp({
      stage,
      views,
      books: library.books,
      onReadBook: setReading,
      onOpenParentGate: () => openGateRef.current(useKid.getState().cur),
    })
    app.open(library.screen)
    return app.dispose
  }, [library])

  if (!library) return <PaperShell>
    <div className="grid size-full place-content-center justify-items-center gap-5 text-2xl font-bold">
      {failed ? <>
        <p role="alert">책장을 불러오지 못했어요.</p>
        <button className="parent-btn-green rounded-2xl px-10 py-4" onClick={retry}>다시 시도</button>
        <button className="parent-btn-cream rounded-2xl px-10 py-4" onClick={() => onOpenParentGate(screen)}>부모 모드</button>
      </> : <p role="status">책장을 불러오고 있어요.</p>}
    </div>
  </PaperShell>

  return <>
    <div inert={!!openBook} className={openBook ? 'hidden' : 'contents'}>
    <PaperShell friend={{ name: friend, image: `${HOME_BASE}friend${key ? `-${key}` : ''}.webp` }}>
      <div ref={stageRef} data-testid="kid-stage" className="absolute inset-0 touch-none overflow-hidden text-[var(--text-primary)] select-none">
        <div ref={viewsRef} className="absolute inset-0" />
        <HotSpots />
        <Waiting />
        <Toast />
      </div>
    </PaperShell>
    </div>
    {openBook && childId && <BookReader book={openBook} childId={childId} onClose={() => setReading(null)} />}
  </>
}
