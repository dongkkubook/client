import { LOCKOUT_SECONDS, parentAsset, type GateProblem } from './parentGateAuth'

export interface ParentGateViewProps {
  screen: 'W-18' | 'W-18B' | 'W-18C'; problem: GateProblem; digits: string; remainingSeconds: number
  onDigit: (digit: string) => void; onBackspace: () => void; onSubmit: () => void; onExitToKidMode?: () => void
}
const KEYPAD = [['1', 513, 53], ['2', 619, 53], ['3', 725, 53], ['4', 513, 147], ['5', 619, 147], ['6', 725, 147], ['7', 513, 241], ['8', 619, 241], ['9', 725, 241], ['0', 619, 335], ['BS', 725, 335]] as const

export function StageBackdrop({ dim }: { dim: string }) {
  return <div aria-hidden className="pointer-events-none absolute inset-0"><img alt="" className="absolute size-full max-w-none object-cover" src={parentAsset('stage-background.png')} /><div className="absolute inset-0" style={{ backgroundColor: dim }} /></div>
}

export function PaperSurface({ w, h, rx, sw, dash, bg, grain }: { w: number; h: number; rx: number; sw: number; dash: string; bg: string; grain: string }) {
  return (
    <>
      <div aria-hidden className="pointer-events-none absolute inset-0" style={{ backgroundColor: bg, borderRadius: rx }} />
      <div aria-hidden className={`parent-paper-grain pointer-events-none absolute inset-0 ${grain}`} style={{ borderRadius: rx }} />
      <svg aria-hidden viewBox={`0 0 ${w} ${h}`} className="pointer-events-none absolute inset-0 size-full">
        <rect x={sw / 2} y={sw / 2} width={w - sw} height={h - sw} rx={rx - sw / 2} fill="none" stroke="var(--kids-stitch-brown)" strokeWidth={sw} strokeDasharray={dash} />
      </svg>
    </>
  )
}

