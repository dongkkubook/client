import type { ComponentPropsWithoutRef } from 'react'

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
export { PaperModal, type PaperModalProps } from './PaperModal'
