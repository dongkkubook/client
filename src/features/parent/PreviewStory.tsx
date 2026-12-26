import { useState } from 'react'
import { PaperButton, PaperPanel, PaperShell } from '../../components/paper'
import { StageBackdrop } from './ParentSurface'

const pages = [
  ['W-20C', '먼저 동화를 만나 볼까요?', '공룡과 고래가 나오는 맛보기 동화예요. 아이의 그림이나 목소리는 보내지 않아요.', '맛보기 열기'],
  ['W-20C-0', '맛보기 책장', '공룡과 파란 고래', '책 펼치기'],
  ['W-20C-1', '강 앞에 멈춘 공룡', '강 건너에 꽃이 활짝 피었어요. 수영을 못하는 공룡은 어떻게 강을 건널까요?', '다음 장'],
  ['W-20C-2', '고래가 도와줬어요', '파란 고래가 공룡을 등에 태웠어요. 둘은 함께 강을 건넜답니다.', '다음 장'],
  ['W-20C-3', '내가 그린 친구', '고래 그림이 동화 속에서 공룡을 도와줬어요.', '다 읽었어요'],
  ['W-20D', '이제 내 동화를 만들어 볼까요?', '보호자와 함께 시작해 주세요.', '시작하기'],
] as const

function Illustration({ page }: { page: number }) {
  const crossing = page !== 2
  return <div className="relative size-full overflow-hidden rounded-3xl">
    <img alt="" className="absolute size-full object-cover" src="/assets/samples/background.png" />
    {crossing && <img alt="" className="absolute right-[6%] bottom-[15%] w-[85%]" src="/assets/samples/whale.png" />}
    <img alt="" className={crossing ? 'absolute bottom-[45%] left-[41%] w-[26%]' : 'absolute bottom-[15%] left-[8%] w-[42%]'}
      src="/assets/samples/dinosaur.png" />
    {crossing && <img alt="" className="absolute inset-x-0 -bottom-[16%] w-full" src="/assets/samples/waves.png" />}
  </div>
}

/** 맛보기에는 앱에 포함된 그림과 글만 쓴다. */
export function PreviewStory({ onStart, onClose }: { onStart: () => void; onClose: () => void }) {
  const [page, setPage] = useState(0)
  const [screen, title, text, next] = pages[page]
  return <PaperShell>
    <div data-screen={screen} className="relative size-full p-14 text-[var(--text-primary)]">
      <StageBackdrop dim="var(--parent-dim-login)" />
      <PaperPanel className="flex size-full gap-10 p-11">
        <div className="w-[480px] shrink-0"><Illustration page={page} /></div>
        <section className="flex min-w-0 flex-1 flex-col justify-center gap-7">
          <header className="flex items-center justify-between text-xl font-bold">
            <span className="rounded-full bg-[var(--parent-badge-mint)] px-5 py-3">맛보기 동화</span>
            <button className="h-14 px-6" onClick={onClose}>닫기</button>
          </header>
          <div className="my-auto">
            <h1 className="text-[39px] font-black break-keep">{title}</h1>
            {page === 4 && <img className="mt-5 w-56" src="/assets/samples/whale.png" alt="원래 고래 그림" />}
            <p className="mt-5 text-[26px] leading-relaxed break-keep">{text}</p>
            {page === 1 && <p className="mt-6 text-lg">직접 그리기와 녹음은 보호자 확인 후 열려요.</p>}
          </div>
          <div className="flex gap-4">
            {page > 0 && <PaperButton variant="secondary" onClick={() => setPage(page === 5 ? 1 : page - 1)}>
              {page === 5 ? '다음에 할래요' : '이전 장'}
            </PaperButton>}
            <PaperButton onClick={() => page === 5 ? onStart() : setPage(page + 1)}>{next}</PaperButton>
          </div>
        </section>
      </PaperPanel>
    </div>
  </PaperShell>
}
