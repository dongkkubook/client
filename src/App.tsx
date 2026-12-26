import { Link, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom'
import PaperStage from './components/paper/PaperStage'
import { KidStage } from './features/kid'
import { PreviewStory } from './features/parent/PreviewStory'
import { ParentRoute } from './features/parent/ParentRoute'
import { sampleScene } from './stage-engine/scenes/sample'

export default function App() {
  const navigate = useNavigate()
  const { pathname, search, hash, state } = useLocation()

  function openParentGate(kidScreen: string | null) {
    // 뒤로 가기와 ‘아이 모드로’가 같은 아이 화면 기록을 사용한다.
    navigate({ pathname, search, hash }, { replace: true, state: { ...state, kidScreen } })
    navigate('/parent', { state: { fromKid: true } })
  }

  function returnToKid() {
    if (state?.fromKid) navigate(-1)
    else navigate('/kid', { replace: true })
  }

  return (
    <Routes>
      <Route
        path="/"
        element={
          <main
            className="flex min-h-dvh flex-col bg-[var(--border-scenery)] text-[var(--kids-ink-espresso)]"
            style={{ fontFamily: 'var(--font-family-parent)' }}
          >
            <header className="flex items-center justify-between gap-4 px-6 py-4">
              <div>
                <h1 className="text-3xl font-black">동꾸북</h1>
                <p className="text-sm font-medium text-[var(--parent-subtext-muted)]">아이의 그림과 목소리로 만드는 동화책</p>
              </div>
              <Link to="/kid" className="parent-btn-green ml-auto shrink-0 rounded-[18px] px-5 py-2.5 text-base font-bold">
                아이 모드
              </Link>
              <Link to="/parent" className="parent-btn-cream shrink-0 rounded-[18px] px-5 py-2.5 text-base font-bold">
                보호자 확인
              </Link>
            </header>
            <PaperStage scene={sampleScene} />
          </main>
        }
      />
      <Route path="/parent" element={<ParentRoute onExitToKidMode={returnToKid}
        onPreviewStory={() => navigate('/preview', { replace: true, state })} />} />
      <Route path="/preview" element={<PreviewStory onClose={returnToKid}
        onStart={() => navigate('/parent', { replace: true, state })} />} />
      <Route path="/kid/*" element={<KidStage onOpenParentGate={openParentGate} />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}
