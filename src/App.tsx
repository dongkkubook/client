import { Route, Routes, useLocation, useNavigate } from 'react-router-dom'
import PaperStage from './components/paper/PaperStage'
import { KidStage } from './features/kid'
import { ParentGateLoginFlow } from './features/parent'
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
    else navigate('/', { replace: true })
  }

  return (
    <Routes>
      {import.meta.env.DEV && (
        <Route
          path="/stage"
          element={
            <main className="flex min-h-dvh flex-col bg-[var(--border-scenery)] text-[var(--kids-ink-espresso)]">
              <PaperStage scene={sampleScene} />
            </main>
          }
        />
      )}
      <Route path="/parent" element={<ParentGateLoginFlow onExitToKidMode={returnToKid} onPreviewStory={() => navigate('/')} />} />
      <Route path="/*" element={<KidStage onOpenParentGate={openParentGate} />} />
    </Routes>
  )
}
