import type { FormEvent, ReactNode } from 'react'
import { PaperSurface, StageBackdrop } from './ParentSurface'
import { AGE_GROUP_LABEL, MAX_NICKNAME_LENGTH, profileAsset, type ChildAgeGroup, type ChildAvatarId, type ChildProfile } from './childProfileModel'

const LOGO_LAYERS = [
  ['book-logo-ribbon.svg', 'inset-[49.73%_3.75%_8.63%_3.75%]', 'inset-[-6.45%_-2.86%_-13.62%_-2.47%]'],
  ['book-logo-lettering.svg', 'inset-[7.43%_8.01%_28.95%_8.17%]', 'inset-[-4.69%_-3.36%_-9.38%_-2.94%]'],
  ['book-logo-crayon-and-book.svg', 'inset-[59.04%_30.18%_19.94%_38.84%]', 'inset-[-9.94%_-7.39%_-24.15%_-6.25%]'],
] as const
const AGE_OPTIONS: readonly ChildAgeGroup[] = ['5', '6-7']
const BTN = 'absolute flex cursor-pointer disabled:cursor-not-allowed items-center justify-center rounded-[18px] tracking-[-0.013em]'
const BTN_CREAM = `${BTN} border-[1.5px] border-solid border-[var(--kids-stitch-brown)] bg-[var(--kids-paper-cream)] text-[var(--kids-ink-espresso)]`
const BTN_GREEN = `${BTN} border-[1.5px] border-solid border-[#327335] bg-[var(--kids-leaf-green)] text-white`

