import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { buildAuthHeaders, getApiBaseUrl, ParentGateLoginFlow, type LoginProvider, type ParentLoginClient } from './index'

const actEnv = globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean }
const prevActEnv = actEnv.IS_REACT_ACT_ENVIRONMENT
let container: HTMLDivElement, root: Root
beforeEach(() => { actEnv.IS_REACT_ACT_ENVIRONMENT = true; container = document.createElement('div'); document.body.append(container); root = createRoot(container) })
afterEach(() => { act(() => { root.unmount() }); container.remove(); vi.useRealTimers(); if (prevActEnv === undefined) delete actEnv.IS_REACT_ACT_ENVIRONMENT; else actEnv.IS_REACT_ACT_ENVIRONMENT = prevActEnv })

const stage = () => container.querySelector('[data-testid="parent-stage"]')
const scr = () => stage()?.getAttribute('data-screen')
const txt = () => stage()?.textContent ?? ''
const click = (label: string) => {
  const t = Array.from(container.querySelectorAll('button')).find((b) => b.getAttribute('aria-label') === label || b.textContent?.trim() === label)
  if (!t) throw new Error(`버튼 없음: ${label}`); act(() => { t.click() })
}
const enter = (d1: string, d2: string) => { click(d1); click(d2); click('확인') }

test('W-18 키패드 입력·백스페이스와 오답 시 W-18B 전환 및 새 문제 교체를 검증한다', () => {
  act(() => { root.render(<ParentGateLoginFlow initialScreen="W-18" />) })
  expect(scr()).toBe('W-18'); expect(txt()).toContain('열넷 × 여섯 = ?')
  click('1'); click('2'); click('지우기'); click('3')
  expect(container.querySelector('[data-testid="gate-digit-0"]')?.textContent).toBe('1')
  expect(container.querySelector('[data-testid="gate-digit-1"]')?.textContent).toBe('3')
  click('확인')
  expect(scr()).toBe('W-18B'); expect(txt()).toContain('답이 조금 달라요'); expect(txt()).toContain('열셋 × 일곱 = ?')
  expect(container.querySelector('[data-testid="gate-digit-0"]')?.textContent).toBe('')
})

test('3회 오답 시 W-18C 30초 잠금 후 자동으로 새 문제로 해제된다', () => {
  vi.useFakeTimers()
  act(() => { root.render(<ParentGateLoginFlow initialScreen="W-18" />) })
  enter('1', '1'); enter('2', '2'); enter('3', '3')
  expect(scr()).toBe('W-18C'); expect(txt()).toContain('잠시 뒤에 다시 열려요')
  expect(stage()?.querySelector('[role="progressbar"]')).not.toBeNull()
  act(() => { vi.advanceTimersByTime(30_000) })
  expect(scr()).toBe('W-18'); expect(txt()).toContain('열여섯 × 다섯 = ?')
})

test('정답 입력 시 W-19로 전환되고 이메일 없이 3종 소셜 버튼과 로컬 에셋만 렌더링한다', () => {
  act(() => { root.render(<ParentGateLoginFlow initialScreen="W-18" />) })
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
  click('카카오로 로그인'); expect(scr()).toBe('W-19B')
  click('로그인 취소'); expect(scr()).toBe('W-19D')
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

test('buildAuthHeaders와 getApiBaseUrl이 올바른 값을 반환한다', () => {
  expect(buildAuthHeaders('token-123')).toEqual({ Authorization: 'Bearer token-123' })
  expect(buildAuthHeaders('   ')).toEqual({}); expect(buildAuthHeaders(undefined)).toEqual({})
  expect(getApiBaseUrl({ VITE_API_BASE_URL: 'https://api.example.com///' })).toBe('https://api.example.com')
})
