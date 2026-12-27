import { useState } from 'react'
import { PaperModal, PaperPanel } from '../../../components/paper'
import type { ChildProfile } from '../../../api/profileClient'
import { ParentLoginPanel } from '../login/ParentLoginPanel'
import { StageBackdrop } from '../ParentSurface'

export function ChildAvatar({ avatar, sizeClass }: { avatar: ChildProfile['avatar']; sizeClass: string }) {
  const isRabbit = avatar !== 'dino'
  return (
    <div className={`relative overflow-clip rounded-full ${isRabbit ? 'bg-[#fff0be]' : 'bg-[#e6f3d8]'} ${sizeClass}`}>
      <div className={`absolute ${isRabbit ? 'left-[13%] top-[8%] h-[142%] w-full' : 'left-[5%] top-[2%] h-[106%] w-[90%]'}`}>
        <img alt="" className="pointer-events-none absolute inset-0 size-full max-w-none object-contain" src={isRabbit ? '/assets/parent/book-rabbit.png' : '/assets/samples/dinosaur.png'} />
      </div>
    </div>
  )
}

interface ListProps {
  profiles: readonly ChildProfile[]
  pendingDeletes: ReadonlySet<string>
  listed: boolean
  pending: boolean
  onVerify: () => void
  onSelect: (child: ChildProfile) => void
  onEdit: (child?: ChildProfile) => void
  onExit?: () => void
  onCancel?: () => void
}

export function ProfileList({ profiles, onSelect, onEdit, onExit, onCancel, pendingDeletes, pending, listed, onVerify }: ListProps) {
  return <fieldset disabled={pending} data-screen="W-20A" className="relative size-full min-w-0 p-[48px] text-center font-bold text-[var(--text-primary)]">
    <StageBackdrop dim="var(--parent-dim-login)" />
    <PaperPanel className="size-full pt-[36px]">
      {(onCancel || onExit) && <button className="parent-btn-cream absolute left-10 top-8 h-[52px] w-[162px] rounded-2xl text-xl" onClick={onCancel ?? onExit}>‹ {onCancel ? '돌아가기' : '아이 모드로'}</button>}
      <h1 className="text-[26px] font-black">아이 프로필</h1>
      <h2 className="mt-[64px] text-[36px] font-black">{profiles.length ? '누구의 프로필을 열까요?' : '등록된 아이가 없어요.'}</h2>
      <p className="mt-4 text-xl text-[var(--parent-subtext-muted)]">아이마다 만든 동화를 따로 볼 수 있어요.</p>
      <div className="mx-10 mt-[52px] overflow-x-auto py-2">
        <div className="mx-auto flex w-max gap-6">
          {profiles.map(child => <div key={child.id} className="h-[362px] w-[284px] rounded-[30px] border-2 border-dashed border-[var(--paper-stitch)] bg-[var(--paper-cream)]">
            <button disabled={pendingDeletes.has(child.id)} aria-label={child.nickname + ' 프로필 열기'} onClick={() => onSelect(child)}
              className={`flex w-full flex-col items-center gap-3 rounded-[30px] px-4 pt-6 focus-visible:outline-offset-[-4px] ${pendingDeletes.has(child.id) ? 'pb-1 opacity-50' : 'pb-4'}`}>
              <ChildAvatar avatar={child.avatar} sizeClass="size-[138px] border-4 border-white" />
              <span className="max-w-full truncate text-[28px] font-black">{child.nickname}</span>
              <span className="w-[118px] rounded-full bg-[var(--parent-badge-mint)] text-xl leading-[34px]">{child.age}세</span>
            </button>
            {pendingDeletes.has(child.id) ? <>
              <p role="alert" className="mb-1 text-lg text-[var(--parent-danger-ink)]">! {listed ? '목록에 프로필이 남아 있어요' : '삭제 여부 확인 필요'}</p>
              <button aria-label={child.nickname + ' 삭제 여부 다시 확인'} className="parent-btn-cream h-[50px] w-[120px] rounded-2xl text-xl"
                onClick={onVerify}>{pending ? '확인 중…' : '다시 확인'}</button>
              <button aria-label={child.nickname + ' 프로필 다시 삭제'} className="ml-2 h-[50px] w-[120px] text-xl text-[var(--parent-danger-ink)]"
                onClick={() => onEdit(child)}>다시 삭제</button>
            </> : <button aria-label={child.nickname + ' 프로필 수정'} className="parent-btn-cream h-[50px] w-[138px] rounded-2xl text-xl"
              onClick={() => onEdit(child)}>수정</button>}
          </div>)}
          <button className="flex h-[362px] w-[284px] flex-col items-center justify-center gap-4 rounded-[30px] border-2 border-dashed border-[var(--paper-stitch)]" onClick={() => onEdit()}>
            <span aria-hidden className="grid size-24 place-items-center rounded-full bg-[var(--parent-badge-mint)] text-6xl text-[var(--parent-mint-ink)]">+</span>
            <span className="text-[28px] font-black">아이 추가</span>
            <span className="text-xl text-[var(--parent-subtext-muted)]">새 프로필 만들기</span>
          </button>
        </div>
      </div>
    </PaperPanel>
  </fieldset>
}

