import { useEffect, useRef, useState } from 'react'
import { PaperPanel } from '../../components/paper'
import { profileRequest } from './profileRequest'
import type { SettingsClient } from './settings'
const OBSCURED = '[inert],[aria-hidden="true"]'
function getFocusables(d: HTMLElement) {
  const candidates = d.querySelectorAll<HTMLElement>('button,input,a[href],select,textarea,[tabindex]')
  return Array.from(candidates).filter(el => el.tabIndex >= 0 && !el.matches(':disabled,input[type=hidden]')
    && !el.closest('[hidden],[inert]') && (el.checkVisibility?.({ visibilityProperty: true }) ?? true))
}
export const LOCK_PATH = 'M18 8h-1V6a5 5 0 0 0-10 0v2H6a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V10a2 2 0 0 0-2-2Z'
  + 'M9 6a3 3 0 0 1 6 0v2H9V6Zm3 11a2 2 0 1 1 0-4 2 2 0 0 1 0 4Z'
const BTN = 'h-[66px] flex-1 cursor-pointer rounded-[18px] text-[20px] font-bold disabled:opacity-50'
const ITEMS = [
  ['가족과 함께 쓰던 기록', '자녀 프로필, 동화, 목소리와 학습 기록이 삭제되고 가족 연결이 끊겨요.'],
  ['정기 구독 확인', '이용권이 있다면 결제한 스토어에서 구독 해지 여부를 확인해 주세요.'],
] as const
type Props = {
  kind: 'P-28O' | 'P-28P', guardianName: string, provider: string
  client: SettingsClient, trigger: HTMLElement, onSuccess?: () => void, onClose: () => void
}
export function ParentSettingsModal({ kind, guardianName, provider, client, trigger, onSuccess, onClose }: Props) {
  const [agreed, setAgreed] = useState(false)
  const [status, setStatus] = useState<'idle' | 'pending' | 'error'>('idle')
  const pending = status === 'pending'
  const error = status === 'error'
  const request = useRef<AbortController | null>(null)
  const dialogRef = useRef<HTMLDivElement>(null)
  const isWithdraw = kind === 'P-28P'
  const title = isWithdraw ? '회원 탈퇴 전에 확인해 주세요' : '이 기기에서 로그아웃할까요?'
  useEffect(() => {
    const d = dialogRef.current
    if (d && !d.closest(OBSCURED)) (getFocusables(d)[0] ?? d).focus()
    return () => {
      request.current?.abort()
      if (trigger.isConnected && !trigger.closest(OBSCURED)) trigger.focus()
    }
  }, [trigger])
  useEffect(() => {
    const d = dialogRef.current
    if (pending && d && !d.closest(OBSCURED)) d.focus()
  }, [pending])
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const d = dialogRef.current
      if (!d || d.closest(OBSCURED) || e.defaultPrevented || e.isComposing) return
      if (e.key === 'Escape') {
        e.preventDefault()
        if (!pending) onClose()
      }
      if (e.key !== 'Tab') return
      const list = getFocusables(d)
      if (!list.length) list.push(d)
      const idx = document.activeElement instanceof HTMLElement ? list.indexOf(document.activeElement) : -1
      if (e.shiftKey ? idx <= 0 : idx === -1 || idx === list.length - 1) {
        e.preventDefault()
        list[e.shiftKey ? list.length - 1 : 0].focus()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [pending, onClose])
  async function confirm() {
    if (request.current || (isWithdraw && !agreed)) return
    const controller = new AbortController()
    request.current = controller
    setStatus('pending')
    try {
      await profileRequest(controller.signal, signal => isWithdraw ? client.withdraw(signal) : client.logout(signal))
    } catch {
      request.current = null
      if (!controller.signal.aborted) setStatus('error')
      return
    }
    if (controller.signal.aborted) return
    onClose()
    onSuccess?.()
  }
  const size = isWithdraw ? 'h-[736px] w-[862px] pt-[30px] pb-[44px]' : 'h-[612px] w-[814px] pt-[36px] pb-[50px]'
  const submit = isWithdraw ? (pending ? '탈퇴 중…' : '회원 탈퇴') : (pending ? '로그아웃 중…' : '로그아웃')
  const card = 'mt-[34px] grid h-[243px] w-[758px] grid-rows-2 divide-y divide-[#dfceae] rounded-[26px] border-[1.5px] border-[#dfceae] bg-white px-[26px]'
  return <div className="fixed inset-0 z-50 flex items-center justify-center">
    <div ref={dialogRef} role="dialog" aria-modal="true" aria-label={title} tabIndex={-1} data-screen={kind} className="outline-none">
      <PaperPanel className={`flex flex-col items-center px-[49px] text-center tracking-[-0.013em] text-[#3b281b] ${size}`}>
        {isWithdraw ? <>
          <span aria-hidden className="grid size-[84px] shrink-0 place-items-center rounded-full bg-[#ffe5d9] text-[#b63b29]">
            <svg viewBox="0 0 24 24" className="size-[42px]" fill="currentColor"><path d={LOCK_PATH} /></svg></span>
          <h2 className="mt-[19px] text-[31px] leading-[43px] font-black">{title}</h2>
          <div className={`${card} text-left`}>
            {ITEMS.map(([head, body], i) => <div key={head} className={i ? 'pt-[19px]' : 'pt-[18px]'}>
              <p className="text-[21px] leading-[29px] font-bold">{head}</p>
              <p className="mt-[13px] text-[18px] leading-[25px] font-medium text-[#705741]">{body}</p>
            </div>)}
          </div>
          <label className="mt-[22px] flex h-[54px] w-[758px] cursor-pointer items-center gap-[15px] pl-[3px] text-left">
            <input type="checkbox" checked={agreed} disabled={pending} onChange={e => setAgreed(e.target.checked)}
              className="size-[36px] shrink-0 cursor-pointer appearance-none rounded-[9px] border-2 border-[#b89c76] bg-white
                checked:border-[#b63b29] checked:bg-[#b63b29] focus-visible:ring-2 focus-visible:ring-[#3d8b40]
                checked:after:mt-[3px] checked:after:mx-auto checked:after:block checked:after:h-5 checked:after:w-3 checked:after:rotate-45
                checked:after:border-r-[3px] checked:after:border-b-[3px] checked:after:border-white" />
            <span className="text-[19px] leading-[27px] font-bold">위 내용을 읽었으며 탈퇴 후에는 기록을 복구할 수 없음을 확인했어요.</span>
          </label>
          <div className="mt-[42px] h-[22px] text-[16px] leading-[22px]">
            {error ? <p role="alert" className="font-bold text-[#b63b29]">회원 탈퇴를 완료하지 못했어요. 다시 시도해 주세요.</p>
              : <p className="font-medium text-[#705741]">시연 중에는 계정이나 기록이 삭제되지 않아요.</p>}
          </div>
        </> : <>
          <img alt="" src="/assets/parent/book-rabbit.png" className="h-[154px] w-[111px] object-contain" />
          <h2 className="mt-[16px] text-[34px] leading-[48px] font-black">{title}</h2>
          <p className="mt-[14px] text-[21px] leading-[29px] font-medium whitespace-pre-wrap text-[#705741]">{`${guardianName}  ·  ${provider} 계정`}</p>
          <div className="mt-[36px] w-[698px] rounded-[26px] border-[1.5px] border-[#dfceae] bg-[#fff0c6] px-6 py-[24px] text-[19px] font-medium">
            <p>동화와 학습 기록은 계정에 그대로 남아요.</p>
            <p>다시 보려면 같은 계정으로 로그인해 주세요.</p>
          </div>
          <div className="mt-3 min-h-[24px]">
            {error && <p role="alert" className="text-[16px] font-bold text-[#b63b29]">로그아웃하지 못했어요. 다시 시도해 주세요.</p>}
          </div>
        </>}
        <div className={`flex w-full gap-[18px] ${isWithdraw ? 'mt-[27px]' : 'mt-auto'}`}>
          <button type="button" disabled={pending} onClick={onClose} className={`parent-btn-cream ${BTN}`}>취소</button>
          <button type="button" disabled={pending || (isWithdraw && !agreed)} onClick={confirm}
            className={`${BTN} ${isWithdraw ? 'bg-[#b63b29] text-white disabled:cursor-not-allowed' : 'parent-btn-green'}`}>{submit}</button>
        </div>
      </PaperPanel>
    </div>
  </div>
}
