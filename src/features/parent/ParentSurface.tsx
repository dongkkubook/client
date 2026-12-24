// 부모 확인과 로그인 화면이 함께 쓰는 배경과 종이 판.
export const StageBackdrop = ({ dim }: { dim: string }) => (
  <div aria-hidden className="pointer-events-none absolute inset-0">
    <img alt="" className="absolute size-full max-w-none object-cover" src="/assets/parent/stage-background.webp" />
    <div className="absolute inset-0" style={{ backgroundColor: dim }} />
  </div>
)
export const PaperSurface = ({ w, h, rx, sw, dash, bg, grain }: { w: number; h: number; rx: number; sw: number; dash: string; bg: string; grain: string }) => (
  <>
    <div aria-hidden className="pointer-events-none absolute inset-0" style={{ backgroundColor: bg, borderRadius: rx }} />
    <div aria-hidden className={`parent-paper-grain pointer-events-none absolute inset-0 ${grain}`} style={{ borderRadius: rx }} />
    <svg aria-hidden viewBox={`0 0 ${w} ${h}`} className="pointer-events-none absolute inset-0 size-full">
      <rect x={sw / 2} y={sw / 2} width={w - sw} height={h - sw} rx={rx - sw / 2} fill="none" stroke="var(--kids-stitch-brown)" strokeWidth={sw} strokeDasharray={dash} />
    </svg>
  </>
)