export function ParentGateView({ screen, problem, digits, remainingSeconds, onDigit, onBackspace, onSubmit, onExitToKidMode }: ParentGateViewProps) {
  const isWrong = screen === 'W-18B', activeIndex = digits.length === 0 ? 0 : 1
  const elapsed = Math.max(0, Math.min(LOCKOUT_SECONDS, LOCKOUT_SECONDS - remainingSeconds))
  const inset = <div aria-hidden className="pointer-events-none absolute inset-0 rounded-[var(--parent-radius-gate)] shadow-[var(--parent-shadow-inset)]" />
  return (
    <div className="relative size-full">
      <StageBackdrop dim="var(--parent-dim-gate)" />
      <button type="button" onClick={onExitToKidMode} className="parent-btn-cream absolute left-[44px] top-[36px] flex h-[54px] w-[170px] cursor-pointer items-center justify-center rounded-[18px] text-[19px] font-bold leading-[27px] tracking-[-0.013em]">아이 모드로</button>
      {screen === 'W-18C' ? (
        <div className="absolute left-[277px] top-[229px] flex h-[376px] w-[640px] flex-col items-center justify-center gap-[12px] rounded-[var(--parent-radius-gate)] px-[56px] py-[48px] shadow-[var(--parent-shadow-panel)]">
          <PaperSurface w={640} h={376} rx={48} sw={3} dash="12 8" bg="var(--kids-cushion-bg)" grain="opacity-16" />
          <div className="relative flex size-[88px] shrink-0 items-center justify-center rounded-[44px] bg-[var(--parent-badge-sand)]"><img alt="" className="size-[48px]" src={parentAsset('lockout-lock-icon.svg')} /></div>
          <p className="relative m-0 whitespace-nowrap text-center text-[30px] font-black leading-normal text-[var(--kids-ink-espresso)]">잠시 뒤에 다시 열려요</p>
          <p className="relative m-0 whitespace-nowrap text-center text-[18px] font-medium leading-normal text-[var(--parent-subtext-warm)]">조금 있다가 새 문제로 다시 해 주세요.</p>
          <div className="relative pt-[20px]">
            <div role="progressbar" aria-label="잠시 대기 진행률" aria-valuemin={0} aria-valuemax={LOCKOUT_SECONDS} aria-valuenow={elapsed} className="flex h-[16px] w-[360px] overflow-hidden rounded-[8px] bg-[var(--parent-badge-sand)]">
              <div className="h-[16px] rounded-[8px] bg-[var(--kids-leaf-green)]" style={{ width: `${(elapsed / LOCKOUT_SECONDS) * 100}%` }} />
            </div>
          </div>
          {inset}
        </div>
      ) : (
        <div className="absolute left-[157px] top-[135px] h-[564px] w-[880px] rounded-[var(--parent-radius-gate)] shadow-[var(--parent-shadow-panel)]">
          <PaperSurface w={880} h={564} rx={48} sw={3} dash="12 8" bg="var(--kids-cushion-bg)" grain="opacity-16" />
          <div className="relative left-[3px] top-[3px] size-full">
            <div className="absolute left-[53px] top-[45px] flex size-[64px] items-center justify-center rounded-[32px] bg-[var(--parent-badge-sand)]"><img alt="" className="size-[36px]" src={parentAsset('gate-lock-icon.svg')} /></div>
            <p className="absolute left-[133px] top-[51px] m-0 whitespace-nowrap text-[24px] font-black leading-normal text-[var(--kids-ink-espresso)]">{isWrong ? '답이 조금 달라요' : '어른이 함께 확인해 주세요'}</p>
            <p className="absolute left-[133px] top-[85px] m-0 whitespace-nowrap text-[16px] font-medium leading-normal text-[var(--parent-subtext-warm)]">{isWrong ? '새 문제로 다시 해 볼까요?' : '보호자가 아래 곱셈 문제의 답을 입력해 주세요'}</p>
            <div className="absolute left-[53px] top-[183px] flex h-[136px] w-[392px] flex-col items-center justify-center gap-[8px] rounded-[30px]">
              <PaperSurface w={392} h={136} rx={30} sw={2.2} dash="9 6" bg="var(--kids-paper-cream)" grain="opacity-14" />
              <p className="relative m-0 whitespace-nowrap text-[36px] font-black leading-normal text-[var(--kids-ink-espresso)]">{problem.prompt}</p>
              <p className="relative m-0 whitespace-nowrap text-[16px] font-medium leading-normal text-[var(--parent-subtext-warm)]">매번 새로운 문제가 나와요 · 숫자 패드로 답 입력</p>
            </div>
            <div className="absolute left-[157px] top-[365px] flex h-[86px] w-[184px] items-center justify-center gap-[20px]">
              {[0, 1].map((i) => (
                <div key={i} data-testid={`gate-digit-${i}`} className={`flex size-[82px] shrink-0 items-center justify-center rounded-[22px] border-solid bg-[var(--kids-paper-cream)] ${activeIndex === i ? 'border-[3.5px] border-[var(--kids-leaf-green)]' : 'border-2 border-[var(--kids-stitch-brown)]'}`}>
                  <span className={i === 1 ? 'text-[40px] font-black leading-[56px] tracking-[-0.013em] text-[var(--kids-ink-espresso)]' : 'text-[38px] font-black leading-normal text-[var(--kids-ink-espresso)]'}>{digits[i] ?? ''}</span>
                </div>
              ))}
            </div>
            {KEYPAD.map(([key, left, top]) => (
              <button key={key} type="button" aria-label={key === 'BS' ? '지우기' : key} onClick={() => (key === 'BS' ? onBackspace() : onDigit(key))} style={{ left, top }} className="absolute flex h-[78px] w-[88px] cursor-pointer items-center justify-center overflow-clip rounded-[26px] border-2 border-solid border-[var(--kids-stitch-brown)] bg-[var(--kids-paper-cream)] shadow-[var(--parent-shadow-key)]">
                <div aria-hidden className="parent-paper-grain pointer-events-none absolute inset-0 rounded-[26px] opacity-14" />
                {key === 'BS' ? <img alt="" className="relative size-[34px]" src={parentAsset('keypad-backspace.svg')} /> : <span className="relative text-[30px] font-black leading-normal text-[var(--kids-ink-espresso)]">{key}</span>}
                <div aria-hidden className="pointer-events-none absolute inset-0 rounded-[inherit] shadow-[var(--parent-shadow-inset)]" />
              </button>
            ))}
            <button type="button" onClick={onSubmit} className="absolute left-[513px] top-[443px] flex h-[72px] w-[300px] cursor-pointer items-center justify-center rounded-[36px] bg-[var(--kids-leaf-green)] text-[22px] font-bold leading-normal text-white">확인</button>
          </div>
          {inset}
        </div>
      )}
    </div>
  )
}
