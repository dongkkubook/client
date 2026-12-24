import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import App from '../../App'
import { buildAuthHeaders, GATE_LOCKOUT_KEY, GATE_PROBLEMS, getApiBaseUrl, ParentGateLoginFlow, pickRandomProblemIndex, readLockoutUntil, resolveInitialScreen, type LoginProvider, type ParentLoginClient } from './index'

const actEnv = globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean }
const prevActEnv = actEnv.IS_REACT_ACT_ENVIRONMENT
let container: HTMLDivElement, root: Root
beforeEach(() => { window.sessionStorage.clear(); actEnv.IS_REACT_ACT_ENVIRONMENT = true; container = document.createElement('div'); document.body.append(container); root = createRoot(container) })
afterEach(() => { act(() => { root.unmount() }); container.remove(); window.sessionStorage.clear(); vi.restoreAllMocks(); vi.useRealTimers(); if (prevActEnv === undefined) delete actEnv.IS_REACT_ACT_ENVIRONMENT; else actEnv.IS_REACT_ACT_ENVIRONMENT = prevActEnv })
const stage = () => container.querySelector('[data-testid="parent-stage"]')
const scr = () => stage()?.getAttribute('data-screen'), txt = () => stage()?.textContent ?? ''
const click = (label: string) => { const t = Array.from(container.querySelectorAll('button')).find((b) => b.getAttribute('aria-label') === label || b.textContent?.trim() === label); if (!t) throw new Error(`버튼 없음: ${label}`); act(() => { t.click() }) }
const enter = (d1: string, d2: string) => { click(d1); click(d2); click('확인') }

