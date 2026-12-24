import { Link, Navigate, Route, Routes, useNavigate } from 'react-router-dom'
import PaperStage from './components/paper/PaperStage'
import { ParentChildProfileFlow, ParentGateLoginFlow } from './features/parent'
import { sampleScene } from './stage-engine/scenes/sample'

export default function App() {
  const navigate = useNavigate()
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
              <Link to="/parent" className="parent-btn-cream shrink-0 rounded-[18px] px-5 py-2.5 text-base font-bold">
                보호자 확인
              </Link>
            </header>
            <PaperStage scene={sampleScene} />
          </main>
        }
      />
      <Route path="/parent" element={<ParentGateLoginFlow onExitToKidMode={() => navigate('/')} onPreviewStory={() => navigate('/')} />} />
      <Route path="/parent/children" element={<ParentChildProfileFlow onExitToKidMode={() => navigate('/')} />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}
