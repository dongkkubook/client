import type { ComponentPropsWithoutRef, ReactNode } from 'react'

export type PaperButtonVariant = 'primary' | 'accent' | 'danger' | 'secondary'
const VARIANT_CLS: Record<PaperButtonVariant, string> = {
  primary: 'border-[var(--paper-green-border)] bg-[var(--paper-green)] text-white',
  accent: 'border-[var(--paper-cardboard)] bg-[var(--paper-yellow)] text-[var(--text-primary)]',
  danger: 'border-[#9e3820] bg-[var(--paper-red)] text-white',
  secondary: 'border-[var(--paper-stitch)] bg-[var(--paper-cream)] text-[var(--text-primary)]',
}

/** 점선 스티치와 종이 질감을 입힌 공용 카드 패널. */
export function PaperPanel({ className = '', children, ...props }: ComponentPropsWithoutRef<'div'>) {
  return (
    <div {...props} className={`relative isolate overflow-hidden rounded-[var(--paper-radius-panel)] border-[3px] border-dashed border-[var(--paper-stitch)] bg-[var(--paper-cushion)] shadow-[var(--shadow-panel)] ${className}`}>
      <span aria-hidden="true" className="paper-grain pointer-events-none absolute inset-0 -z-10 opacity-16" />
      {children}
    </div>
  )
}

export interface PaperButtonProps extends Omit<ComponentPropsWithoutRef<'button'>, 'type'> {
  variant?: PaperButtonVariant
}

/** 아동 터치 최소 크기(64px+)를 보장하는 종이 버튼. */
export function PaperButton({ variant = 'primary', className = '', ...props }: PaperButtonProps) {
  return (
    <button {...props} type="button" data-variant={variant}
      className={`inline-flex min-h-16 min-w-16 cursor-pointer items-center justify-center rounded-[var(--paper-radius-btn)] border-2 border-solid px-6 text-xl font-black shadow-[var(--shadow-key)] transition-transform active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50 ${VARIANT_CLS[variant]} ${className}`} />
  )
}

export interface OutlinedTextProps {
  text: string; size?: number; lineHeight?: number; strokeWidth?: number
  fill?: string; strokeColor?: string; className?: string
}

/** Chromium 외곽선 클리핑을 방지하는 SVG round-join 외곽선 텍스트. */
export function OutlinedText({ text, size = 44, lineHeight = 56, strokeWidth = 6, fill = 'var(--text-primary)', strokeColor = 'var(--border-scenery)', className = '' }: OutlinedTextProps) {
  const pad = Math.ceil(strokeWidth)
  const w = Math.ceil(size * Array.from(text).length * 0.96) + pad * 2
  const h = lineHeight + pad * 2
  return (
    <svg role="img" aria-label={text} width={w} height={h} viewBox={`0 0 ${w} ${h}`} className={`pointer-events-none block overflow-visible ${className}`}>
      <text x="50%" y={pad + lineHeight / 2} textAnchor="middle" dominantBaseline="central" fontSize={size} fill={fill} stroke={strokeColor} strokeWidth={strokeWidth * 2} strokeLinejoin="round" strokeLinecap="round" paintOrder="stroke fill" className="paper-outline-text">{text}</text>
    </svg>
  )
}

export interface PaperModalProps {
  open: boolean; title: string; description?: string; confirmLabel?: string; cancelLabel?: string
  onConfirm: () => void; onCancel: () => void; children?: ReactNode
}

/** 딤 배경과 확인/취소 버튼을 제공하는 종이 모달. */
export function PaperModal({ open, title, description, confirmLabel = '확인', cancelLabel = '취소', onConfirm, onCancel, children }: PaperModalProps) {
  if (!open) return null
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[var(--bg-dim)] p-6">
      <div role="dialog" aria-modal="true" aria-label={title} className="w-full max-w-[520px]">
        <PaperPanel className="flex flex-col items-center gap-5 px-8 py-8 text-center">
          <h2 className="m-0 text-3xl font-black text-[var(--text-primary)]">{title}</h2>
          {description ? <p className="m-0 text-lg font-medium text-[var(--paper-brown)]">{description}</p> : null}
          {children}
          <div className="flex w-full justify-center gap-4 pt-2">
            <PaperButton variant="secondary" onClick={onCancel} className="min-w-[140px]">{cancelLabel}</PaperButton>
            <PaperButton variant="primary" onClick={onConfirm} className="min-w-[140px]">{confirmLabel}</PaperButton>
          </div>
        </PaperPanel>
      </div>
    </div>
  )
}