test('W-18 키패드 입력·백스페이스와 오답 시 W-18B 전환 및 직전 문제 제외 교체를 검증한다', () => {
  act(() => { root.render(<ParentGateLoginFlow initialScreen="W-18" initialProblemIndex={0} randomFn={() => 0} />) })
  expect(scr()).toBe('W-18'); expect(txt()).toContain(GATE_PROBLEMS[0].prompt)
  click('1'); click('2'); click('지우기'); click('3')
  expect(container.querySelector('[data-testid="gate-digit-0"]')?.textContent).toBe('1')
  expect(container.querySelector('[data-testid="gate-digit-1"]')?.textContent).toBe('3')
  click('확인'); expect(scr()).toBe('W-18B'); expect(txt()).toContain('답이 조금 달라요'); expect(txt()).toContain(GATE_PROBLEMS[1].prompt)
  expect(container.querySelector('[data-testid="gate-digit-0"]')?.textContent).toBe('')
})
test('3회 오답 시 W-18C 잠금이 언마운트·재마운트 후에도 유지되고 30초 경과 후 해제된다', () => {
  vi.useFakeTimers()
  act(() => { root.render(<ParentGateLoginFlow initialProblemIndex={0} randomFn={() => 0} />) })
  enter('1', '1'); enter('2', '2'); enter('3', '3')
  expect(scr()).toBe('W-18C'); expect(txt()).toContain('잠시 뒤에 다시 열려요'); expect(window.sessionStorage.getItem(GATE_LOCKOUT_KEY)).not.toBeNull(); expect(stage()?.querySelector('[role="progressbar"]')).not.toBeNull()
  act(() => { vi.advanceTimersByTime(10_000); root.unmount(); root = createRoot(container); root.render(<ParentGateLoginFlow randomFn={() => 0} />) })
  expect(scr()).toBe('W-18C'); act(() => { vi.advanceTimersByTime(20_000) })
  expect(scr()).toBe('W-18'); expect(window.sessionStorage.getItem(GATE_LOCKOUT_KEY)).toBeNull()
})
test('정답 입력 시 W-19로 전환되고 이메일 없이 3종 소셜 버튼과 로컬 에셋만 렌더링한다', () => {
  act(() => { root.render(<ParentGateLoginFlow initialScreen="W-18" initialProblemIndex={0} />) })
  enter('8', '4'); expect(scr()).toBe('W-19')
  for (const label of ['카카오로 로그인', 'Google로 로그인', '네이버로 로그인']) expect(txt()).toContain(label)
  expect(txt()).not.toContain('이메일'); expect(container.querySelectorAll('input[type="email"]')).toHaveLength(0)
  for (const img of Array.from(container.querySelectorAll('img'))) expect(img.getAttribute('src')).toMatch(/^\/assets\/parent\//)
})
test('W-19B 취소 시 W-19D에서 네이버 포함 3종 재선택과 실패 시 W-19C 재시도가 동작한다', async () => {
  const startLogin = vi.fn<(provider: LoginProvider, signal: AbortSignal) => Promise<{ provider: LoginProvider; accessToken: string }>>()
    .mockImplementationOnce(() => new Promise(() => {})).mockImplementationOnce(() => new Promise(() => {}))
    .mockRejectedValueOnce(new Error('fail')).mockRejectedValueOnce(new Error('fail'))
  const loginClient: ParentLoginClient = { startLogin }
  act(() => { root.render(<ParentGateLoginFlow initialScreen="W-19" loginClient={loginClient} />) })
  click('카카오로 로그인'); expect(scr()).toBe('W-19B'); click('로그인 취소'); expect(scr()).toBe('W-19D')
  expect(txt()).toContain('로그인을 취소했어요. 다시 선택해 주세요.')
  for (const label of ['카카오로 로그인', 'Google로 로그인', '네이버로 로그인']) expect(txt()).toContain(label)
  click('네이버로 로그인'); expect(scr()).toBe('W-19B'); expect(startLogin).toHaveBeenLastCalledWith('naver', expect.any(AbortSignal))
  click('로그인 취소'); expect(scr()).toBe('W-19D')
  await act(async () => { click('Google로 로그인'); await Promise.resolve() })
  expect(scr()).toBe('W-19C'); expect(txt()).toContain('로그인에 실패했어요')
  await act(async () => { click('다시 시도'); await Promise.resolve() })
  expect(startLogin).toHaveBeenCalledTimes(4); expect(startLogin.mock.calls[3][0]).toBe('google')
  click('다른 방법으로 로그인'); expect(scr()).toBe('W-19')
})
test('resolveInitialScreen·무작위 문제·손상 잠금 정리·알 수 없는 경로 리다이렉트·API 유틸을 검증한다', () => {
  expect(resolveInitialScreen('?state=W-19', false)).toBe('W-18'); expect(resolveInitialScreen('?state=W-19', true)).toBe('W-19'); expect(resolveInitialScreen('?state=W-18', false, 'W-19')).toBe('W-19')
  window.sessionStorage.setItem(GATE_LOCKOUT_KEY, 'not-a-number'); expect(readLockoutUntil()).toBeNull(); expect(window.sessionStorage.getItem(GATE_LOCKOUT_KEY)).toBeNull()
  act(() => { root.render(<ParentGateLoginFlow randomFn={() => 0.5} />) })
  expect(txt()).toContain(GATE_PROBLEMS[3].prompt); enter('1', '1'); expect(txt()).not.toContain(GATE_PROBLEMS[3].prompt); expect(pickRandomProblemIndex(3, () => 0.5)).not.toBe(3)
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)
  act(() => { root.render(<MemoryRouter initialEntries={['/does-not-exist']}><App /></MemoryRouter>) })
  expect(container.querySelector('a[href="/parent"]')?.textContent).toBe('보호자 확인'); expect(container.querySelector('canvas')).not.toBeNull()
  expect(buildAuthHeaders('token-123')).toEqual({ Authorization: 'Bearer token-123' }); expect(buildAuthHeaders('   ')).toEqual({}); expect(buildAuthHeaders(undefined)).toEqual({})
  expect(getApiBaseUrl({ VITE_API_BASE_URL: 'https://api.example.com///' })).toBe('https://api.example.com')
})
