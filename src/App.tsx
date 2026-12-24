import { Link, Route, Routes, useNavigate } from 'react-router-dom'
import { ParentGateLoginFlow } from './features/parent'

export default function App() {
  const navigate = useNavigate()
  return (
    <Routes>
      <Route path="/" element={
        <main className="flex min-h-dvh flex-col items-center justify-center gap-4 bg-[var(--border-scenery)] p-6 text-[var(--kids-ink-espresso)]">
          <h1 className="text-4xl font-black">동꾸북</h1>
          <p className="text-lg font-medium">아이의 그림과 목소리로 만드는 동화책</p>
          <Link to="/parent" className="parent-btn-cream rounded-[18px] px-6 py-3 text-lg font-bold">보호자 확인</Link>
        </main>
      } />
      <Route path="/parent" element={<ParentGateLoginFlow onExitToKidMode={() => navigate('/')} onPreviewStory={() => navigate('/')} />} />
    </Routes>
  )
}
