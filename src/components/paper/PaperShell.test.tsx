import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { OutlinedText, PaperButton, PaperModal, PaperPanel, PaperShell } from './index'

const actEnv = globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean }
const prevActEnv = actEnv.IS_REACT_ACT_ENVIRONMENT
let container: HTMLDivElement, root: Root
beforeEach(() => { actEnv.IS_REACT_ACT_ENVIRONMENT = true; container = document.createElement('div'); document.body.append(container); root = createRoot(container) })
afterEach(() => { act(() => { root.unmount() }); container.remove(); if (prevActEnv === undefined) delete actEnv.IS_REACT_ACT_ENVIRONMENT; else actEnv.IS_REACT_ACT_ENVIRONMENT = prevActEnv })
const findButton = (label: string) => Array.from(container.querySelectorAll('button')).find((b) => b.getAttribute('aria-label') === label || b.textContent?.trim() === label)

test('세로 강제 모드에서 SCR-18A 회전 안내 문구와 로컬 에셋을 렌더링한다', () => {
  act(() => { root.render(<PaperShell forceOrientation="portrait"><p>본문</p></PaperShell>) })
  expect(container.querySelector('[data-screen="SCR-18A"]')).not.toBeNull()
  expect(container.textContent).toContain('태블릿을 옆으로')
  expect(container.textContent).toContain('돌려 봐요!')
  expect(container.textContent).not.toContain('본문')
  for (const img of Array.from(container.querySelectorAll('img'))) expect(img.getAttribute('src')).toMatch(/^\/assets\/paper\//)
})

test('소리 안내 모드에서 SCR-18B를 표시하고 소리 켜기 클릭 시 콜백을 1회 호출한다', () => {
  const onEnableSound = vi.fn()
  act(() => { root.render(<PaperShell forceOrientation="landscape" showSoundGuide onEnableSound={onEnableSound}><p>본문</p></PaperShell>) })
  expect(container.querySelector('[data-screen="SCR-18B"]')).not.toBeNull()
  expect(container.textContent).toContain('콕 누르면')
  expect(container.textContent).toContain('소리가 나와요!')
  const btn = findButton('소리 켜기')
  expect(btn?.getAttribute('type')).toBe('button')
  expect(btn?.className).toContain('min-w-16')
  expect(btn?.className).toContain('min-h-16')
  act(() => { btn?.click() })
  expect(onEnableSound).toHaveBeenCalledTimes(1)
})

test('정상 가로 상태에서 안내 화면 없이 본문을 렌더링한다', () => {
  act(() => { root.render(<PaperShell forceOrientation="landscape"><p>동화 본문</p></PaperShell>) })
  expect(container.querySelector('[data-screen="SCR-18A"]')).toBeNull()
  expect(container.querySelector('[data-screen="SCR-18B"]')).toBeNull()
  expect(container.textContent).toContain('동화 본문')
})

test('PaperPanel·PaperButton·OutlinedText·PaperModal의 기본 속성과 확인/취소가 동작한다', () => {
  const onConfirm = vi.fn(), onCancel = vi.fn()
  act(() => {
    root.render(
      <PaperPanel data-testid="panel">
        <PaperButton variant="accent">시작</PaperButton>
        <OutlinedText text="안녕" />
        <PaperModal open title="알림" description="계속할까요?" onConfirm={onConfirm} onCancel={onCancel} />
      </PaperPanel>,
    )
  })
  expect(container.querySelector('[data-testid="panel"]')?.className).toContain('border-dashed')
  expect(container.querySelector('.paper-grain')).not.toBeNull()
  const btn = findButton('시작')
  expect(btn?.getAttribute('type')).toBe('button')
  expect(btn?.getAttribute('data-variant')).toBe('accent')
  expect(btn?.className).toContain('min-w-16')
  expect(btn?.className).toContain('min-h-16')
  expect(container.querySelector('svg text')?.getAttribute('stroke-linejoin')).toBe('round')
  expect(container.querySelector('[role="dialog"]')?.getAttribute('aria-label')).toBe('알림')
  act(() => { findButton('확인')?.click() }); expect(onConfirm).toHaveBeenCalledTimes(1)
  act(() => { findButton('취소')?.click() }); expect(onCancel).toHaveBeenCalledTimes(1)
})