function PaperProfileFrame({ x, y, w, h, children }: { x: number; y: number; w: number; h: number; children: ReactNode }) {
  return (
    <div className="relative size-full">
      <StageBackdrop dim="var(--parent-dim-login)" />
      <div className="absolute rounded-[42px] shadow-[var(--parent-shadow-panel)]" style={{ left: x, top: y, width: w, height: h }}>
        <PaperSurface w={w} h={h} rx={42} sw={2.5} dash="11 8" bg="var(--kids-cushion-bg)" grain="opacity-16" />
        <div className="relative left-[2.5px] top-[2.5px] size-full">{children}</div>
        <div aria-hidden className="pointer-events-none absolute inset-0 rounded-[42px] shadow-[var(--parent-shadow-inset)]" />
      </div>
    </div>
  )
}
function ChildAvatar({ avatar, sizeClass }: { avatar: ChildAvatarId; sizeClass: string }) {
  const isRabbit = avatar === 'rabbit'
  return (
    <div className={`relative overflow-clip rounded-full ${isRabbit ? 'bg-[#fff0be]' : 'bg-[#e6f3d8]'} ${sizeClass}`}>
      <div className={`absolute ${isRabbit ? 'left-0 top-[8%] h-[142%] w-full' : 'left-[5%] top-[2%] h-[106%] w-[90%]'}`}>
        <img alt="" className="pointer-events-none absolute inset-0 size-full max-w-none object-contain" src={isRabbit ? '/assets/parent/book-rabbit.png' : profileAsset('dinosaur-character.png')} />
      </div>
    </div>
  )
}
export interface ProfileFormViewProps {
  nickname: string; ageGroup: ChildAgeGroup; avatar: ChildAvatarId; error: string | null
  onNicknameChange: (value: string) => void; onAgeGroupChange: (ageGroup: ChildAgeGroup) => void
  onSubmit: () => void; onBack: () => void; onSkipLater?: () => void; onRequestAvatarChange?: () => void
}
export function ProfileFormView({ nickname, ageGroup, avatar, error, onNicknameChange, onAgeGroupChange, onSubmit, onBack, onSkipLater, onRequestAvatarChange }: ProfileFormViewProps) {
  const handleFormSubmit = (event: FormEvent<HTMLFormElement>) => { event.preventDefault(); onSubmit() }
  const slot = (cb?: () => void) => (cb ? { onClick: cb } : { disabled: true, 'aria-disabled': true as const, title: '후속 화면에서 연결 예정' })
  return (
    <PaperProfileFrame x={65} y={85} w={1064} h={664}>
      <div className="absolute left-[17.5px] top-[17.5px] h-[624px] w-[396px] overflow-clip rounded-[30px]">
        <img alt="" className="pointer-events-none absolute left-[-29.35%] top-0 h-full w-[225.73%] max-w-none" src="/assets/parent/stage-background.webp" />
        <div aria-hidden className="pointer-events-none absolute left-[34px] top-[30px] h-[193.451px] w-[328px]">{LOGO_LAYERS.map(([file, outer, inner]) => <div key={file} className={`absolute ${outer}`}><div className={`absolute ${inner}`}><img alt="" className="block size-full max-w-none" src={`/assets/parent/${file}`} /></div></div>)}</div>
        <button type="button" aria-label="프로필 이미지 변경" {...slot(onRequestAvatarChange)} className="absolute left-[86px] top-[232px] block size-[224px] cursor-pointer rounded-full border-[6px] border-solid border-white bg-white p-0 drop-shadow-[0px_6px_1.5px_#40260d33] disabled:cursor-not-allowed"><ChildAvatar avatar={avatar} sizeClass="size-[212px]" /></button>
        <button type="button" {...slot(onRequestAvatarChange)} className="absolute left-[49px] top-[496px] flex h-[78px] w-[298px] cursor-pointer items-center justify-center rounded-[23px] border-[3px] border-solid border-[#ca9d67] bg-[#fffbec] text-[22px] font-black leading-[31px] tracking-[-0.015em] text-[#442c20] drop-shadow-[0px_6px_1.5px_#40260d33] disabled:cursor-not-allowed">프로필 이미지 변경</button>
      </div>
      <form onSubmit={handleFormSubmit} noValidate>
        <button type="button" onClick={onBack} className={`${BTN} left-[448.5px] top-[35.5px] h-[48px] w-[148px] whitespace-pre text-[18px] font-bold leading-[25px] text-[var(--parent-subtext-muted)]`}>{'‹   돌아가기'}</button>
        <button type="button" {...slot(onSkipLater)} className={`${BTN} left-[811.5px] top-[34.5px] h-[52px] w-[188px] bg-[var(--parent-mint-bg)] text-[18px] font-bold leading-[25px] text-[var(--parent-mint-ink)]`}>나중에 하기</button>
        <h1 className="absolute left-[473.5px] top-[111.5px] m-0 whitespace-nowrap text-[37px] font-black leading-[52px] tracking-[-0.013em] text-[var(--kids-ink-espresso)]">자녀 프로필</h1>
        <p className="absolute left-[473.5px] top-[176.5px] m-0 whitespace-nowrap text-[20px] font-medium leading-[28px] tracking-[-0.013em] text-[var(--parent-subtext-muted)]">애칭과 나이대를 골라 주세요. 사진은 선택 사항이에요.</p>
        <label htmlFor="child-nickname" className="absolute left-[473.5px] top-[248.5px] whitespace-nowrap text-[20px] font-bold leading-[28px] tracking-[-0.013em] text-[var(--kids-ink-espresso)]">애칭</label>
        <div className={`absolute left-[473.5px] top-[292.5px] h-[68px] w-[526px] rounded-[16px] border-[1.5px] border-solid bg-white ${error ? 'border-[var(--parent-danger-ink)]' : 'border-[var(--kids-stitch-brown)]'}`}>
          <input id="child-nickname" type="text" value={nickname} maxLength={MAX_NICKNAME_LENGTH} placeholder="예: 도윤이" aria-invalid={error !== null} onChange={(e) => onNicknameChange(e.target.value.slice(0, MAX_NICKNAME_LENGTH))} className="absolute left-[20.5px] top-[15px] h-[34px] w-[395px] border-0 bg-transparent p-0 text-[23px] font-bold leading-[32px] tracking-[-0.013em] text-[var(--kids-ink-espresso)] outline-none placeholder:text-[#b89c76]" />
          <span aria-live="polite" className="pointer-events-none absolute left-[430.5px] top-[19.5px] whitespace-nowrap text-[17px] font-medium leading-[24px] tracking-[-0.013em] text-[var(--parent-subtext-muted)]">{`${nickname.length} / ${MAX_NICKNAME_LENGTH}`}</span>
        </div>
        {error && <p role="alert" className="absolute left-[473.5px] top-[366px] m-0 whitespace-nowrap text-[15px] font-bold leading-[21px] tracking-[-0.013em] text-[var(--parent-danger-ink)]">{error}</p>}
        <p className="absolute left-[473.5px] top-[396.5px] m-0 whitespace-nowrap text-[20px] font-bold leading-[28px] tracking-[-0.013em] text-[var(--kids-ink-espresso)]">나이대</p>
        {AGE_OPTIONS.map((option, idx) => {
          const selected = ageGroup === option
          return <button key={option} type="button" aria-label={AGE_GROUP_LABEL[option]} aria-pressed={selected} onClick={() => onAgeGroupChange(option)} style={{ left: idx === 0 ? 473.5 : 745.5 }} className={`${selected ? `${BTN} bg-[var(--parent-mint-bg)] text-[var(--parent-mint-ink)]` : BTN_CREAM} top-[439.5px] h-[62px] w-[254px] whitespace-pre text-[21px] font-bold leading-[29px]`}>{selected ? `✓   ${AGE_GROUP_LABEL[option]}` : AGE_GROUP_LABEL[option]}</button>
        })}
        <p className="absolute left-[473.5px] top-[515.5px] m-0 whitespace-nowrap text-[17px] font-medium leading-[24px] tracking-[-0.013em] text-[var(--parent-subtext-muted)]">나이대에 맞춰 동화를 알맞게 만들어요.</p>
        <button type="submit" className={`${BTN_GREEN} left-[473.5px] top-[562.5px] h-[68px] w-[526px] text-[22px] font-bold leading-[31px]`}>저장하고 시작하기</button>
      </form>
    </PaperProfileFrame>
  )
}
export interface ProfileSelectViewProps { profiles: readonly ChildProfile[]; selectedChildId?: string | null; onSelect: (profile: ChildProfile) => void; onAdd: () => void; onManage: () => void; onExitToKidMode?: () => void }
export function ProfileSelectView({ profiles, selectedChildId = null, onSelect, onAdd, onManage, onExitToKidMode }: ProfileSelectViewProps) {
  return (
    <PaperProfileFrame x={47} y={45} w={1100} h={744}>
      <button type="button" onClick={onExitToKidMode} className={`${BTN_CREAM} z-10 left-[37.5px] top-[29.5px] h-[54px] w-[164px] text-[18px] font-bold leading-[25px]`}>아이 모드로</button>
      <button type="button" onClick={onManage} className={`${BTN} z-10 left-[886.5px] top-[29.5px] h-[54px] w-[171px] border-[1.5px] border-solid border-[var(--parent-border-soft)] bg-white text-[18px] font-bold leading-[25px] text-[var(--kids-ink-espresso)]`}>프로필 관리</button>
      <p className="pointer-events-none absolute left-[547.5px] top-[41.5px] m-0 w-[1060px] -translate-x-1/2 text-center text-[20px] font-bold leading-[28px] tracking-[-0.013em] text-[var(--parent-subtext-muted)]">자녀 프로필</p>
      <h1 className="absolute left-[547.5px] top-[137.5px] m-0 w-[1060px] -translate-x-1/2 text-center text-[39px] font-black leading-[55px] tracking-[-0.013em] text-[var(--kids-ink-espresso)]">누구의 프로필을 열까요?</h1>
      <p className="absolute left-[547.5px] top-[212.5px] m-0 w-[1060px] -translate-x-1/2 text-center text-[21px] font-medium leading-[29px] tracking-[-0.013em] text-[var(--parent-subtext-muted)]">아이마다 만든 동화와 학습 기록을 따로 볼 수 있어요.</p>
      <div data-testid="profile-card-list" className="absolute left-[35.5px] top-[283.5px] h-[318px] w-[1024px] overflow-x-auto overflow-y-hidden"><div className="flex h-full w-max min-w-full items-center justify-center gap-[22px] px-[61px]">
        {profiles.map((profile) => {
          const isSelected = selectedChildId === profile.id
          return (
            <button key={profile.id} type="button" aria-label={`${profile.nickname} 프로필 열기`} aria-pressed={isSelected} onClick={() => onSelect(profile)} className={`relative block h-[308px] w-[286px] shrink-0 cursor-pointer rounded-[30px] border-2 border-solid bg-[var(--kids-paper-cream)] p-0 ${isSelected ? 'border-[var(--kids-leaf-green)] ring-4 ring-[var(--parent-mint-bg)]' : 'border-[var(--kids-stitch-brown)]'}`}>
              <div className="absolute left-[72px] top-[25px] size-[138px] overflow-clip rounded-[69px] bg-white"><ChildAvatar avatar={profile.avatar} sizeClass="size-[138px]" /></div>
              <span className="absolute left-[141px] top-[178px] w-[246px] -translate-x-1/2 truncate text-center text-[28px] font-black leading-[39px] tracking-[-0.013em] text-[var(--kids-ink-espresso)]">{profile.nickname}</span>
              <span className={`absolute left-[82px] top-[233px] flex h-[34px] w-[118px] items-center justify-center rounded-[17px] text-[16px] font-bold leading-[22px] tracking-[-0.013em] text-[var(--kids-ink-espresso)] ${profile.ageGroup === '6-7' ? 'bg-[var(--parent-amber-bg)]' : 'bg-[var(--parent-mint-bg)]'}`}>{AGE_GROUP_LABEL[profile.ageGroup]}</span>
            </button>
          )
        })}
        <button type="button" aria-label="자녀 추가" onClick={onAdd} className="relative block h-[308px] w-[286px] shrink-0 cursor-pointer rounded-[30px] border-2 border-dashed border-[var(--kids-stitch-brown)] bg-[#f6efdd] p-0">
          <span aria-hidden className="absolute left-[85px] top-[43px] block size-[112px] rounded-[56px] bg-[var(--kids-paper-cream)]"><span className="absolute left-[56px] top-[10px] w-[72px] -translate-x-1/2 text-center text-[58px] font-medium leading-[81px] tracking-[-0.013em] text-[var(--parent-mint-ink)]">+</span></span>
          <span className="absolute left-[141px] top-[178px] w-[246px] -translate-x-1/2 text-center text-[26px] font-bold leading-[36px] tracking-[-0.013em] text-[var(--parent-mint-ink)]">자녀 추가</span>
          <span className="absolute left-[141px] top-[237px] w-[246px] -translate-x-1/2 text-center text-[17px] font-medium leading-[24px] tracking-[-0.013em] text-[var(--parent-subtext-muted)]">새 프로필 만들기</span>
        </button>
      </div></div>
      <p className="absolute left-[547.5px] top-[650.5px] m-0 w-[1060px] -translate-x-1/2 text-center text-[18px] font-medium leading-[25px] tracking-[-0.013em] text-[var(--parent-subtext-muted)]">애칭이나 나이대를 바꾸려면 프로필 관리를 눌러 주세요.</p>
    </PaperProfileFrame>
  )
}
export interface ProfileManageViewProps { profiles: readonly ChildProfile[]; onBack: () => void; onAdd: () => void; onEdit: (profile: ChildProfile) => void; onDelete: (profile: ChildProfile) => void }
export function ProfileManageView({ profiles, onBack, onAdd, onEdit, onDelete }: ProfileManageViewProps) {
  return (
    <PaperProfileFrame x={72} y={54} w={1050} h={726}>
      <button type="button" onClick={onBack} className={`${BTN_CREAM} z-10 left-[37.5px] top-[21.5px] h-[50px] w-[152px] whitespace-pre text-[18px] font-bold leading-[25px]`}>{'‹   돌아가기'}</button>
      <h1 className="pointer-events-none absolute left-[522.5px] top-[27.5px] m-0 w-[1010px] -translate-x-1/2 text-center text-[27px] font-black leading-[38px] tracking-[-0.013em] text-[var(--kids-ink-espresso)]">프로필 관리</h1>
      <div aria-hidden className="pointer-events-none absolute left-[39.5px] top-[96.5px] h-px w-[966px] bg-[var(--parent-border-soft)]" />
      <p className="pointer-events-none absolute left-[51.5px] top-[127.5px] m-0 whitespace-nowrap text-[31px] font-black leading-[43px] tracking-[-0.013em] text-[var(--kids-ink-espresso)]">등록한 자녀</p>
      <button type="button" onClick={onAdd} className={`${BTN_GREEN} z-10 left-[792.5px] top-[116.5px] h-[58px] w-[200px] whitespace-pre text-[19px] font-bold leading-[27px]`}>{'＋  자녀 추가'}</button>
      <div data-testid="profile-manage-list" className="absolute left-[51.5px] top-[199.5px] flex h-[379px] w-[942px] flex-col gap-[14px] overflow-x-hidden overflow-y-auto">
        {profiles.map((profile) => (
          <div key={profile.id} className="relative h-[117px] w-full shrink-0 rounded-[24px] border-[1.5px] border-solid border-[var(--parent-border-soft)] bg-[var(--kids-paper-cream)]">
            <div className="absolute left-[20.5px] top-[14.5px] size-[84px] overflow-clip rounded-[42px] bg-white"><ChildAvatar avatar={profile.avatar} sizeClass="size-[84px]" /></div>
            <p className="absolute left-[132.5px] top-[18.5px] m-0 max-w-[485px] truncate text-[24px] font-black leading-[34px] tracking-[-0.013em] text-[var(--kids-ink-espresso)]">{profile.nickname}</p>
            <p className="absolute left-[133.5px] top-[61.5px] m-0 whitespace-nowrap text-[18px] font-medium leading-[25px] tracking-[-0.013em] text-[var(--parent-subtext-muted)]">{AGE_GROUP_LABEL[profile.ageGroup]}</p>
            <button type="button" aria-label={`${profile.nickname} 프로필 수정`} onClick={() => onEdit(profile)} className={`${BTN_CREAM} left-[637.5px] top-[26.5px] h-[60px] w-[137px] text-[19px] font-bold leading-[27px]`}>수정</button>
            <button type="button" aria-label={`${profile.nickname} 프로필 삭제`} onClick={() => onDelete(profile)} className={`${BTN} left-[792.5px] top-[26.5px] h-[60px] w-[122px] bg-[var(--parent-danger-bg)] text-[19px] font-bold leading-[27px] text-[var(--parent-danger-ink)]`}>삭제</button>
          </div>
        ))}
      </div>
      <div className="absolute left-[51.5px] top-[590.5px] h-[89px] w-[942px] rounded-[20px] bg-[var(--parent-amber-bg)]">
        <img alt="" className="pointer-events-none absolute left-[24px] top-[9px] h-[69px] w-[70px] max-w-none object-contain" src={profileAsset('bookshelf-icon.png')} />
        <p className="absolute left-[114px] top-[28px] m-0 whitespace-nowrap text-[20px] font-bold leading-[28px] tracking-[-0.013em] text-[var(--kids-ink-espresso)]">프로필을 삭제하면 그 아이의 동화와 학습 기록도 함께 삭제돼요.</p>
      </div>
    </PaperProfileFrame>
  )
}
export interface ProfileDeleteViewProps { profile: ChildProfile; onCancel: () => void; onConfirm: () => void }
export function ProfileDeleteView({ profile, onCancel, onConfirm }: ProfileDeleteViewProps) {
  return (
    <PaperProfileFrame x={155} y={95} w={884} h={644}>
      <div aria-hidden className="pointer-events-none absolute left-[397.5px] top-[32.5px] size-[84px] rounded-[42px] bg-[var(--parent-danger-bg)]"><p className="absolute left-[42px] top-[5px] m-0 w-[44px] -translate-x-1/2 text-center text-[50px] font-black leading-[70px] tracking-[-0.013em] text-[var(--parent-danger-ink)]">!</p></div>
      <h1 className="absolute left-[439.5px] top-[145.5px] m-0 w-[844px] -translate-x-1/2 truncate text-center text-[35px] font-black leading-[49px] tracking-[-0.013em] text-[var(--kids-ink-espresso)]">{`${profile.nickname} 프로필을 삭제할까요?`}</h1>
      <p className="absolute left-[439.5px] top-[210.5px] m-0 w-[844px] -translate-x-1/2 text-center text-[21px] font-medium leading-[29px] tracking-[-0.013em] text-[var(--parent-subtext-muted)]">한 번 삭제하면 다시 가져올 수 없어요.</p>
      <div className="absolute left-[51.5px] top-[282.5px] h-[157px] w-[776px] rounded-[24px] border-[1.5px] border-solid border-[var(--parent-border-soft)] bg-[var(--kids-paper-cream)]">
        <span className="absolute left-[21.5px] top-[21.5px] flex h-[34px] w-[122px] items-center justify-center rounded-[17px] bg-[var(--parent-danger-bg)] text-[16px] font-bold leading-[22px] tracking-[-0.013em] text-[var(--parent-danger-ink)]">삭제돼요</span>
        <p className="absolute left-[167.5px] top-[23.5px] m-0 whitespace-nowrap text-[19px] font-bold leading-[27px] tracking-[-0.013em] text-[var(--kids-ink-espresso)]">선택한 아이의 프로필, 저장한 동화, 학습 기록</p>
        <div aria-hidden className="absolute left-[22.5px] top-[76.5px] h-px w-[728px] bg-[var(--parent-border-soft)]" />
        <span className="absolute left-[21.5px] top-[99.5px] flex h-[34px] w-[122px] items-center justify-center rounded-[17px] bg-[var(--parent-mint-bg)] text-[16px] font-bold leading-[22px] tracking-[-0.013em] text-[var(--parent-mint-ink)]">유지돼요</span>
        <p className="absolute left-[167.5px] top-[101.5px] m-0 whitespace-nowrap text-[19px] font-medium leading-[27px] tracking-[-0.013em] text-[var(--kids-ink-espresso)]">보호자 계정과 다른 아이의 기록</p>
      </div>
      <button type="button" onClick={onCancel} className={`${BTN_CREAM} left-[51.5px] top-[506.5px] h-[76px] w-[374px] text-[23px] font-bold leading-[32px]`}>취소</button>
      <button type="button" onClick={onConfirm} className={`${BTN} left-[451.5px] top-[506.5px] h-[76px] w-[376px] bg-[var(--parent-danger-ink)] text-[23px] font-bold leading-[32px] text-white`}>프로필 삭제</button>
    </PaperProfileFrame>
  )
}
