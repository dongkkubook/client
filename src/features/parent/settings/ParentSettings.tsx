import { useEffect, useRef, useState } from 'react'
import { useClearContents } from './useClearContents'
import { PaperModal, PaperPanel } from '../../../components/paper'
import { usePortraitFocusRestore } from '../../../components/paper/PaperModal'
import type { ChildProfile } from '../../../api/profileClient'
import { ParentGate } from '../gate/ParentGate'
import { ParentLegalDocument } from './ParentLegalDocument'
import { ParentSettingsModal } from './ParentSettingsModal'
import { StageBackdrop } from '../ParentSurface'
import { defaultSettingsClient, type SettingsClient } from './settings'

const OBSCURED = '[inert],[aria-hidden="true"]'
const RETRY = 'parent-btn-cream ml-4 rounded-xl px-5 py-3'
const ROW = 'flex h-[84px] w-full items-center gap-4 rounded-[22px] border border-[var(--parent-badge-sand)] bg-white px-6 text-xl disabled:cursor-not-allowed disabled:opacity-65'
const LEGAL_LINK = 'cursor-pointer rounded-lg px-2 py-2 text-[18px] font-bold text-[var(--parent-subtext-muted)] underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--paper-green)]'
const ICONS = {
  logout: 'M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9',
  clear: 'M5 12h14',
  withdraw: 'M18 6 6 18M6 6l12 12',
} as const
const MenuIcon = ({ kind, danger }: { kind: keyof typeof ICONS, danger?: boolean }) => (
  <span aria-hidden className={`grid size-11 shrink-0 place-items-center rounded-full ${danger ? 'bg-[var(--parent-danger-bg)] text-[var(--parent-danger-ink)]' : 'bg-[var(--parent-badge-mint)] text-[var(--parent-mint-ink)]'}`}>
    <svg viewBox="0 0 24 24" className="size-6" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d={ICONS[kind]} /></svg>
  </span>
)
const chevron = <svg aria-hidden viewBox="0 0 24 24" className="ml-auto size-6 text-[var(--parent-subtext-muted)]" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="m9 6 6 6-6 6" /></svg>
function WithdrawGate({ onPass, onCancel }: { onPass: () => void, onCancel: () => void }) {
  const gateRef = useRef<HTMLDivElement>(null)
  usePortraitFocusRestore(gateRef, true)
  useEffect(() => {
    const el = gateRef.current
    if (el && !el.closest(OBSCURED)) (el.querySelector<HTMLElement>('button:not(:disabled)') ?? el).focus()
  }, [])
  return <div ref={gateRef} tabIndex={-1} className="relative size-full outline-none"><ParentGate exitLabel="← 돌아가기" onPass={onPass} onExitToKidMode={onCancel} /></div>
}
type OverlayKind = 'W-25' | 'W-25-again' | 'W-18' | 'P-28O' | 'P-28P' | 'P-28K' | 'P-28L'
export type ParentSettingsProps = {
  currentChild?: () => string | undefined
  clear?: ReturnType<typeof useClearContents>, scope?: string
  child: ChildProfile, provider: string, client?: SettingsClient, withdrawUnknown?: boolean
  onWithdrawUnknownChange?: (unknown: boolean) => void, onBack: () => void, onLoggedOut?: () => void, onAccountDeleted?: () => void
}
/** P-28A 1차 MVP 설정 화면. 로그아웃(P-28O)과 보호자 재확인(W-18) 후 탈퇴(P-28P)를 연결한다. */
export function ParentSettings({ clear: provided, currentChild, scope, child, provider, client = defaultSettingsClient, withdrawUnknown, onWithdrawUnknownChange, onBack, onLoggedOut, onAccountDeleted }: ParentSettingsProps) {
  const fallback = useClearContents()
  const clear = provided ?? fallback
  const { phase, pending } = clear
  const [target, setTarget] = useState({ client, scope, id: child.id })
  const [overlay, setOverlay] = useState<OverlayKind | null>(null)
  const [localWithdrawUnknown, setLocalWithdrawUnknown] = useState(false)
  if (target.client !== client || target.scope !== scope || target.id !== child.id) {
    setTarget({ client, scope, id: child.id })
    setOverlay(null)
  }
  useEffect(() => {
    if (phase !== 'done') return
    const timer = setTimeout(clear.dismiss, 5000)
    return () => clearTimeout(timer)
  }, [phase, clear])
  const submitting = useRef(false)
  const triggerRef = useRef<HTMLButtonElement | null>(null)
  const prevOverlayRef = useRef<OverlayKind | null>(null)
  const isWithdrawUnknown = withdrawUnknown ?? localWithdrawUnknown
  const guardianName = `${child.nickname} 보호자`
  const isGate = overlay === 'W-18'
  const isLegal = overlay === 'P-28K' || overlay === 'P-28L'
  const clearOverlay = clear.reconfirm ? 'W-25-again' : 'W-25'
  useEffect(() => {
    const wasOpen = prevOverlayRef.current !== null
    prevOverlayRef.current = overlay
    if (!wasOpen || overlay !== null) return
    const trigger = triggerRef.current
    triggerRef.current = null
    if (trigger?.isConnected && !trigger.closest(OBSCURED)) trigger.focus()
  }, [overlay])
  const open = (kind: OverlayKind) => (e: React.MouseEvent<HTMLButtonElement>) => {
    if (pending) return
    clear.dismiss()
    triggerRef.current = e.currentTarget
    setOverlay(kind)
  }
  const updateWithdrawUnknown = (next: boolean) => {
    setLocalWithdrawUnknown(next)
    onWithdrawUnknownChange?.(next)
  }
  return <div data-screen={overlay ? undefined : 'P-28A'} className="relative size-full text-[var(--text-primary)]">
    {!(isGate || isLegal) && <StageBackdrop dim={overlay ? 'transparent' : 'var(--parent-dim-login)'} />}
    <div inert={Boolean(overlay)} className={`absolute inset-0 px-[48px] pt-[28px] pb-[50px] ${overlay ? 'invisible pointer-events-none' : ''}`}>
      <PaperPanel className="size-full px-[37px] pt-[17px] font-bold">
        <header className="relative flex h-[82px] justify-center border-b border-[var(--parent-badge-sand)]">
          <button type="button" disabled={pending} onClick={onBack} className="parent-btn-cream absolute left-0 h-[52px] w-[166px] cursor-pointer rounded-[18px] text-lg">← 돌아가기</button>
          <h1 className="text-[30px] leading-[52px] font-black">설정</h1>
        </header>
        <div className="mt-8 grid grid-cols-[372px_1fr] items-start gap-6">
          <section className="rounded-[24px] border border-[var(--paper-stitch)] bg-[var(--parent-badge-amber)] p-4 text-center">
            <img alt="" className="mx-auto h-[110px]" src="/assets/parent/book-rabbit.webp" />
            <h2 className="mt-2 truncate text-[26px] font-black">{guardianName}</h2>
            <p className="mt-2 text-lg font-medium text-[var(--parent-subtext-muted)]">{provider} 계정으로 로그인 중</p>
          </section>
          <div className="space-y-4">
            <button type="button" disabled={pending} onClick={open('P-28O')} className={`${ROW} cursor-pointer`}><MenuIcon kind="logout" />로그아웃{chevron}</button>
            <div>
              <p className="my-4 text-xl text-[var(--parent-subtext-muted)]">삭제하면 되돌릴 수 없어요</p>
              <button type="button" disabled={!clear.canDelete || isWithdrawUnknown} onClick={open(clearOverlay)} className={`${ROW} cursor-pointer`}><MenuIcon kind="clear" />동화·목소리 모두 삭제{chevron}</button>
              {!clear.connected && <p className="mt-2">삭제 서비스가 아직 연결되지 않았어요.</p>}
            </div>
            <div>
              <button type="button" disabled={pending || !client.withdraw} onClick={open('W-18')} className={`${ROW} cursor-pointer text-[var(--parent-danger-ink)]`}><MenuIcon kind="withdraw" danger />회원 탈퇴{chevron}</button>
              {!client.withdraw && <p className="mt-2">회원 탈퇴는 아직 준비 중이에요.</p>}
            </div>
            <div className="mt-2 flex items-center gap-2 text-[var(--parent-subtext-muted)]">
              <button type="button" disabled={pending} onClick={open('P-28K')} className={LEGAL_LINK}>이용약관</button>
              <span aria-hidden="true">·</span>
              <button type="button" disabled={pending} onClick={open('P-28L')} className={LEGAL_LINK}>개인정보처리방침</button>
            </div>
          </div>
        </div>
        <div role={phase === 'failed' ? 'alert' : 'status'} className="mt-4 text-center text-lg">
          {phase === 'done' && '앱에서 모든 아이의 콘텐츠와 등록 목소리를 삭제했어요.'}
          {phase === 'failed' && <>
            <span className="font-bold text-[var(--parent-danger-ink)]">
              <span aria-hidden="true" className="mr-2 inline-grid size-6 place-items-center rounded-full bg-[var(--parent-danger-ink)] text-white">!</span>
              {clear.reconfirm ? '새 삭제 요청이 거절됐어요. 이전 삭제 결과는 아직 알 수 없어요.' : '삭제하지 못했어요.'}
            </span>
            <button type="button" className={RETRY} disabled={!clear.canDelete || isWithdrawUnknown} onClick={open(clearOverlay)}>다시 시도</button>
          </>}
          {phase === 'unknown' && '삭제 결과를 확인하지 못했어요. 먼저 목록을 확인해 주세요.'}
          {phase === 'empty' && '지금 목록에는 남은 항목이 없어요. 이전 삭제 결과는 아직 알 수 없어요.'}
          {phase === 'ready' && '목록에 남은 항목이 있어요. 이전 삭제 결과는 아직 알 수 없어요.'}
          {phase === 'retry' && (clear.confirmed ? '삭제했어요. 목록을 새로 불러오지 못했어요.' : '목록을 불러오지 못했어요. 삭제 결과는 아직 알 수 없어요.')}
          {clear.canRefresh && <button className={RETRY} onClick={() => void clear.run('refresh')}>목록 다시 불러오기</button>}
          {pending && '처리 중이에요.'}
        </div>
      </PaperPanel>
    </div>
    {isGate && <WithdrawGate onPass={() => setOverlay('P-28P')} onCancel={() => setOverlay(null)} />}
    {isLegal && <ParentLegalDocument kind={overlay} onBack={() => setOverlay(null)} onSwitchKind={next => setOverlay(next)} />}
    {(overlay === 'W-25' || overlay === 'W-25-again') && <PaperModal open danger screen="W-25" pending={pending}
      title="동화와 목소리를 모두 삭제할까요?" confirmLabel="영구 삭제"
      description="삭제하면 되돌릴 수 없어요." onCancel={() => setOverlay(null)}
      onConfirm={async () => {
        if (submitting.current || isWithdrawUnknown) return
        if (currentChild && currentChild() !== target.id) return setOverlay(null)
        submitting.current = true
        try {
          await clear.run('delete', overlay === 'W-25-again')
        } finally {
          submitting.current = false
          setOverlay(null)
        }
      }}>
      <p className="max-w-[680px] break-keep text-xl leading-9">
        모든 아이의 동화·그림·마스코트와 등록한 목소리를 삭제해요.
        클라우드 파일과 연결된 외부 음성 서비스 자료도 삭제 대상이에요.
        로그인과 아이 프로필은 그대로 유지돼요.
        {overlay === 'W-25-again' && ' 그사이 만든 동화와 목소리도 함께 지워져요.'}
      </p>
    </PaperModal>}
    {(overlay === 'P-28O' || overlay === 'P-28P') && <ParentSettingsModal kind={overlay} guardianName={guardianName} provider={provider} client={client}
      withdrawUnknown={isWithdrawUnknown} onWithdrawUnknownChange={updateWithdrawUnknown}
      onClose={() => setOverlay(null)} onSuccess={overlay === 'P-28O' ? onLoggedOut : onAccountDeleted} />}
  </div>
}