interface EditorProps {
  child?: ChildProfile
  first?: boolean
  deleting?: boolean
  pending: boolean
  failed: boolean
  deleteUnknown: boolean
  listed: boolean
  verifying: boolean
  onVerify: () => void
  onBack: () => void
  onSkip: () => void
  onDeletePrompt: (open: boolean) => void
  onSubmit: (fields?: Pick<ChildProfile, 'nickname' | 'age'>) => void
}

export function ProfileEditor({ child, first, deleting, pending, failed, deleteUnknown, listed, verifying, onVerify, onBack, onSkip, onDeletePrompt, onSubmit }: EditorProps) {
  const [name, setName] = useState(child?.nickname ?? '')
  const [age, setAge] = useState(child?.age)
  const [composing, setComposing] = useState(false)
  const [touched, setTouched] = useState(false)
  const nickname = name.trim()
  const unchanged = child && nickname === child.nickname && age === child.age
  const blocked = !nickname || !age || composing || unchanged || pending || deleting || deleteUnknown
  const validation = !nickname ? '애칭을 입력해 주세요.' : !age ? '나이를 선택해 주세요.' : ''
  const failure = child ? '저장하지 못했어요.' : '등록 여부를 확인할 수 없어요. 다시 시도해 주세요.'
  const unknownMessage = listed ? '목록에 프로필이 남아 있어요.' : '삭제 여부를 확인할 수 없어요.'
  const error = deleteUnknown ? unknownMessage : (touched && !composing && validation) || (failed && !deleting && failure)
  return <>
    <div aria-hidden={deleting} inert={deleting} className="size-full">
      <ParentLoginPanel screen="W-20" illustration={<div className="absolute left-[86px] top-[232px]">
        <ChildAvatar avatar={child?.avatar ?? 'rabbit'} sizeClass="size-[224px] border-4 border-white" />
      </div>}>
        <form className="absolute left-[473.5px] top-[33px] w-[526px] text-xl font-bold text-[var(--text-primary)]"
          onSubmit={event => {
            event.preventDefault()
            setTouched(true)
            if (!blocked && age) onSubmit({ nickname, age })
          }}>
          <fieldset disabled={pending}>
            <div className="flex h-[52px] justify-between">
              <button type="button" className="parent-btn-cream rounded-2xl px-6" onClick={onBack}>‹ 돌아가기</button>
              {first && <button type="button" className="rounded-2xl bg-[var(--parent-badge-mint)] px-6 text-[var(--parent-mint-ink)]" onClick={onSkip}>나중에 하기</button>}
              {deleteUnknown && <button type="button" className="parent-btn-cream rounded-2xl px-5" onClick={onVerify}>{verifying ? '확인 중…' : '다시 확인'}</button>}
              {child && <button type="button" className="px-4 text-[var(--parent-danger-ink)]" onClick={() => onDeletePrompt(true)}>
                {deleteUnknown ? '다시 삭제' : '프로필 삭제'}
              </button>}
            </div>
            <h1 className="mt-6 text-[36px] font-black">{child ? '프로필 수정' : '아이 프로필'}</h1>
            <p className="mt-2 text-[var(--parent-subtext-muted)]">{child ? '애칭과 나이를 바꿀 수 있어요.' : '애칭과 나이를 골라 주세요.'}</p>
            <label className="mt-12 block text-2xl">애칭
              <input value={name} disabled={deleteUnknown} placeholder="애칭을 입력해 주세요" autoComplete="off"
                onCompositionStart={() => setComposing(true)} onCompositionEnd={() => setComposing(false)}
                onBlur={() => setTouched(true)} onChange={e => setName(e.target.value)}
                className="mt-4 block h-[68px] w-full rounded-[18px] border-2 border-dashed border-[var(--paper-stitch)] bg-white px-5" />
            </label>
            <fieldset disabled={deleteUnknown} className="mt-8 grid grid-cols-3 gap-4">
              <legend className="mb-4 text-2xl">나이</legend>
              {([5, 6, 7] as const).map(value => <button key={value} type="button" aria-pressed={age === value}
                className="h-[62px] rounded-[18px] border-2 border-dashed border-[var(--paper-stitch)] bg-[var(--paper-cream)] text-2xl aria-pressed:border-solid aria-pressed:border-[var(--paper-green)] aria-pressed:bg-[var(--parent-badge-mint)]"
                onClick={() => { setAge(value); setTouched(true) }}>{value}세{age === value && <span aria-hidden> ✓</span>}</button>)}
            </fieldset>
            <div className="mt-3 h-[50px] text-center text-lg text-[var(--parent-subtext-muted)]">
              {error ? <p role="alert" className="text-[var(--parent-danger-ink)]">! {error}</p> : '나이에 맞춰 동화를 알맞게 만들어요.'}
            </div>
            <button type="submit" disabled={blocked} className="parent-btn-green h-[68px] w-full rounded-[18px] text-2xl disabled:opacity-50">
              {pending && !deleting && !deleteUnknown ? '저장 중…' : failed && !deleting ? '다시 시도' : first ? '저장하고 시작하기' : '저장하기'}
            </button>
          </fieldset>
        </form>
      </ParentLoginPanel>
    </div>
    {child && <PaperModal danger open={!!deleting} pending={pending} title={child.nickname + (deleteUnknown ? ' 프로필을 다시 삭제할까요?' : ' 프로필을 삭제할까요?')}
      description={deleteUnknown ? '프로필이 남아 있으면 다시 삭제해요. 삭제하면 되돌릴 수 없어요.' : '한 번 삭제하면 되돌릴 수 없어요.'} onCancel={() => onDeletePrompt(false)}
      confirmLabel={pending ? (verifying ? '확인 중…' : '삭제 중…') : deleteUnknown ? '다시 삭제' : failed ? '다시 시도' : '프로필 삭제'} onConfirm={() => onSubmit()}>
      <div data-screen="W-20E" className="grid w-full gap-6 rounded-3xl bg-[var(--paper-cream)] p-8 text-left text-xl">
        <p><strong className="mr-4 rounded-full bg-[var(--parent-danger-bg)] px-5 py-2">삭제돼요</strong>아이 프로필, 동화, 그림, 마스코트, 안전 집계</p>
        <p><strong className="mr-4 rounded-full bg-[var(--parent-badge-mint)] px-5 py-2">유지돼요</strong>보호자 계정과 목소리, 다른 아이의 기록</p>
        <p className="text-lg">관련 클라우드 파일과 외부 서비스 참조도 삭제 대상이며, 실제 삭제에는 시간이 걸릴 수 있어요.</p>
      </div>
      {!pending && (deleteUnknown || failed) && <p role="alert" className="text-xl text-[var(--parent-danger-ink)]">
        ! {deleteUnknown ? unknownMessage : '삭제하지 못했어요.'}
        {deleteUnknown && <button type="button" className="ml-4 min-h-12 px-3 font-bold underline" onClick={onVerify}>다시 확인</button>}
      </p>}
    </PaperModal>}
  </>
}
