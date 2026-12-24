import { Link, Route, Routes, useNavigate } from 'react-router-dom'
import { KidSceneQuestionFlow } from './features/kid'

export default function App() {
  const navigate = useNavigate()
  const kidFlow = <KidSceneQuestionFlow onGoHome={() => navigate('/')} />

  return (
    <Routes>
      <Route
        path="/"
        element={
          <main className="flex min-h-dvh flex-col items-center justify-center gap-4 bg-[var(--border-scenery)] p-6 text-[var(--text-primary)]">
            <h1 className="text-4xl font-black">동꾸북</h1>
            <p className="text-lg font-medium">아이의 그림과 목소리로 만드는 동화책</p>
            <Link to="/kid" className="min-h-16 min-w-16 rounded-full border-4 border-[var(--paper-cardboard)] bg-[var(--paper-yellow)] px-8 py-4 text-xl font-black text-[var(--text-primary)]">
              이야기 시작하기
            </Link>
          </main>
        }
      />
      <Route path="/kid" element={kidFlow} />
      <Route path="/kid/scene" element={kidFlow} />
    </Routes>
  )
}
