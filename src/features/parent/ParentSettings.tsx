import { useState } from 'react'
import { PaperPanel } from '../../components/paper'
import type { ChildProfile } from './ChildProfiles'
import { LOCK_PATH, ParentSettingsModal } from './ParentSettingsModal'
import { StageBackdrop } from './ParentSurface'
import { defaultSettingsClient, type SettingsClient } from './settings'

const ICONS = {
  family: 'M16 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6Zm-8 0a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z'
    + 'M1 16.5c0-2.3 4.7-3.5 7-3.5s7 1.2 7 3.5V19H1Zm16 2.5v-2.6c0-1.4-.8-2.6-2-3.4h1c2.3 0 7 1.2 7 3.5V19Z',
  info: 'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20Zm1 15h-2v-6h2v6Zm0-8h-2V7h2v2Z',
  sound: 'M3 9v6h4l5 5V4L7 9H3Zm13.5 3a4.5 4.5 0 0 0-2.5-4v8a4.5 4.5 0 0 0 2.5-4ZM14 3.2v2.1a7 7 0 0 1 0 13.4v2.1a9 9 0 0 0 0-17.6Z',
  lang: 'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20ZM3 12h18M12 2a15 15 0 0 1 0 20M12 2a15 15 0 0 0 0 20',
  bell: 'M12 22a2 2 0 0 0 2-2h-4a2 2 0 0 0 2 2Zm6-6v-5c0-3.1-1.6-5.6-4.5-6.3V4a1.5 1.5 0 0 0-3 0v.7C7.6 5.4 6 7.9 6 11v5l-2 2v1h16v-1l-2-2Z',
  mail: 'M20 4H4a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2Zm0 4-8 5-8-5V6l8 5 8-5v2Z',
  doc: 'M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8l-6-6Zm2 16H8v-2h8v2Zm0-4H8v-2h8v2Zm-3-5V3.5L18.5 9H13Z',
  lock: LOCK_PATH,
  person: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm0 2c-2.7 0-8 1.3-8 4v2h16v-2c0-2.7-5.3-4-8-4Z',
} as const
const TONE = { mint: 'bg-[#e5f2da] text-[#285f31]', sky: 'bg-[#e2f1fa] text-[#285f31]', amber: 'bg-[#fff0c6] text-[#8d5512]' } as const
const CARD = 'divide-y divide-[#dfceae] overflow-hidden rounded-[26px] border-[1.5px] border-[#dfceae] bg-white'
const CREAM = 'rounded-[26px] border-[1.5px] border-[#dfceae] bg-[#fff0c6]'
const APP = [['sound', 'mint', '소리 및 음성'], ['lang', 'sky', '언어 설정', '한국어'], ['bell', 'amber', '알림 설정']] as const
const HELP = [['mail', 'amber', '문의하기'], ['doc', 'mint', '이용약관'], ['lock', 'sky', '개인정보처리방침']] as const
type RowProps = {
  icon: keyof typeof ICONS, tone: keyof typeof TONE, label: string, h: string
  desc?: string, value?: string, onClick?: React.MouseEventHandler<HTMLButtonElement>
}
function Row({ icon, tone, label, desc, value, h, onClick }: RowProps) {
  const s = icon === 'lang'
  return <button type="button" disabled={!onClick} onClick={onClick}
    className={`flex w-full items-center gap-[17px] px-[23px] text-left ${h} ${onClick ? 'cursor-pointer' : 'cursor-not-allowed opacity-70'}`}>
    <span aria-hidden className={`grid size-[46px] shrink-0 place-items-center rounded-full ${TONE[tone]}`}>
      <svg viewBox="0 0 24 24" className="size-[25px]" fill={s ? 'none' : 'currentColor'}
        stroke={s ? 'currentColor' : undefined} strokeWidth={s ? 1.8 : 0}><path d={ICONS[icon]} /></svg>
    </span>
    <span className="min-w-0 flex-1">
      <span className="block text-[23px] leading-[32px] font-bold">{label}</span>
      {desc && <span className="mt-[4px] block text-[17px] leading-[24px] font-medium text-[#705741]">{desc}</span>}
    </span>
    {value && <span className="text-[19px] leading-[27px] font-bold text-[#285f31]">{value}</span>}
    <span aria-hidden className="ml-[12px] text-[30px] leading-none font-normal text-[#705741]">›</span>
  </button>
}
export type ParentSettingsProps = {
  child: ChildProfile, provider: string, client?: SettingsClient
  accountEmail?: string, familyCount?: number
  onBack: () => void, onLoggedOut?: () => void, onAccountDeleted?: () => void
}
export function ParentSettings({
  child, provider, client = defaultSettingsClient, accountEmail = 'do***@example.com',
  familyCount = 2, onBack, onLoggedOut, onAccountDeleted,
}: ParentSettingsProps) {
  const [route, setRoute] = useState<'P-28A' | 'P-28B'>('P-28A')
  const [dialog, setDialog] = useState<{ kind: 'P-28O' | 'P-28P', trigger: HTMLElement } | null>(null)
  const guardianName = `${child.nickname} 보호자`
  const open = (kind: 'P-28O' | 'P-28P') => (e: React.MouseEvent<HTMLButtonElement>) => setDialog({ kind, trigger: e.currentTarget })
  const hide = dialog ? 'invisible pointer-events-none' : ''
  return <div data-screen={route} className="relative size-full tracking-[-0.013em] text-[#3b281b]">
    <StageBackdrop dim={dialog ? 'var(--parent-dim-gate)' : 'var(--parent-dim-login)'} />
    <PaperPanel inert={!!dialog} className={`absolute left-[47px] top-[38px] h-[758px] w-[1100px] px-[37px] pt-[23px] font-bold ${hide}`}>
      <header className="relative flex h-[76px] justify-center border-b border-[#dfceae]">
        <button type="button" onClick={route === 'P-28A' ? onBack : () => setRoute('P-28A')}
          className="parent-btn-cream absolute left-0 h-[52px] w-[166px] cursor-pointer rounded-[18px] text-[18px] font-bold">
          {route === 'P-28A' ? '← 돌아가기' : '← 설정'}</button>
        <h1 className="text-[31px] leading-[52px] font-black">{route === 'P-28A' ? '설정' : '보호자 계정 관리'}</h1>
      </header>
      {route === 'P-28A' ? <div className="mt-[31px] grid grid-cols-[372px_1fr] items-start gap-[22px]">
        <div className="space-y-[20px]">
          <section className={`${CREAM} h-[314px] px-[28px] pt-[12px] text-center`}>
            <img alt="" src="/assets/parent/book-rabbit.png" className="mx-auto h-[116px] w-[84px] object-contain" />
            <h2 className="mt-[4px] truncate text-[26px] leading-[36px] font-black">{guardianName}</h2>
            <p className="mt-[7px] text-[17px] leading-[24px] font-medium text-[#705741]">{provider} 계정으로 로그인 중</p>
            <button type="button" onClick={() => setRoute('P-28B')}
              className="parent-btn-green mt-[27px] h-[60px] w-full cursor-pointer rounded-[18px] text-[20px] font-bold">보호자 계정 관리</button>
          </section>
          <div className={CARD}><Row icon="family" tone="mint" label="가족 관리" value={`${familyCount}명`} h="h-[104px]" /></div>
          <div className={CARD}><Row icon="info" tone="sky" label="앱 정보" value="v1.0.0" h="h-[116px]" /></div>
        </div>
        <div>
          <div className={CARD}>{APP.map(([i, t, l, v]) => <Row key={l} icon={i} tone={t} label={l} value={v} h="h-[88px]" />)}</div>
          <h2 className="mt-[21px] pl-[6px] text-[21px] leading-[29px] font-bold text-[#705741]">도움말 및 약관</h2>
          <div className={`${CARD} mt-[14px]`}>{HELP.map(([i, t, l]) => <Row key={l} icon={i} tone={t} label={l} h="h-[80px]" />)}</div>
        </div>
      </div> : <div className="mx-auto mt-[45px] w-[920px]">
        <section className={`${CREAM} flex h-[170px] items-center gap-[38px] px-[40px]`}>
          <img alt="" src="/assets/parent/book-rabbit.png" className="h-[140px] w-[101px] shrink-0 object-contain" />
          <div className="min-w-0">
            <div className="flex items-center gap-[16px]">
              <h2 className="truncate text-[28px] leading-[39px] font-black">{guardianName}</h2>
              <span className="inline-flex h-[34px] shrink-0 items-center rounded-[17px] bg-white px-[22px] text-[16px] font-bold text-[#285f31]">
                대표 보호자</span>
            </div>
            <p className="mt-[21px] text-[20px] leading-[28px] font-medium whitespace-pre text-[#705741]">
              {`${provider} 로그인    ·    ${accountEmail}`}</p>
          </div>
        </section>
        <div className={`${CARD} mt-[30px]`}>
          <Row icon="family" tone="mint" label="가족 관리" value={`${familyCount}명`} h="h-[112px]"
            desc="가족을 초대하고 학습 기록 공유 범위를 정해요." />
          <Row icon="person" tone="sky" label="로그아웃" desc="이 기기에서 보호자 계정 연결을 해제해요." h="h-[112px]"
            onClick={open('P-28O')} />
        </div>
        <div className="mt-[53px] flex items-center justify-between">
          <p className="pl-[4px] text-[18px] leading-[25px] font-medium text-[#705741]">계정을 삭제하려면 먼저 저장된 기록과 이용권을 확인해 주세요.</p>
          <button type="button" onClick={open('P-28P')}
            className="h-[62px] w-[189px] cursor-pointer rounded-[18px] bg-[#ffe5d9] text-[20px] font-bold text-[#b63b29]">회원 탈퇴</button>
        </div>
      </div>}
    </PaperPanel>
    {dialog && <ParentSettingsModal {...dialog} guardianName={guardianName} provider={provider} client={client}
      onClose={() => setDialog(null)} onSuccess={dialog.kind === 'P-28O' ? onLoggedOut : onAccountDeleted} />}
  </div>
}
