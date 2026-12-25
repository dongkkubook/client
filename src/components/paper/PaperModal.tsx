import { useEffect, useRef, type ReactNode } from 'react'
import { PaperButton, PaperPanel } from './PaperPrimitives'

const FOCUSABLE = 'a[href],button:not(:disabled),input:not(:disabled):not([type="hidden"]),select:not(:disabled),textarea:not(:disabled),[tabindex]:not([tabindex="-1"])'
const OBSCURED = '[inert],[aria-hidden="true"]'
const getFocusables = (d: HTMLElement) => Array.from(d.querySelectorAll<HTMLElement>(FOCUSABLE)).filter((el) => {
  if (el.tabIndex < 0 || el.closest('[hidden],[inert]')) return false
  for (let n: HTMLElement | null = el; n && n !== d; n = n.parentElement) { const s = getComputedStyle(n); if (s.display === 'none' || s.visibility === 'hidden') return false }
  return true
})
export interface PaperModalProps { open: boolean; danger?: boolean; pending?: boolean; title: string; description?: string; confirmLabel?: string; cancelLabel?: string; onConfirm: () => void; onCancel: () => void; onClose?: () => void; children?: ReactNode }
/** 딤 배경과 확인/취소 버튼, 포커스 트랩·복원·Esc 닫기를 제공하는 종이 모달. */
export function PaperModal({ open, danger, pending, title, description, confirmLabel = '확인', cancelLabel = '취소', onConfirm, onCancel, onClose, children }: PaperModalProps) {
  const dialogRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const d = dialogRef.current; if (!open || !d || d.closest(OBSCURED)) return
    const prev = document.activeElement instanceof HTMLElement ? document.activeElement : null
    for (const el of getFocusables(d)) { el.focus(); if (d.contains(document.activeElement) && document.activeElement !== d) break }
    if (!d.contains(document.activeElement)) d.focus()
    return () => { if (prev?.isConnected && !prev.closest(OBSCURED)) prev.focus() }
  }, [open])
  useEffect(() => {
    const dialog = dialogRef.current
    if (open && pending && dialog && !dialog.closest(OBSCURED)) dialog.focus()
  }, [open, pending])
  useEffect(() => {
    if (!open) return
    const onKeyDown = (e: KeyboardEvent) => {
      const d = dialogRef.current; if (!d || d.closest(OBSCURED) || e.defaultPrevented || e.isComposing) return
      if (e.key === 'Escape') { e.preventDefault(); if (!pending) (onClose ?? onCancel)(); return }
      if (e.key !== 'Tab') return
      const list = getFocusables(d), idx = document.activeElement instanceof HTMLElement ? list.indexOf(document.activeElement) : -1
      if (!list.length) { e.preventDefault(); d.focus(); return }
      if (e.shiftKey ? idx <= 0 : idx === -1 || idx === list.length - 1) { e.preventDefault(); list[e.shiftKey ? list.length - 1 : 0].focus() }
    }
    window.addEventListener('keydown', onKeyDown); return () => { window.removeEventListener('keydown', onKeyDown) }
  }, [open, onCancel, onClose, pending])
  if (!open) return null
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[var(--bg-dim)] p-6">
      <div ref={dialogRef} role="dialog" aria-modal="true" aria-label={title} tabIndex={-1} className={danger ? 'w-[884px] outline-none' : 'w-full max-w-[520px] outline-none'}>
        <PaperPanel className="flex flex-col items-center gap-5 px-8 py-8 text-center">
          {danger && <span aria-hidden className="grid size-[84px] place-items-center rounded-full bg-[var(--parent-danger-bg)] text-5xl font-black text-[var(--parent-danger-ink)]">!</span>}
          <h2 className="max-w-full max-h-24 overflow-auto break-all m-0 text-3xl font-black text-[var(--text-primary)]">{title}</h2>
          {description ? <p className="m-0 text-lg font-medium text-[var(--paper-brown)]">{description}</p> : null}
          {children}
          <div className="flex w-full justify-center gap-4 pt-2">
            <PaperButton disabled={pending} variant="secondary" onClick={onCancel} className={danger ? 'w-[320px]' : 'min-w-[140px]'}>{cancelLabel}</PaperButton>
            <PaperButton disabled={pending} variant={danger ? 'danger' : 'primary'} onClick={onConfirm} className={danger ? 'w-[320px]' : 'min-w-[140px]'}>{confirmLabel}</PaperButton>
          </div>
        </PaperPanel>
      </div>
    </div>
  )
}
