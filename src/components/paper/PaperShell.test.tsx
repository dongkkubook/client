import { act, useEffect, useState } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { OutlinedText, PaperButton, PaperModal, PaperPanel, PaperShell, useIsPortrait } from './index'
import { PaperModal as DirectPaperModal, type PaperModalProps } from './PaperModal'

const actEnv = globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean }, prevActEnv = actEnv.IS_REACT_ACT_ENVIRONMENT
const origMM = window.matchMedia, origW = Object.getOwnPropertyDescriptor(window, 'innerWidth'), origH = Object.getOwnPropertyDescriptor(window, 'innerHeight')
let container: HTMLDivElement, root: Root
beforeEach(() => { actEnv.IS_REACT_ACT_ENVIRONMENT = true; container = document.createElement('div'); document.body.append(container); root = createRoot(container) })
afterEach(() => {
  act(() => { root.unmount() }); container.remove(); window.matchMedia = origMM
  if (origW) Object.defineProperty(window, 'innerWidth', origW); if (origH) Object.defineProperty(window, 'innerHeight', origH)
  if (prevActEnv === undefined) delete actEnv.IS_REACT_ACT_ENVIRONMENT; else actEnv.IS_REACT_ACT_ENVIRONMENT = prevActEnv
})
const findBtn = (label: string) => Array.from(container.querySelectorAll('button')).find((b) => b.getAttribute('aria-label') === label || b.textContent?.trim() === label)
const setVal = (el: HTMLInputElement, value: string) => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set?.call(el, value); el.dispatchEvent(new Event('input', { bubbles: true })) }
const setVP = (w: number, h: number) => { Object.defineProperty(window, 'innerWidth', { value: w, configurable: true }); Object.defineProperty(window, 'innerHeight', { value: h, configurable: true }) }
const key = (k: string, shiftKey = false) => act(() => { window.dispatchEvent(new KeyboardEvent('keydown', { key: k, shiftKey, cancelable: true, bubbles: true })) })
const expectBlocked = (blocked: boolean) => {
  const c = container.querySelector('[data-testid="paper-shell-content"]')!
  expect(c.hasAttribute('hidden')).toBe(false); expect(c.getAttribute('aria-hidden')).toBe(String(blocked)); expect(c.hasAttribute('inert')).toBe(blocked)
  expect(c.className).toContain('w-[1194px]'); expect(c.className).toContain('h-[834px]'); expect(c.className.includes('invisible')).toBe(blocked); expect(c.className.includes('pointer-events-none')).toBe(blocked)
  expect(container.querySelector('[data-testid="paper-shell-overlay"]') !== null).toBe(blocked)
}
function StatefulChild({ onMount, onUnmount }: { onMount: () => void; onUnmount: () => void }) {
  const [text, setText] = useState(''), [count, setCount] = useState(0)
  useEffect(() => { onMount(); return onUnmount }, [onMount, onUnmount])
  return <div><input aria-label="이름" value={text} onChange={(e) => setText(e.target.value)} /><button type="button" onClick={() => setCount((c) => c + 1)}>카운트 {count}</button></div>
}
test('세로 강제 모드에서 SCR-18A 오버레이를 띄우고 본문은 마운트·크기 유지 상태로 차단한다', () => {
  act(() => { root.render(<PaperShell forceOrientation="portrait"><p>본문</p></PaperShell>) })
  const ov = container.querySelector('[data-testid="paper-shell-overlay"]')!
  expect(container.querySelector('[data-screen="SCR-18A"]')).not.toBeNull(); expect(ov.className).toContain('absolute'); expect(ov.className).toContain('inset-0')
  expect(container.textContent).toContain('태블릿을 옆으로'); expect(container.textContent).toContain('돌려 봐요!'); expect(container.textContent).toContain('본문'); expectBlocked(true)
  for (const img of Array.from(container.querySelectorAll('img'))) expect(img.getAttribute('src')).toMatch(/^\/assets\/paper\//)
})
test('친구를 넘기면 회전 안내에서 그 친구가 말하고, 없으면 토끼 친구가 말한다. 소리 안내는 늘 토끼 친구다', () => {
  const friend = { name: '콩이', image: '/assets/kid/home/friend.webp' }
  const show = (o: 'landscape' | 'portrait', f?: typeof friend) => act(() => { root.render(<PaperShell forceOrientation={o} showSoundGuide friend={f}><p>본문</p></PaperShell>) })
  const stands = () => container.querySelector(`img[src="${friend.image}"]`) !== null
  show('portrait', friend); expect(container.textContent).toContain('콩이'); expect(container.textContent).not.toContain('토끼 친구'); expect(stands()).toBe(true)
  show('portrait'); expect(container.textContent).toContain('토끼 친구'); expect(stands()).toBe(false)
  show('landscape', friend); expect(container.textContent).toContain('토끼 친구'); expect(stands()).toBe(false)
})
test('회전 안내의 그림은 마지막 한 장까지 온 뒤에 함께 보인다', () => {
  act(() => { root.render(<PaperShell forceOrientation="portrait"><p>본문</p></PaperShell>) })
  const guide = container.querySelector('.rotate-guide')!, pictures = Array.from(guide.querySelectorAll('img, image'))
  const load = (list: Element[]) => act(() => { for (const p of list) p.dispatchEvent(new Event('load')) })
  load(pictures.slice(1)); expect(guide.classList.contains('is-ready')).toBe(false)
  load(pictures.slice(0, 1)); expect(guide.classList.contains('is-ready')).toBe(true)
})
test('회전 안내의 그림 한 장을 불러오지 못하면 그 그림만 숨기고 나머지는 보인다', () => {
  for (const failed of [0, 1]) {
    act(() => { root.render(<PaperShell key={failed} forceOrientation="portrait"><p>본문</p></PaperShell>) })
    const guide = container.querySelector('.rotate-guide')!, pictures = Array.from(guide.querySelectorAll<HTMLElement | SVGElement>('img, image'))
    act(() => { pictures.forEach((p, i) => p.dispatchEvent(new Event(i === failed ? 'error' : 'load'))) })
    expect(guide.classList.contains('is-ready')).toBe(true)
    expect(pictures.map((p) => p.style.visibility === 'hidden')).toEqual(pictures.map((_, i) => i === failed))
  }
})
test('소리 안내 모드에서 SCR-18B를 표시하고 소리 켜기 클릭 시 콜백을 1회 호출한다', () => {
  const onEnableSound = vi.fn()
  act(() => { root.render(<PaperShell forceOrientation="landscape" showSoundGuide onEnableSound={onEnableSound}><p>본문</p></PaperShell>) })
  expect(container.querySelector('[data-screen="SCR-18B"]')).not.toBeNull(); expect(container.textContent).toContain('콕 누르면'); expect(container.textContent).toContain('소리가 나와요!'); expectBlocked(true)
  const btn = findBtn('소리 켜기'); expect(btn?.getAttribute('type')).toBe('button'); expect(btn?.className).toContain('min-w-16'); expect(btn?.className).toContain('min-h-16')
  act(() => { btn?.click() }); expect(onEnableSound).toHaveBeenCalledTimes(1)
})
test('정상 가로 상태에서 오버레이 없이 본문을 렌더링한다', () => {
  act(() => { root.render(<PaperShell forceOrientation="landscape"><p>동화 본문</p></PaperShell>) })
  expect(container.querySelector('[data-screen="SCR-18A"]')).toBeNull(); expect(container.querySelector('[data-screen="SCR-18B"]')).toBeNull(); expect(container.textContent).toContain('동화 본문'); expectBlocked(false)
})
test('가로→세로→가로 왕복과 소리 안내 조합에서도 자식 상태·마운트·포커스 차단을 유지한다', () => {
  const onMount = vi.fn(), onUnmount = vi.fn(), child = <StatefulChild onMount={onMount} onUnmount={onUnmount} />
  act(() => { root.render(<PaperShell forceOrientation="landscape">{child}</PaperShell>) }); const input = container.querySelector('input')!
  act(() => { input.focus(); setVal(input, '동꾸북'); findBtn('카운트 0')?.click() }); expect(document.activeElement).toBe(input)
  act(() => { root.render(<PaperShell forceOrientation="portrait">{child}</PaperShell>) })
  expect(container.querySelector('[data-screen="SCR-18A"]')).not.toBeNull(); expect(onMount).toHaveBeenCalledTimes(1); expect(onUnmount).toHaveBeenCalledTimes(0); expect(document.activeElement).not.toBe(input); expectBlocked(true)
  act(() => { root.render(<PaperShell forceOrientation="landscape" showSoundGuide>{child}</PaperShell>) })
  expect(container.querySelector('[data-screen="SCR-18B"]')).not.toBeNull(); expect(onMount).toHaveBeenCalledTimes(1); expectBlocked(true)
  act(() => { root.render(<PaperShell forceOrientation="portrait" showSoundGuide>{child}</PaperShell>) })
  expect(container.querySelector('[data-screen="SCR-18A"]')).not.toBeNull(); expect(container.querySelector('[data-screen="SCR-18B"]')).toBeNull(); expect(onMount).toHaveBeenCalledTimes(1)
  act(() => { root.render(<PaperShell forceOrientation="landscape" showSoundGuide={false}>{child}</PaperShell>) })
  expect(onMount).toHaveBeenCalledTimes(1); expect(onUnmount).toHaveBeenCalledTimes(0); expectBlocked(false); expect(input.value).toBe('동꾸북'); expect(findBtn('카운트 1')).toBeDefined()
})
test('useIsPortrait는 방향 판별·정사각형(834×834)·이벤트·정리를 일관되게 처리한다', () => {
  let matches = false; const listeners = new Set<() => void>()
  const media = { get matches() { return matches }, media: '(orientation: portrait)', onchange: null, addEventListener: vi.fn((_: string, cb: () => void) => listeners.add(cb)), removeEventListener: vi.fn((_: string, cb: () => void) => listeners.delete(cb)), addListener: vi.fn(), removeListener: vi.fn(), dispatchEvent: vi.fn() }
  const remWin = vi.spyOn(window, 'removeEventListener'); window.matchMedia = vi.fn(() => media as unknown as MediaQueryList); setVP(1194, 834)
  const Probe = () => <span data-testid="dir">{String(useIsPortrait())}</span>
  act(() => { root.render(<Probe />) }); expect(container.textContent).toBe('false')
  act(() => { setVP(834, 1194); window.dispatchEvent(new Event('resize')) }); expect(container.textContent).toBe('true')
  act(() => { setVP(1194, 834); window.dispatchEvent(new Event('orientationchange')) }); expect(container.textContent).toBe('false')
  act(() => { matches = true; listeners.forEach((cb) => cb()) }); expect(container.textContent).toBe('true')
  act(() => { root.unmount(); root = createRoot(container) })
  expect(media.removeEventListener).toHaveBeenCalledWith('change', expect.any(Function)); expect(remWin).toHaveBeenCalledWith('resize', expect.any(Function)); expect(remWin).toHaveBeenCalledWith('orientationchange', expect.any(Function)); remWin.mockRestore()
  setVP(834, 834); matches = true; act(() => { root.render(<Probe />) }); expect(container.textContent).toBe('true')
  act(() => { root.unmount(); root = createRoot(container) }); window.matchMedia = undefined as unknown as typeof window.matchMedia
  act(() => { root.render(<Probe />) }); expect(container.textContent).toBe('true')
})
test('PaperPanel·PaperButton·OutlinedText·PaperModal의 직접 import·포커스 트랩·Esc·가림 차단이 동작한다', () => {
  expect(DirectPaperModal).toBe(PaperModal)
  const onConfirm = vi.fn(), onCancel = vi.fn(), onClose = vi.fn()
  const baseProps: PaperModalProps = { open: false, title: '알림', description: '계속할까요?', onConfirm, onCancel, onClose }
  const renderAll = (open: boolean, extra?: Partial<PaperModalProps>) => act(() => { root.render(<PaperPanel data-testid="panel"><PaperButton variant="accent">시작</PaperButton><OutlinedText text="안녕" /><DirectPaperModal {...baseProps} {...extra} open={open} /></PaperPanel>) })
  renderAll(false); const trigger = findBtn('시작')!; trigger.focus(); expect(document.activeElement).toBe(trigger); key('Escape'); expect(onClose).not.toHaveBeenCalled()
  renderAll(true, { children: <><button type="button" tabIndex={-1}>비탭</button><input type="hidden" value="x" /><div style={{ display: 'none' }}><button type="button">숨김</button></div></> })
  expect(container.querySelector('[data-testid="panel"]')?.className).toContain('border-dashed'); expect(container.querySelector('.paper-grain')).not.toBeNull()
  expect(trigger.getAttribute('type')).toBe('button'); expect(trigger.getAttribute('data-variant')).toBe('accent'); expect(trigger.className).toContain('min-w-16'); expect(trigger.className).toContain('min-h-16')
  expect(container.querySelector('svg text')?.getAttribute('stroke-linejoin')).toBe('round')
  const d = container.querySelector('[role="dialog"]')!, cancelBtn = findBtn('취소')!, okBtn = findBtn('확인')!
  expect(d.getAttribute('aria-label')).toBe('알림'); expect(d.getAttribute('aria-modal')).toBe('true'); expect(document.activeElement).toBe(cancelBtn)
  key('Tab', true); expect(document.activeElement).toBe(okBtn); key('Tab'); expect(document.activeElement).toBe(cancelBtn); key('Enter'); expect(onClose).not.toHaveBeenCalled()
  findBtn('비탭')!.focus(); key('Tab', true); expect(document.activeElement).toBe(okBtn); findBtn('비탭')!.focus(); key('Tab'); expect(document.activeElement).toBe(cancelBtn)
  okBtn.focus()
  renderAll(true, { pending: true })
  expect(document.activeElement).toBe(d)
  key('Escape')
  expect(onClose).not.toHaveBeenCalled()
  renderAll(true, { confirmLabel: '다시 시도' })
  expect(document.activeElement).toBe(d)
  key('Tab')
  expect(document.activeElement).toBe(cancelBtn)
  const prevented = new KeyboardEvent('keydown', { key: 'Escape', cancelable: true }); prevented.preventDefault(); act(() => { window.dispatchEvent(prevented) }); expect(onClose).not.toHaveBeenCalled()
  key('Escape'); expect(onClose).toHaveBeenCalledTimes(1); act(() => { okBtn.click() }); expect(onConfirm).toHaveBeenCalledTimes(1); act(() => { cancelBtn.click() }); expect(onCancel).toHaveBeenCalledTimes(1)
  renderAll(false); expect(document.activeElement).toBe(trigger); key('Escape'); expect(onClose).toHaveBeenCalledTimes(1)
  renderAll(true, { onClose: undefined }); key('Escape'); expect(onCancel).toHaveBeenCalledTimes(2)
  renderAll(false); act(() => { root.render(<><style>{'[data-no-focus] button{display:none}'}</style><div data-no-focus=""><DirectPaperModal {...baseProps} open /></div></>) })
  const dEmpty = container.querySelector('[role="dialog"]')!; expect(document.activeElement).toBe(dEmpty); key('Tab'); expect(document.activeElement).toBe(dEmpty); key('Tab', true); expect(document.activeElement).toBe(dEmpty)
  const renderShellModal = (o: 'landscape' | 'portrait', snd = false) => act(() => { root.render(<PaperShell forceOrientation={o} showSoundGuide={snd}><DirectPaperModal {...baseProps} open /></PaperShell>) })
  onClose.mockClear(); onCancel.mockClear(); renderShellModal('portrait'); key('Escape'); key('Tab'); expect(onClose).not.toHaveBeenCalled(); expect(onCancel).not.toHaveBeenCalled()
  renderShellModal('landscape', true); key('Escape'); expect(onClose).not.toHaveBeenCalled(); renderShellModal('landscape'); key('Escape'); expect(onClose).toHaveBeenCalledTimes(1)
  trigger.remove(); act(() => { root.unmount(); root = createRoot(container) }); key('Escape'); expect(onClose).toHaveBeenCalledTimes(1)
})
