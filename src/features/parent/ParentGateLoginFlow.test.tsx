import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import App from '../../App'
import { buildAuthHeaders, GATE_ATTEMPTS_KEY, GATE_LOCKOUT_KEY, GATE_PROBLEMS, getApiBaseUrl, ParentGateLoginFlow, pickRandomProblemIndex, readLockoutUntil, readWrongAttempts, resetParentGateMemory, resolveInitialScreen, writeLockoutUntil, writeWrongAttempts, type ParentLoginClient } from './index'

const actEnv = globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean }
const prevActEnv = actEnv.IS_REACT_ACT_ENVIRONMENT
let container: HTMLDivElement, root: Root
beforeEach(() => { resetParentGateMemory(); window.sessionStorage.clear(); actEnv.IS_REACT_ACT_ENVIRONMENT = true; container = document.createElement('div'); document.body.append(container); root = createRoot(container) })
afterEach(() => { act(() => { root.unmount() }); container.remove(); vi.restoreAllMocks(); resetParentGateMemory(); window.sessionStorage.clear(); vi.useRealTimers(); if (prevActEnv === undefined) delete actEnv.IS_REACT_ACT_ENVIRONMENT; else actEnv.IS_REACT_ACT_ENVIRONMENT = prevActEnv })
const stage = () => container.querySelector('[data-testid="parent-stage"]'), scr = () => stage()?.getAttribute('data-screen'), txt = () => stage()?.textContent ?? '', digit = (i: number) => container.querySelector(`[data-testid="gate-digit-${i}"]`)?.textContent
const click = (label: string) => { const t = Array.from(container.querySelectorAll('button')).find((b) => b.getAttribute('aria-label') === label || b.textContent?.trim() === label); if (!t) throw new Error(`버튼 없음: ${label}`); act(() => { t.click() }) }
const enter = (d1: string, d2: string) => { click(d1); click(d2); click('확인') }, remount = (idx?: number) => act(() => { root.unmount(); root = createRoot(container); root.render(<ParentGateLoginFlow initialProblemIndex={idx} randomFn={() => 0} />) })

