import type { LoginProvider } from './loginClient'
import { PaperSurface, StageBackdrop } from './ParentSurface'
import type { LoginScreen } from './parentScreen'

export interface ParentLoginViewProps {
  screen: LoginScreen
  onSelectProvider: (provider: LoginProvider) => void
  onCancelLogin: () => void
  onRetryLogin: () => void
  onChooseOtherMethod: () => void
  onBack: () => void
  onPreviewStory?: () => void
}
const LOGO_LAYERS = [
  ['book-logo-ribbon.svg', 'inset-[49.73%_3.75%_8.63%_3.75%]', 'inset-[-6.45%_-2.86%_-13.62%_-2.47%]'],
  ['book-logo-lettering.svg', 'inset-[7.43%_8.01%_28.95%_8.17%]', 'inset-[-4.69%_-3.36%_-9.38%_-2.94%]'],
  ['book-logo-crayon-and-book.svg', 'inset-[59.04%_30.18%_19.94%_38.84%]', 'inset-[-9.94%_-7.39%_-24.15%_-6.25%]'],
] as const
const PROGRESS_DOTS = ['#3d8b40', '#3d8b40', '#a3d6a4', '#d5e4c7', '#e7e5d1'] as const
const LEGAL_LINKS = [
  ['이용약관', 'left-[616.5px] w-[124px]'],
  ['개인정보처리방침', 'left-[810px] w-[183px]'],
] as const
const PROVIDERS: readonly { id: LoginProvider; label: string; cls: string; icon?: string; iconCls?: string; labelCls: string }[] = [
  { id: 'kakao', label: '카카오로 로그인', cls: 'bg-[var(--parent-kakao-bg)]', icon: 'kakao-logo.svg', iconCls: 'left-[26px] top-[18px] size-[36px]', labelCls: 'left-[263px] top-[19px] text-[#191919]' },
  { id: 'google', label: 'Google로 로그인', cls: 'border-[1.5px] border-solid border-[#a9a9a9] bg-white', icon: 'google-logo.svg', iconCls: 'left-[26.5px] top-[18.5px] size-[32px]', labelCls: 'left-[261.5px] top-[17.5px] text-[#202124]' },
  { id: 'naver', label: '네이버로 로그인', cls: 'overflow-clip bg-[var(--parent-naver-bg)] text-white', labelCls: 'left-[263px] top-[19px] text-white' },
]
const BTN = 'absolute flex cursor-pointer items-center justify-center rounded-[18px] tracking-[-0.013em]'
const BTN_BACK = `${BTN} left-[448.5px] h-[48px] w-[148px] whitespace-pre text-[18px] font-bold leading-[25px] text-[var(--parent-subtext-muted)]`
const LegalFooter = ({ top }: { top: number }) => (
  <>
    {LEGAL_LINKS.map(([label, pos]) => (
      <span key={label} style={{ top }} className={`absolute ${pos} -translate-x-1/2 text-center text-[17px] font-medium leading-[24px] tracking-[-0.013em] text-[var(--parent-subtext-muted)]`}>
        {label}
      </span>
    ))}
    <div style={{ top: top + 6 }} className="absolute left-[696.5px] h-[17px] w-px bg-[var(--kids-stitch-brown)]" />
  </>
)
const SocialButtons = ({ tops, onSelect }: { tops: readonly [number, number, number]; onSelect: (p: LoginProvider) => void }) =>
  PROVIDERS.map((p, i) => (
    <button key={p.id} type="button" aria-label={p.label} onClick={() => onSelect(p.id)} style={{ top: tops[i] }} className={`absolute left-[473.5px] block h-[72px] w-[526px] cursor-pointer rounded-[16px] ${p.cls}`}>
      {p.icon ? (
        <img alt="" className={`absolute max-w-none ${p.iconCls}`} src={`/assets/parent/${p.icon}`} />
      ) : (
        <span aria-hidden className="absolute left-[30px] top-[13.5px] text-[36px] font-black leading-normal">
          N
        </span>
      )}
      <span className={`absolute w-[378px] -translate-x-1/2 text-center text-[23px] font-bold leading-[32px] tracking-[-0.013em] ${p.labelCls}`}>{p.label}</span>
    </button>
  ))

