import { LOCKOUT_SECONDS, type GateProblem } from './gateRules'
import { PaperSurface, StageBackdrop } from '../ParentSurface'
import type { GateScreen } from '../parentScreen'

export interface ParentGateViewProps {
  screen: GateScreen
  problem: GateProblem
  digits: string
  remainingSeconds: number
  onDigit: (digit: string) => void
  onBackspace: () => void
  onSubmit: () => void
  onExitToKidMode?: () => void
  exitLabel?: string
}

const KEYPAD = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', 'BS']

export function ParentGateView({ screen, problem, digits, remainingSeconds, onDigit, onBackspace, onSubmit, onExitToKidMode, exitLabel = '아이 모드로' }: ParentGateViewProps) {
  const isWrong = screen === 'W-18B'
  const activeIndex = digits.length === 0 ? 0 : 1
  const elapsed = Math.max(0, Math.min(LOCKOUT_SECONDS, LOCKOUT_SECONDS - remainingSeconds))
  const inset = <div aria-hidden className="pointer-events-none absolute inset-0 rounded-[var(--parent-radius-gate)] shadow-[var(--parent-shadow-inset)]" />
  return (
    <div data-screen={screen} className="relative size-full">
      <StageBackdrop dim="var(--parent-dim-gate)" />
      <button type="button" onClick={onExitToKidMode} className="parent-btn-cream absolute left-[44px] top-[36px] flex h-[54px] w-[170px] cursor-pointer items-center justify-center rounded-[18px] text-[19px] font-bold leading-[27px] tracking-[-0.013em]">
        {exitLabel}
      </button>
      {screen === 'W-18C' ? (
        <div className="absolute left-[277px] top-[229px] flex h-[376px] w-[640px] flex-col items-center justify-center gap-[12px] rounded-[var(--parent-radius-gate)] px-[56px] py-[48px] shadow-[var(--parent-shadow-panel)]">
          <PaperSurface w={640} h={376} rx={48} sw={3} dash="12 8" bg="var(--kids-cushion-bg)" grain="opacity-16" />
          <div className="relative flex size-[88px] shrink-0 items-center justify-center rounded-[44px] bg-[var(--parent-badge-sand)]">
            <img alt="" className="size-[48px]" src="/assets/parent/lockout-lock-icon.svg" />
          </div>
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
            <div className="absolute left-[53px] top-[45px] flex size-[64px] items-center justify-center rounded-[32px] bg-[var(--parent-badge-sand)]">
              <img alt="" className="size-[36px]" src="/assets/parent/gate-lock-icon.svg" />
            </div>
            <p className="absolute left-[133px] top-[51px] m-0 whitespace-nowrap text-[24px] font-black leading-normal text-[var(--kids-ink-espresso)]">{isWrong ? '답이 조금 달라요' : '어른이 함께 확인해 주세요'}</p>
            <p className="absolute left-[133px] top-[85px] m-0 whitespace-nowrap text-[16px] font-medium leading-normal text-[var(--parent-subtext-warm)]">{isWrong ? '새 문제로 다시 해 볼까요?' : '보호자가 아래 곱셈 문제의 답을 입력해 주세요'}</p>
            <div className="absolute left-[53px] top-[183px] flex h-[136px] w-[392px] flex-col items-center justify-center gap-[8px] rounded-[30px]">
              <PaperSurface w={392} h={136} rx={30} sw={2.2} dash="9 6" bg="var(--kids-paper-cream)" grain="opacity-14" />
              <p className="relative m-0 whitespace-nowrap text-[36px] font-black leading-normal text-[var(--kids-ink-espresso)]">{problem.prompt}</p>
              <p className="relative m-0 whitespace-nowrap text-[16px] font-medium leading-normal text-[var(--parent-subtext-warm)]">매번 새로운 문제가 나와요 · 숫자 패드로 답 입력</p>
            </div>
            <div className="absolute left-[157px] top-[365px] flex h-[86px] w-[184px] items-center justify-center gap-[20px]">
              {[0, 1].map((i) => (
                <div
                  key={i}
                  data-testid={`gate-digit-${i}`}
                  className={`flex size-[82px] shrink-0 items-center justify-center rounded-[22px] border-solid bg-[var(--kids-paper-cream)] ${activeIndex === i ? 'border-[3.5px] border-[var(--kids-leaf-green)]' : 'border-2 border-[var(--kids-stitch-brown)]'}`}
                >
                  <span className={i === 1 ? 'text-[40px] font-black leading-[56px] tracking-[-0.013em] text-[var(--kids-ink-espresso)]' : 'text-[38px] font-black leading-normal text-[var(--kids-ink-espresso)]'}>{digits[i] ?? ''}</span>
                </div>
              ))}
            </div>
            {KEYPAD.map(
              (key, i) =>
                key && (
                  <button
                    key={key}
                    type="button"
                    aria-label={key === 'BS' ? '지우기' : key}
                    onClick={() => (key === 'BS' ? onBackspace() : onDigit(key))}
                    style={{ left: 513 + (i % 3) * 106, top: 53 + Math.floor(i / 3) * 94 }}
                    className="absolute flex h-[78px] w-[88px] cursor-pointer items-center justify-center overflow-clip rounded-[26px] border-2 border-solid border-[var(--kids-stitch-brown)] bg-[var(--kids-paper-cream)] shadow-[var(--parent-shadow-key)]"
                  >
                    <div aria-hidden className="parent-paper-grain pointer-events-none absolute inset-0 rounded-[26px] opacity-14" />
                    {key === 'BS' ? <img alt="" className="relative size-[34px]" src="/assets/parent/keypad-backspace.svg" /> : <span className="relative text-[30px] font-black leading-normal text-[var(--kids-ink-espresso)]">{key}</span>}
                    <div aria-hidden className="pointer-events-none absolute inset-0 rounded-[inherit] shadow-[var(--parent-shadow-inset)]" />
                  </button>
                ),
            )}
            <button type="button" onClick={onSubmit} className="absolute left-[513px] top-[443px] flex h-[72px] w-[300px] cursor-pointer items-center justify-center rounded-[36px] bg-[var(--kids-leaf-green)] text-[22px] font-bold leading-normal text-white">
              확인
            </button>
          </div>
          {inset}
        </div>
      )}
    </div>
  )
}
