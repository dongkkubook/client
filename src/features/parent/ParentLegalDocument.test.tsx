import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, expect, test, vi } from 'vitest'
import { PaperShell } from '../../components/paper'
import { useSession } from '../../stores/session'
import { LEGAL_DOCUMENTS, ParentLegalDocument, ParentMain, type LegalDocument, type LegalDocumentKind, type LegalDocumentSection, type ParentLegalDocumentProps } from './index'

const EXCLUDED_COPY = /가족 초대|대표 보호자|이용권|결제|가격|갱신일|구독|학습 기록|가족에게 공유|문의하기|시안|예시 문구|시연|v1\.0\.0|@/
const child = { id: 'a', nickname: '도윤이', age: 6, filterLevel: 'balanced_protection' } as const
let root: ReturnType<typeof createRoot>
const node = document.createElement('div')
const btn = (label: string) =>
  Array.from(node.querySelectorAll('button')).find(
    b => !b.closest('[inert]') && (b.getAttribute('aria-label') === label || b.textContent?.trim() === label),
  )!
const click = (label: string) => act(async () => btn(label).click())
const press = (key: string, init: KeyboardEventInit = {}) =>
  act(async () => {
    window.dispatchEvent(new KeyboardEvent('keydown', { key, cancelable: true, ...init }))
  })
const rotate = (w: number, h: number) => {
  vi.stubGlobal('innerWidth', w)
  vi.stubGlobal('innerHeight', h)
  act(() => {
    window.dispatchEvent(new Event('resize'))
  })
}
const backdropCount = () => node.querySelectorAll('img[src="/assets/parent/stage-background.webp"]').length

async function setupMain() {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  rotate(1194, 834)
  root = createRoot(document.body.appendChild(node))
  useSession.setState({ profile: child, voiceId: null, safetyMode: child.filterLevel, pendingSafety: new Map() })
  const voice = { consentText: '', reading: '', read: vi.fn().mockResolvedValue({ consented: false, voices: [] }), grant: vi.fn(), revoke: vi.fn(), remove: vi.fn(), submit: vi.fn(), retry: vi.fn(), begin: vi.fn() }
  const overview = { saveLevel: vi.fn(), deleteBook: vi.fn(), books: vi.fn().mockResolvedValue([]), summary: vi.fn().mockResolvedValue({ softened: 0, blocked: 0 }) }
  await act(async () =>
    root.render(
      <ParentMain profiles={[child]} client={{ list: vi.fn(), create: vi.fn(), update: vi.fn(), remove: vi.fn() }}
        overview={overview} BookReader={() => null} onBookDeleted={vi.fn()} provider="카카오" voiceClient={voice}
        onProfilesChange={vi.fn()} onDeleted={vi.fn()} onExitToKidMode={vi.fn()} />,
    ),
  )
  await click('책장')
  await click('설정')
}

