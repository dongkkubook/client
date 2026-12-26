import { useEffect, useRef, useState } from 'react'
import { PaperModal } from '../../components/paper'
import { profileRequest } from './profileRequest'
import { isUncertainSettingsError, type SettingsClient } from './settings'

type ModalStatus = 'idle' | 'pending' | 'checking' | 'error' | 'unknown'
const ITEMS = [
  ['모든 기기에서 로그아웃돼요', '보호자 계정과 자녀 프로필, 동화, 목소리, 학습 기록이 모두 영구 삭제돼요.'],
  ['재가입해도 복구되지 않아요', '같은 소셜 계정으로 다시 가입해도 새 계정이 되며 이전 기록은 돌아오지 않아요.'],
] as const
const SUBMIT_LABEL = { pending: '탈퇴 중…', checking: '상태 확인 중…' } as const
const CHECKBOX_CLS = 'size-[36px] shrink-0 cursor-pointer appearance-none rounded-[9px] border-2 border-[#b89c76] bg-white checked:border-[var(--paper-red)] checked:bg-[var(--paper-red)] focus-visible:ring-2 focus-visible:ring-[#3d8b40] checked:after:mx-auto checked:after:mt-[3px] checked:after:block checked:after:h-5 checked:after:w-3 checked:after:rotate-45 checked:after:border-r-[3px] checked:after:border-b-[3px] checked:after:border-white disabled:cursor-not-allowed disabled:opacity-50'
type Props = {
  kind: 'P-28O' | 'P-28P', guardianName: string, provider: string, client: SettingsClient
  withdrawUnknown?: boolean, onWithdrawUnknownChange?: (unknown: boolean) => void, onSuccess?: () => void, onClose: () => void
}
/** 공용 PaperModal을 재사용해 P-28O(로그아웃)·P-28P(회원 탈퇴) 확인 창을 렌더링한다. */
export function ParentSettingsModal({ kind, guardianName, provider, client, withdrawUnknown = false, onWithdrawUnknownChange, onSuccess, onClose }: Props) {
  const isWithdraw = kind === 'P-28P'
  const [agreed, setAgreed] = useState(false)
  const [status, setStatus] = useState<ModalStatus>(() => (isWithdraw && withdrawUnknown ? 'unknown' : 'idle'))
  const busy = status === 'pending' || status === 'checking'
  const unknown = isWithdraw && status === 'unknown'
  const canCheckStatus = Boolean(client.checkAccountStatus)
  const request = useRef<AbortController | null>(null)
  useEffect(() => () => request.current?.abort(), [])
  const complete = () => {
    if (isWithdraw) onWithdrawUnknownChange?.(false)
    onClose()
    onSuccess?.()
  }
  async function run<T>(next: 'pending' | 'checking', task: (signal: AbortSignal) => Promise<T>) {
    const controller = new AbortController()
    request.current = controller
    setStatus(next)
    try {
      const value = await profileRequest(controller.signal, task)
      return controller.signal.aborted ? null : { ok: true as const, value }
    } catch (error) {
      return controller.signal.aborted ? null : { ok: false as const, error }
    } finally {
      if (request.current === controller) request.current = null
    }
  }
  async function confirm() {
    if (request.current || unknown || (isWithdraw && !agreed)) return
    if (!isWithdraw && client.localOnly) return complete()
    const result = await run('pending', signal => (isWithdraw ? client.withdraw(signal) : client.logout(signal)))
    if (!result) return
    if (result.ok) return complete()
    const uncertain = isWithdraw && isUncertainSettingsError(result.error)
    if (uncertain) onWithdrawUnknownChange?.(true)
    setStatus(uncertain ? 'unknown' : 'error')
  }
  async function checkStatus() {
    const check = client.checkAccountStatus
    if (request.current || !check) return
    const result = await run('checking', signal => check(signal))
    if (!result) return
    if (!result.ok) return setStatus('unknown')
    onWithdrawUnknownChange?.(false)
    if (result.value === 'deleted') return complete()
    setStatus('error')
  }
  const confirmLabel = isWithdraw
    ? (status === 'pending' || status === 'checking' ? SUBMIT_LABEL[status] : unknown && canCheckStatus ? '상태 다시 확인' : '회원 탈퇴')
    : (busy ? '로그아웃 중…' : '로그아웃')
  const withdrawAlert = unknown
    ? (canCheckStatus ? '탈퇴 여부를 확인하지 못했어요. 계정 상태를 먼저 확인해 주세요.' : '탈퇴 여부를 확인하지 못했어요. 계정 상태를 확인하기 전에는 다시 요청할 수 없어요.')
    : status === 'error' ? '회원 탈퇴를 완료하지 못했어요. 다시 시도해 주세요.' : null
  return <PaperModal open danger={isWithdraw} pending={busy} confirmDisabled={isWithdraw ? (unknown ? !canCheckStatus : !agreed) : false}
    screen={kind} title={isWithdraw ? '회원 탈퇴 전에 확인해 주세요' : '이 기기에서 로그아웃할까요?'}
    description={isWithdraw ? undefined : `${guardianName} · ${provider} 계정`}
    cancelLabel="취소" confirmLabel={confirmLabel} onCancel={onClose} onConfirm={unknown ? checkStatus : confirm}>
    {isWithdraw ? <>
      <div className="grid w-full divide-y divide-[#dfceae] rounded-[24px] border-[1.5px] border-[#dfceae] bg-white px-[26px] text-left">
        {ITEMS.map(([head, body]) => <div key={head} className="py-[18px]">
          <p className="text-[21px] leading-[29px] font-bold text-[var(--text-primary)]">{head}</p>
          <p className="mt-[8px] text-[18px] leading-[25px] font-medium text-[#705741]">{body}</p>
        </div>)}
      </div>
      <label className="flex w-full cursor-pointer items-center gap-[15px] text-left">
        <input type="checkbox" checked={agreed} disabled={busy || unknown} onChange={e => setAgreed(e.target.checked)} className={CHECKBOX_CLS} />
        <span className="text-[19px] leading-[27px] font-bold text-[var(--text-primary)]">위 내용을 읽었으며 탈퇴 후에는 기록을 복구할 수 없음을 확인했어요.</span>
      </label>
      {withdrawAlert && <p role="alert" className="text-[17px] leading-[24px] font-bold text-[var(--parent-danger-ink)]">{withdrawAlert}</p>}
    </> : <>
      <div className="w-full rounded-[22px] border-[1.5px] border-[#dfceae] bg-[var(--parent-badge-amber)] px-6 py-5 text-[18px] leading-[27px] font-medium text-[var(--text-primary)]">
        <p>동화와 학습 기록은 계정에 그대로 남아요.</p>
        <p>다시 보려면 같은 계정으로 로그인해 주세요.</p>
      </div>
      {status === 'error' && <p role="alert" className="text-[17px] font-bold text-[var(--parent-danger-ink)]">로그아웃하지 못했어요. 다시 시도해 주세요.</p>}
    </>}
  </PaperModal>
}
