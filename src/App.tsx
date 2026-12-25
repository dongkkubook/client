import { Link, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom'
import PaperStage from './components/paper/PaperStage'
import { KidStage } from './features/kid'
import { ParentGateLoginFlow } from './features/parent'
import { sampleScene } from './stage-engine/scenes/sample'

export default function App() {
  const navigate = useNavigate()
  const { state } = useLocation()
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
      <Route path="/parent" element={<ParentGateLoginFlow onExitToKidMode={() => navigate('/kid', { replace: true, state: { kidScreen: state?.kidScreen } })} onPreviewStory={() => navigate('/')} />} />
      <Route path="/kid/*" element={<KidStage onOpenParentGate={kidScreen => navigate('/parent', { replace: true, state: { kidScreen } })} />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}