afterEach(() => {
  act(() => root.unmount())
  node.remove()
  useSession.setState(useSession.getInitialState())
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

test('임시 요약 문구·배지, 제외 문구 0건 및 읽기 전용 보장', async () => {
  await setupMain()
  for (const kind of ['P-28K', 'P-28L'] as const satisfies readonly LegalDocumentKind[]) {
    const doc = LEGAL_DOCUMENTS[kind]
    expect(doc.sections).toHaveLength(3)
    await click(doc.title)
    const screen = node.querySelector(`[data-screen="${kind}"]`)!
    expect(screen.textContent).toContain(doc.subtitle)
    expect(screen.textContent).toContain('문구는 법무 확인 전')
    expect(screen.textContent).not.toMatch(/시행일|개정일/)
    expect(screen.textContent).not.toMatch(EXCLUDED_COPY)
    if (kind === 'P-28L') {
      expect(screen.textContent).toContain('외부 AI 서비스')
      expect(screen.textContent).toContain('외부 음성 서비스')
    }
    expect(screen.querySelectorAll('input, form, [type="submit"]')).toHaveLength(0)
    expect(backdropCount()).toBe(1)
    await click('← 설정')
  }
})

test('정본 교체 시 version 배지 표시 및 배지 생략 호환', async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  rotate(1194, 834)
  root = createRoot(document.body.appendChild(node))
  const versioned: LegalDocument = { ...LEGAL_DOCUMENTS['P-28K'], statusLabel: undefined, version: '시행일 2026-01-01' }
  await act(async () => root.render(<PaperShell><ParentLegalDocument kind="P-28K" document={versioned} onBack={vi.fn()} /></PaperShell>))
  expect(node.textContent).toContain('시행일 2026-01-01')
  expect(node.textContent).not.toContain('문구는 법무 확인 전')
  const plain: LegalDocument = { ...LEGAL_DOCUMENTS['P-28K'], statusLabel: undefined, version: undefined }
  await act(async () => root.render(<PaperShell><ParentLegalDocument kind="P-28K" document={plain} onBack={vi.fn()} /></PaperShell>))
  expect(node.textContent).not.toContain('문구는 법무 확인 전')
  expect(node.textContent).not.toContain('시행일 2026-01-01')
  expect(node.querySelector('header > span')).toBeNull()
})

test('P-28A↔K·L 왕복, K↔L 교차 전환 scrollTop 초기화, 최초 포커스 복원 및 W-24 유지', async () => {
  await setupMain()
  const termsBtn = btn('이용약관')
  const privacyBtn = btn('개인정보처리방침')
  await click('이용약관')
  expect(node.querySelector('[data-screen="P-28K"]')).toBeTruthy()
  expect(document.activeElement).toBe(btn('← 설정'))
  await click('← 설정')
  expect(document.activeElement).toBe(termsBtn)

  await click('개인정보처리방침')
  expect(node.querySelector('[data-screen="P-28L"]')).toBeTruthy()
  await click('← 설정')
  expect(document.activeElement).toBe(privacyBtn)

  await click('이용약관')
  const region = () => node.querySelector<HTMLElement>('[role="region"]')!
  region().scrollTop = 180
  await click('개인정보처리방침 보기')
  expect([node.querySelector('[data-screen="P-28L"]') !== null, region().scrollTop]).toEqual([true, 0])
  region().scrollTop = 210
  await click('이용약관 보기')
  expect([node.querySelector('[data-screen="P-28K"]') !== null, region().scrollTop]).toEqual([true, 0])
  await click('← 설정')
  expect([Boolean(node.querySelector('[data-screen="P-28A"]')), document.activeElement]).toEqual([true, termsBtn])
  await click('← 돌아가기')
  expect(node.querySelector('[data-screen="W-24"]')).toBeTruthy()
})

test('Escape 닫기 및 isComposing·세로 inert 차단', async () => {
  await setupMain()
  const trigger = btn('이용약관')
  await click('이용약관')
  await press('Escape', { isComposing: true })
  expect(node.querySelector('[data-screen="P-28K"]')).toBeTruthy()
  rotate(834, 1194)
  await press('Escape')
  expect(node.querySelector('[data-screen="P-28K"]')).toBeTruthy()
  rotate(1194, 834)
  await press('Escape')
  expect([Boolean(node.querySelector('[data-screen="P-28A"]')), document.activeElement]).toEqual([true, trigger])
})

test('3해상도 세로→가로 회전 복귀 시 P-28K·P-28L 내부 포커스 복원', async () => {
  await setupMain()
  for (const [label, screen] of [['이용약관', 'P-28K'], ['개인정보처리방침', 'P-28L']] as const) {
    await click(label)
    for (const [w, h] of [[1194, 834], [1024, 768], [1280, 800]] as const) {
      rotate(h, w)
      const content = node.querySelector('[data-testid="paper-shell-content"]')!
      expect([Boolean(node.querySelector('[data-screen="SCR-18A"]')), content.getAttribute('aria-hidden')]).toEqual([true, 'true'])
      rotate(w, h)
      expect(document.activeElement).not.toBe(document.body)
      expect(node.querySelector(`[data-screen="${screen}"]`)!.contains(document.activeElement)).toBe(true)
    }
    await click('← 설정')
  }
})

test('긴 본문 주입 및 W-19 단독 재사용 계약', async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  rotate(1194, 834)
  root = createRoot(document.body.appendChild(node))
  const sections: LegalDocumentSection[] = Array.from({ length: 12 }, (_, i) => ({
    icon: (['person', 'mic', 'lock'] as const)[i % 3],
    tone: (['mint', 'sky', 'amber'] as const)[i % 3],
    title: `안내 항목 ${i + 1}`,
    description: `긴 본문 스크롤 검증용 문구입니다. 항목 번호는 ${i + 1}번이에요.`,
  }))
  const longDoc: LegalDocument = { ...LEGAL_DOCUMENTS['P-28K'], sections }
  const onBack = vi.fn()
  const onSwitchKind = vi.fn()
  const soloProps: ParentLegalDocumentProps = { kind: 'P-28K', document: longDoc, backLabel: '← 돌아가기', onBack }
  await act(async () => root.render(<PaperShell><ParentLegalDocument {...soloProps} /></PaperShell>))
  const region = node.querySelector<HTMLElement>('[role="region"]')!
  expect([region.tabIndex, region.querySelectorAll('li').length, node.querySelectorAll('button').length]).toEqual([0, 12, 1])
  expect(btn('← 돌아가기').textContent?.trim()).toBe('돌아가기')
  await click('← 돌아가기')
  expect(onBack).toHaveBeenCalledOnce()
  await act(async () => root.render(<PaperShell><ParentLegalDocument {...soloProps} onSwitchKind={onSwitchKind} /></PaperShell>))
  await click('개인정보처리방침 보기')
  expect(onSwitchKind).toHaveBeenCalledWith('P-28L')
})
