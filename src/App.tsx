import { Link, Navigate, Route, Routes } from 'react-router-dom'

const PLACEHOLDER_SECTIONS = [
  {
    to: '/kid',
    title: '아이 모드',
    description: '있는 동화 · 자유 동화 · 내 마스코트를 2.5D 종이 무대에서 꾸며요.',
  },
  {
    to: '/relay',
    title: '가족 릴레이',
    description: '태블릿 한 대로 가족 2~4명이 번갈아 이야기를 이어가요.',
  },
  {
    to: '/minigames',
    title: '로딩 미니 게임',
    description: '별가루 터뜨리기 · 구름 걷어 내기 놀이를 준비 중이에요.',
  },
  {
    to: '/parent',
    title: '부모 모드',
    description: '자녀 프로필, 보이스 등록, 안전 검수 요약을 관리해요.',
  },
] as const

function HomePlaceholder() {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-5xl flex-col justify-between px-6 py-8">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <span className="inline-block rounded-full bg-paper-green px-4 py-1 text-sm font-bold text-paper-ink">
            2.5D AI 팝업 동화책
          </span>
          <h1 className="mt-2 text-4xl font-black tracking-tight text-paper-ink">동꾸북</h1>
        </div>
        <Link
          to="/parent"
          className="paper-card inline-flex min-h-16 items-center rounded-2xl px-6 text-lg font-bold text-paper-ink transition hover:bg-paper-ink hover:text-paper-card"
        >
          부모 모드
        </Link>
      </header>

      <section aria-label="동꾸북 주요 영역" className="my-8">
        <p className="mb-6 text-xl font-bold text-paper-ink">
          아이가 그린 그림이 살아 움직이고, 아이의 한마디가 다음 이야기를 만들어요.
        </p>
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
          {PLACEHOLDER_SECTIONS.map((section) => (
            <Link
              key={section.to}
              to={section.to}
              className="paper-card flex min-h-28 flex-col justify-between rounded-3xl border-2 border-paper-ink/10 p-6 transition hover:-translate-y-0.5 hover:border-paper-ink/30"
            >
              <h2 className="text-2xl font-extrabold text-paper-ink">{section.title}</h2>
              <p className="mt-2 text-base font-medium text-paper-ink/80">{section.description}</p>
            </Link>
          ))}
        </div>
      </section>

      <footer className="text-sm font-semibold text-paper-ink/70">
        클라이언트 초기 구성 완료 · 각 파트 담당 폴더에서 순차 구현합니다.
      </footer>
    </main>
  )
}

function SectionPlaceholder({ title }: { title: string }) {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-4xl flex-col items-start justify-center gap-6 px-6 py-8">
      <h1 className="text-3xl font-black text-paper-ink">{title}</h1>
      <p className="text-lg font-medium text-paper-ink/80">
        준비 중인 화면입니다. 각 담당 feature 브랜치에서 구현할 예정입니다.
      </p>
      <Link
        to="/"
        className="paper-card inline-flex min-h-16 items-center rounded-2xl px-6 text-lg font-bold text-paper-ink transition hover:bg-paper-ink hover:text-paper-card"
      >
        홈으로 돌아가기
      </Link>
    </main>
  )
}

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<HomePlaceholder />} />
      <Route path="/kid" element={<SectionPlaceholder title="아이 모드" />} />
      <Route path="/relay" element={<SectionPlaceholder title="가족 릴레이" />} />
      <Route path="/minigames" element={<SectionPlaceholder title="로딩 미니 게임" />} />
      <Route path="/parent" element={<SectionPlaceholder title="부모 모드" />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}