export function ParentLoginView({ screen, onSelectProvider, onCancelLogin, onRetryLogin, onChooseOtherMethod, onBack, onPreviewStory }: ParentLoginViewProps) {
  return (
    <div data-screen={screen} className="relative size-full">
      <StageBackdrop dim="var(--parent-dim-login)" />
      <div className="absolute left-[65px] top-[85px] h-[664px] w-[1064px] rounded-[var(--parent-radius-login)] shadow-[var(--parent-shadow-panel)]">
        <PaperSurface w={1064} h={664} rx={42} sw={2.5} dash="11 8" bg="var(--kids-cushion-bg)" grain="opacity-16" />
        <div className="relative left-[2.5px] top-[2.5px] size-full">
          <div className="absolute left-[17.5px] top-[17.5px] h-[624px] w-[396px] overflow-clip rounded-[30px]">
            <img alt="" className="pointer-events-none absolute left-[-29.35%] top-0 h-full w-[225.73%] max-w-none" src="/assets/parent/stage-background.webp" />
            <div className="absolute left-[34px] top-[30px] h-[193.451px] w-[328px]">
              {LOGO_LAYERS.map(([file, outer, inner]) => (
                <div key={file} className={`absolute ${outer}`}>
                  <div className={`absolute ${inner}`}>
                    <img alt="" className="block size-full max-w-none" src={`/assets/parent/${file}`} />
                  </div>
                </div>
              ))}
            </div>
            <img alt="동꾸북 토끼" className="pointer-events-none absolute left-[77px] top-[227px] h-[348px] w-[242px] max-w-none object-contain" src="/assets/parent/book-rabbit.png" />
          </div>
          {screen === 'W-19' && (
            <>
              <button type="button" onClick={onBack} className={`${BTN_BACK} top-[20.5px]`}>
                {'‹   돌아가기'}
              </button>
              <div className="absolute left-[471.5px] top-[87.5px] w-[536px] text-[36px] font-black leading-[54px] tracking-[-0.013em] text-[var(--kids-ink-espresso)]">
                <p className="m-0">우리 아이의 이야기를</p>
                <p className="m-0">함께 간직해요</p>
              </div>
              <p className="absolute left-[473.5px] top-[202.5px] m-0 w-[530px] text-[20px] font-medium leading-[33px] tracking-[-0.013em] text-[var(--parent-subtext-muted)]">로그인하면 아이가 만든 동화를 책장에 보관해요.</p>
              <SocialButtons tops={[251.5, 339.5, 427.5]} onSelect={onSelectProvider} />
              <button type="button" onClick={onPreviewStory} className={`${BTN} left-[473.5px] top-[513.5px] h-[54px] w-[526px] text-[18px] font-bold leading-[25px] text-[var(--parent-subtext-muted)]`}>
                먼저 동화 들어 보기
              </button>
              <LegalFooter top={598.5} />
            </>
          )}
          {screen === 'W-19B' && (
            <>
              <div className="absolute left-[678.5px] top-[109.5px] size-[116px] rounded-[58px] bg-[var(--parent-badge-mint)]">
                <img alt="" className="absolute left-[35px] top-[35px] size-[46px]" src="/assets/parent/login-pending-lock-icon.svg" />
              </div>
              <p className="absolute left-[736.5px] top-[260.5px] m-0 w-[578px] -translate-x-1/2 text-center text-[33px] font-black leading-[46px] tracking-[-0.013em] text-[var(--kids-ink-espresso)]">보호자 계정을 확인하고 있어요</p>
              <p className="absolute left-[736.5px] top-[325.5px] m-0 w-[578px] -translate-x-1/2 text-center text-[20px] font-medium leading-[28px] tracking-[-0.013em] text-[var(--parent-subtext-muted)]">로그인이 끝나면 다음 화면으로 넘어가요.</p>
              <div role="status" aria-label="로그인 확인 중" className="absolute left-[677.5px] top-[398.5px] h-[20px] w-[118px]">
                {PROGRESS_DOTS.map((color, i) => (
                  <div key={i} style={{ left: i * 25, backgroundColor: color }} className="absolute top-0 size-[18px] rounded-[9px]" />
                ))}
              </div>
              <button type="button" onClick={onCancelLogin} className={`parent-btn-cream ${BTN} left-[528.5px] top-[506.5px] h-[67px] w-[416px] text-[21px] font-bold leading-[29px]`}>
                로그인 취소
              </button>
            </>
          )}
          {screen === 'W-19C' && (
            <>
              <div className="absolute left-[678.5px] top-[84.5px] size-[116px] rounded-[58px] bg-[var(--parent-badge-amber)]">
                <p className="absolute left-[58px] top-[6px] m-0 w-[116px] -translate-x-1/2 text-center text-[69px] font-black leading-[97px] tracking-[-0.013em] text-[var(--parent-amber-ink)]">!</p>
              </div>
              <p className="absolute left-[736.5px] top-[236.5px] m-0 w-[560px] -translate-x-1/2 text-center text-[36px] font-black leading-[50px] tracking-[-0.013em] text-[var(--kids-ink-espresso)]">로그인에 실패했어요</p>
              <div className="absolute left-[736.5px] top-[310.5px] w-[560px] -translate-x-1/2 text-center text-[21px] font-medium leading-[33px] tracking-[-0.013em] text-[var(--parent-subtext-muted)]">
                <p className="m-0">잠시 후 다시 시도하거나</p>
                <p className="m-0">다른 로그인 방법을 선택해 주세요.</p>
              </div>
              <button type="button" onClick={onRetryLogin} className={`parent-btn-green ${BTN} left-[473.5px] top-[442.5px] h-[70px] w-[526px] text-[22px] font-bold leading-[31px]`}>
                다시 시도
              </button>
              <button type="button" onClick={onChooseOtherMethod} className={`parent-btn-cream ${BTN} left-[473.5px] top-[532.5px] h-[66px] w-[526px] text-[20px] font-bold leading-[28px]`}>
                다른 방법으로 로그인
              </button>
            </>
          )}
          {screen === 'W-19D' && (
            <>
              <button type="button" onClick={onBack} className={`${BTN_BACK} top-[35.5px]`}>
                {'‹   돌아가기'}
              </button>
              <p className="absolute left-[473.5px] top-[143.5px] m-0 whitespace-nowrap text-[39px] font-black leading-[55px] tracking-[-0.013em] text-[var(--kids-ink-espresso)]">간편 로그인</p>
              <div className="absolute left-[473.5px] top-[218.5px] h-[61px] w-[526px] rounded-[15px] bg-[var(--parent-badge-amber)]">
                <p className="absolute left-[263px] top-[16px] m-0 w-[526px] -translate-x-1/2 text-center text-[19px] font-bold leading-[27px] tracking-[-0.013em] text-[var(--parent-cancel-ink)]">로그인을 취소했어요. 다시 선택해 주세요.</p>
              </div>
              <SocialButtons tops={[309.5, 396.5, 483.5]} onSelect={onSelectProvider} />
              <LegalFooter top={597.5} />
            </>
          )}
        </div>
        <div aria-hidden className="pointer-events-none absolute inset-0 rounded-[var(--parent-radius-login)] shadow-[var(--parent-shadow-inset)]" />
      </div>
    </div>
  )
}