test('W-18 키패드 입력·백스페이스와 오답 시 W-18B 전환 및 직전 문제 제외 교체를 검증한다', () => {
  act(() => { root.render(<ParentGateLoginFlow initialScreen="W-18" initialProblemIndex={0} randomFn={() => 0} />) })
  expect(scr()).toBe('W-18'); expect(txt()).toContain(GATE_PROBLEMS[0].prompt)
  click('1'); click('2'); click('지우기'); click('3'); expect(digit(0)).toBe('1'); expect(digit(1)).toBe('3')
  click('확인'); expect(scr()).toBe('W-18B'); expect(txt()).toContain('답이 조금 달라요'); expect(txt()).toContain(GATE_PROBLEMS[1].prompt); expect(digit(0)).toBe('')
})
test('3회 오답 시 W-18C 잠금이 언마운트·재마운트 후에도 유지되고 30초 경과 후 해제된다', () => {
  vi.useFakeTimers()
  act(() => { root.render(<ParentGateLoginFlow initialProblemIndex={0} randomFn={() => 0} />) })
  enter('1', '1'); enter('2', '2'); enter('3', '3')
  expect(scr()).toBe('W-18C'); expect(txt()).toContain('잠시 뒤에 다시 열려요'); expect(window.sessionStorage.getItem(GATE_LOCKOUT_KEY)).not.toBeNull(); expect(stage()?.querySelector('[role="progressbar"]')).not.toBeNull()
  act(() => { vi.advanceTimersByTime(10_000) }); remount()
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
  const startLogin = vi.fn<ParentLoginClient['startLogin']>().mockImplementationOnce(() => new Promise(() => {})).mockImplementationOnce(() => new Promise(() => {})).mockRejectedValueOnce(new Error('fail')).mockRejectedValueOnce(new Error('fail'))
  act(() => { root.render(<ParentGateLoginFlow initialScreen="W-19" loginClient={{ startLogin }} />) })
  click('카카오로 로그인'); expect(scr()).toBe('W-19B'); click('로그인 취소'); expect(scr()).toBe('W-19D')
  expect(txt()).toContain('로그인을 취소했어요. 다시 선택해 주세요.')
  for (const label of ['카카오로 로그인', 'Google로 로그인', '네이버로 로그인']) expect(txt()).toContain(label)
  click('네이버로 로그인'); expect(scr()).toBe('W-19B'); expect(startLogin.mock.calls.at(-1)?.[0]).toBe('naver'); expect(startLogin.mock.calls.at(-1)?.[1]).toBeInstanceOf(AbortSignal)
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
test('2회 오답 후 재마운트·1회 추가 오답 시 즉시 W-18C 잠금에 진입하고 만료 후 0으로 초기화된다', () => {
  vi.useFakeTimers()
  act(() => { root.render(<ParentGateLoginFlow initialProblemIndex={0} randomFn={() => 0} />) })
  enter('1', '1'); expect(scr()).toBe('W-18B'); expect(window.sessionStorage.getItem(GATE_ATTEMPTS_KEY)).toBe('1')
  enter('2', '2'); expect(scr()).toBe('W-18B'); expect(window.sessionStorage.getItem(GATE_ATTEMPTS_KEY)).toBe('2')
  remount(2); expect(scr()).toBe('W-18'); expect(digit(0)).toBe(''); expect(window.sessionStorage.getItem(GATE_ATTEMPTS_KEY)).toBe('2')
  enter('3', '3'); expect(scr()).toBe('W-18C'); expect(window.sessionStorage.getItem(GATE_LOCKOUT_KEY)).not.toBeNull(); expect(window.sessionStorage.getItem(GATE_ATTEMPTS_KEY)).toBeNull()
  act(() => { vi.advanceTimersByTime(30_000) })
  expect(scr()).toBe('W-18'); expect(window.sessionStorage.getItem(GATE_LOCKOUT_KEY)).toBeNull(); expect(window.sessionStorage.getItem(GATE_ATTEMPTS_KEY)).toBeNull()
  enter('1', '1'); expect(scr()).toBe('W-18B'); expect(window.sessionStorage.getItem(GATE_ATTEMPTS_KEY)).toBe('1')
  window.sessionStorage.setItem(GATE_LOCKOUT_KEY, String(Date.now() - 1000)); window.sessionStorage.setItem(GATE_ATTEMPTS_KEY, '2')
  expect(readLockoutUntil()).toBeNull(); expect(window.sessionStorage.getItem(GATE_LOCKOUT_KEY)).toBeNull(); expect(window.sessionStorage.getItem(GATE_ATTEMPTS_KEY)).toBeNull()
})
test('정답 입력 후 오답 횟수가 초기화되고 오염된 저장값과 스토리지 정본 우선 규칙을 검증한다', () => {
  act(() => { root.render(<ParentGateLoginFlow initialProblemIndex={0} randomFn={() => 0} />) })
  enter('1', '1'); enter('2', '2'); expect(window.sessionStorage.getItem(GATE_ATTEMPTS_KEY)).toBe('2')
  enter('8', '4'); expect(scr()).toBe('W-19'); expect(window.sessionStorage.getItem(GATE_ATTEMPTS_KEY)).toBeNull()
  remount(0); enter('1', '1'); expect(scr()).toBe('W-18B'); expect(window.sessionStorage.getItem(GATE_ATTEMPTS_KEY)).toBe('1')
  for (const bad of ['abc', '-1', '99', '1.5', '', '0', '3']) { window.sessionStorage.setItem(GATE_ATTEMPTS_KEY, bad); expect(readWrongAttempts()).toBe(0); expect(window.sessionStorage.getItem(GATE_ATTEMPTS_KEY)).toBeNull() }
  writeWrongAttempts(2); writeLockoutUntil(Date.now() + 10_000); window.sessionStorage.clear(); expect(readWrongAttempts()).toBe(0); expect(readLockoutUntil()).toBeNull()
})
test('sessionStorage가 SecurityError를 던져도 인메모리 폴백으로 오답·잠금이 재마운트 간 유지된다', () => {
  vi.useFakeTimers()
  vi.spyOn(window, 'sessionStorage', 'get').mockImplementation(() => { throw new DOMException('blocked', 'SecurityError') })
  act(() => { root.render(<ParentGateLoginFlow initialProblemIndex={0} randomFn={() => 0} />) })
  enter('1', '1'); expect(scr()).toBe('W-18B'); enter('2', '2'); expect(scr()).toBe('W-18B'); expect(readWrongAttempts()).toBe(2)
  remount(2); expect(scr()).toBe('W-18'); enter('3', '3'); expect(scr()).toBe('W-18C'); expect(readLockoutUntil()).not.toBeNull(); expect(readWrongAttempts()).toBe(0)
  act(() => { vi.advanceTimersByTime(10_000) }); remount(0); expect(scr()).toBe('W-18C')
  act(() => { vi.advanceTimersByTime(20_000) }); expect(scr()).toBe('W-18'); expect(readLockoutUntil()).toBeNull(); expect(readWrongAttempts()).toBe(0)
  enter('1', '1'); expect(scr()).toBe('W-18B'); expect(readWrongAttempts()).toBe(1)
  writeWrongAttempts(2); writeLockoutUntil(Date.now() - 1000); expect(readLockoutUntil()).toBeNull(); expect(readWrongAttempts()).toBe(0)
})
