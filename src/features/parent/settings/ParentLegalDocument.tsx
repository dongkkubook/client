import { useEffect, useRef } from 'react'
import { PaperPanel } from '../../../components/paper'
import { usePortraitFocusRestore } from '../../../components/paper/PaperModal'
import { LEGAL_DOCUMENTS, type LegalDocument, type LegalDocumentIcon, type LegalDocumentKind, type LegalDocumentTone } from './legalDocuments'
import { StageBackdrop } from '../ParentSurface'

const OBSCURED = '[inert],[aria-hidden="true"]'
const FOCUS_RING = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--paper-green)]'
const TONE_BG: Record<LegalDocumentTone, string> = { mint: 'bg-[#e5f2da]', sky: 'bg-[#e2f1fa]', amber: 'bg-[#fff0c6]' }
const SECTION_ICON_PATHS: Record<LegalDocumentIcon, string> = {
  person: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM4 18.5C4 15.8 7.6 14 12 14s8 1.8 8 4.5V19a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1v-.5Z',
  mic: 'M12 14.5c1.66 0 3-1.34 3-3v-6c0-1.66-1.34-3-3-3s-3 1.34-3 3v6c0 1.66 1.34 3 3 3ZM17.91 11.5c-.49 0-.9.36-.98.85-.41 2.35-2.46 4.15-4.93 4.15s-4.52-1.8-4.93-4.15c-.08-.49-.49-.85-.98-.85-.61 0-1.09.54-1 1.14.49 3 2.89 5.35 5.91 5.78v2.08c0 .55.45 1 1 1s1-.45 1-1v-2.08c3.02-.43 5.42-2.78 5.91-5.78.1-.6-.39-1.14-1-1.14Z',
  lock: 'M18 9h-1V7a5 5 0 0 0-10 0v2H6a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-9a2 2 0 0 0-2-2ZM9 9V7a3 3 0 0 1 6 0v2H9ZM12 17.5a2 2 0 1 1 0-4 2 2 0 0 1 0 4Z',
}

export interface ParentLegalDocumentProps {
  kind: LegalDocumentKind
  document?: LegalDocument
  backLabel?: string
  onBack: () => void
  onSwitchKind?: (next: LegalDocumentKind) => void
}

/** P-28K·P-28L 및 추후 W-19에서 재사용하는 읽기 전용 약관·개인정보처리방침 화면. */
export function ParentLegalDocument({
  kind,
  document: customDocument,
  backLabel = '← 설정',
  onBack,
  onSwitchKind,
}: ParentLegalDocumentProps) {
  const doc = customDocument ?? LEGAL_DOCUMENTS[kind]
  const headerBadge = doc.statusLabel ?? doc.version
  const backText = backLabel.replace(/^←\s*/, '')
  const rootRef = useRef<HTMLDivElement>(null)
  const backRef = useRef<HTMLButtonElement>(null)
  const scrollRef = useRef<HTMLDivElement>(null)
  // 초기 포커스 전에 focusin 리스너를 먼저 등록해야 회전 복귀 시 대상을 복원할 수 있다.
  usePortraitFocusRestore(rootRef, true)
  useEffect(() => {
    const el = backRef.current
    if (el && !el.closest(OBSCURED)) el.focus()
  }, [])
  useEffect(() => {
    if (scrollRef.current) scrollRef.current.scrollTop = 0
  }, [kind, doc])
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const root = rootRef.current
      if (!root || root.closest(OBSCURED) || e.defaultPrevented || e.isComposing || e.key !== 'Escape') return
      e.preventDefault()
      onBack()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [onBack])

  return (
    <div ref={rootRef} tabIndex={-1} data-screen={doc.kind} className="relative size-full text-[var(--kids-ink-espresso)] outline-none">
      <StageBackdrop dim="var(--parent-dim-login)" />
      <div className="absolute inset-0 px-[47px] py-[38px]">
        <PaperPanel className="flex size-full flex-col px-[37px] pt-[22px] pb-[48px] tracking-[-0.013em]">
          <header className="relative flex h-[76px] shrink-0 items-start justify-center border-b border-[#dfceae]">
            <button
              ref={backRef}
              type="button"
              aria-label={backLabel}
              onClick={onBack}
              className={`parent-btn-cream absolute top-0 left-0 flex h-[52px] w-[166px] cursor-pointer items-center justify-center gap-[6px] rounded-[18px] text-[18px] leading-[25px] font-bold ${FOCUS_RING}`}
            >
              <svg aria-hidden="true" viewBox="0 0 24 24" className="size-6 shrink-0" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M19 12H5m6-6-6 6 6 6" />
              </svg>
              <span>{backText}</span>
            </button>
            <h1 className="pointer-events-none max-w-[560px] text-center text-[31px] leading-[46px] font-black">{doc.title}</h1>
            {headerBadge && (
              <span className="pointer-events-none absolute top-[9px] right-0 inline-flex h-[34px] items-center rounded-[17px] bg-[var(--parent-badge-amber)] px-[18px] text-[16px] leading-[22px] font-bold whitespace-nowrap text-[var(--parent-amber-ink)]">
                {headerBadge}
              </span>
            )}
          </header>
          <h2 className="mt-[35px] shrink-0 px-[40px] text-[28px] leading-[39px] font-black">{doc.subtitle}</h2>
          <div
            ref={scrollRef}
            tabIndex={0}
            role="region"
            aria-label={`${doc.title} 본문`}
            className={`mx-[40px] mt-[30px] h-[401px] shrink-0 overflow-y-auto rounded-[26px] border-[1.5px] border-[#dfceae] bg-white ${FOCUS_RING}`}
          >
            <ul className="divide-y divide-[#dfceae] px-[26px]">
              {doc.sections.map((section, index) => (
                <li key={`${index}-${section.title}`} className="flex items-start gap-[22px] pt-[24px] pb-[30px] last:pb-[24px]">
                  <span aria-hidden="true" className={`mt-[11px] grid size-[56px] shrink-0 place-items-center rounded-full text-[#285f31] ${TONE_BG[section.tone]}`}>
                    <svg viewBox="0 0 24 24" className="size-[31px]" fill="currentColor" fillRule={section.icon === 'lock' ? 'evenodd' : undefined}>
                      <path d={SECTION_ICON_PATHS[section.icon]} />
                    </svg>
                  </span>
                  <div className="min-w-0 flex-1">
                    <h3 className="text-[22px] leading-[31px] font-bold text-[var(--kids-ink-espresso)]">{section.title}</h3>
                    <p className="mt-[12px] text-[18px] leading-[25px] font-medium text-[#705741]">{section.description}</p>
                  </div>
                </li>
              ))}
            </ul>
          </div>
          {onSwitchKind && (
            <div className="mt-[35px] flex shrink-0 justify-center">
              <button
                type="button"
                onClick={() => onSwitchKind(doc.switchTo)}
                className={`parent-btn-cream flex h-[64px] w-[460px] cursor-pointer items-center justify-center rounded-[18px] text-[20px] leading-[28px] font-bold ${FOCUS_RING}`}
              >
                {doc.switchLabel}
              </button>
            </div>
          )}
        </PaperPanel>
      </div>
    </div>
  )
}
