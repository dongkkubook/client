import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import App from '../../app/App'
import { screenData } from '../../app/screenData'
import { createEngine } from '../../app/engine'
import * as gate from './gate/gateRules'
import { ParentGateLoginFlow, type ParentGateLoginFlowProps } from './index'
import type { ParentLoginClient } from './login/loginClient'
import { resolveInitialScreen } from './parentScreen'

vi.mock('../../app/engine')

const LOGIN_LABELS = ['카카오로 로그인', 'Google로 로그인', '네이버로 로그인']
let container: HTMLDivElement
let root: Root

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  container = document.body.appendChild(document.createElement('div'))
  root = createRoot(container)
})
afterEach(() => {
  act(() => root.unmount())
  container.remove()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  vi.useRealTimers()
  gate.writeLockoutUntil(null)
  gate.writeWrongAttempts(0)
})

const screen = () => container.querySelector('[data-screen]')?.getAttribute('data-screen')
const digit = (i: number) => container.querySelector(`[data-testid="gate-digit-${i}"]`)?.textContent
// randomFn이 0이면 문제는 0번(답 84)과 1번이 번갈아 나온다.
const show = (props: ParentGateLoginFlowProps = {}) =>
  act(() => root.render(<ParentGateLoginFlow initialProblemIndex={0} randomFn={() => 0} {...props} />))
const reopen = () => {
  act(() => root.unmount())
  root = createRoot(container)
  show()
}
const click = (label: string) => {
  const buttons = Array.from(container.querySelectorAll('button'))
  const button = buttons.find((b) => b.getAttribute('aria-label') === label || b.textContent?.trim() === label)
  if (!button) throw new Error(`버튼 없음: ${label}`)
  return act(async () => button.click())
}
const answer = async (value: string) => {
  for (const key of value) await click(key)
  await click('확인')
}

function resize(width: number, height: number) {
  vi.stubGlobal('innerWidth', width)
  vi.stubGlobal('innerHeight', height)
  act(() => { window.dispatchEvent(new Event('resize')) })
}

test('회전 안내 중 보호자 확인을 차단하고 가로 복귀 시 입력한 숫자를 유지한다', async () => {
  resize(1194, 834)
  show()
  await click('8')
  const content = container.querySelector('[data-testid="paper-shell-content"]')!
  const firstDigit = container.querySelector('[data-testid="gate-digit-0"]')
  resize(834, 1194)
  expect(container.querySelector('[data-screen="SCR-18A"]')).not.toBeNull()
  expect(content.hasAttribute('inert')).toBe(true)
  expect(content.getAttribute('aria-hidden')).toBe('true')

  resize(1194, 834)
  expect(container.querySelector('[data-screen="SCR-18A"]')).toBeNull()
  expect(content.hasAttribute('inert')).toBe(false)
  expect(container.querySelector('[data-testid="gate-digit-0"]')).toBe(firstDigit)
  expect(digit(0)).toBe('8')
  await answer('4')
  expect(screen()).toBe('W-19')
})

test('로그인 도중 회전해도 인증 요청은 한 번만 유지되고 복귀 후 취소할 수 있다', async () => {
  const startLogin = vi.fn<ParentLoginClient['startLogin']>(() => new Promise(() => {}))
  resize(1194, 834)
  show({ initialScreen: 'W-19', loginClient: { startLogin } })
  await click('네이버로 로그인')
  const signal = startLogin.mock.calls[0][1]
  resize(834, 1194)
  expect(container.querySelector('[data-screen="SCR-18A"]')).not.toBeNull()
  resize(1194, 834)
  expect(screen()).toBe('W-19B')
  expect(startLogin).toHaveBeenCalledTimes(1)
  expect(signal.aborted).toBe(false)
  await click('로그인 취소')
  expect(signal.aborted).toBe(true)
})

test('키패드로 입력하고 지울 수 있으며, 틀리면 다른 문제를 낸다', async () => {
  show()
  expect(screen()).toBe('W-18')
  for (const key of ['1', '2', '지우기', '3']) await click(key)
  expect([digit(0), digit(1)]).toEqual(['1', '3'])

  await click('확인')
  expect(screen()).toBe('W-18B')
  expect(container.textContent).toContain(gate.GATE_PROBLEMS[1].prompt)
  expect(digit(0)).toBe('')
})

const lockAcrossReopen = async () => {
  vi.useFakeTimers()
  show()
  await answer('11')
  await answer('11')
  expect(screen()).toBe('W-18B')
  reopen()
  expect(screen()).toBe('W-18')
  await answer('11')
  expect(screen()).toBe('W-18C')
  expect(container.querySelector('[role="progressbar"]')).not.toBeNull()

  act(() => vi.advanceTimersByTime(10_000))
  reopen()
  expect(screen()).toBe('W-18C')
  act(() => vi.advanceTimersByTime(19_000))
  expect(screen()).toBe('W-18C')
  act(() => vi.advanceTimersByTime(1_250))
  expect(screen()).toBe('W-18')
  await answer('11')
  expect(screen()).toBe('W-18B')
  expect(gate.readWrongAttempts()).toBe(1)
}
test('화면을 나갔다 와도 3번째 오답에서 잠기고, 30초 뒤 풀리면 처음부터 센다', lockAcrossReopen)
test('sessionStorage가 막혀도 똑같이 잠긴다', async () => {
  vi.spyOn(window, 'sessionStorage', 'get').mockImplementation(() => {
    throw new DOMException('blocked', 'SecurityError')
  })
  await lockAcrossReopen()
})

test('같은 화면에서 두 번째로 잠겨도 30초 동안 잠겨 있다', async () => {
  vi.useFakeTimers()
  show()
  for (let i = 0; i < 3; i++) await answer('11')
  expect(screen()).toBe('W-18C')
  act(() => vi.advanceTimersByTime(30_250))
  expect(screen()).toBe('W-18')
  for (let i = 0; i < 3; i++) await answer('11')
  expect(screen()).toBe('W-18C')
  act(() => vi.advanceTimersByTime(29_750))
  expect(screen()).toBe('W-18C')
  act(() => vi.advanceTimersByTime(250))
  expect(screen()).toBe('W-18')
})

test('오답 횟수와 잠금은 새로고침 뒤에도 남도록 sessionStorage에 저장한다', () => {
  gate.writeWrongAttempts(2)
  gate.writeLockoutUntil(123)
  expect(window.sessionStorage.getItem(gate.GATE_ATTEMPTS_KEY)).toBe('2')
  expect(window.sessionStorage.getItem(gate.GATE_LOCKOUT_KEY)).toBe('123')
})

test('새로고침 뒤에도 sessionStorage에 남은 잠금과 오답 횟수를 읽는다', async () => {
  gate.writeLockoutUntil(Date.now() + 30_000)
  gate.writeWrongAttempts(2)
  vi.resetModules()
  try {
    const reloaded = await import('./gate/gateRules')
    expect(reloaded.readLockoutUntil()).not.toBeNull()
    expect(reloaded.readWrongAttempts()).toBe(2)
  } finally {
    vi.resetModules()
  }
})

test('망가진 저장값과 지난 잠금은 무시한다', () => {
  for (const bad of ['abc', '-1', '99', '1.5', '', '0', '3']) {
    window.sessionStorage.setItem(gate.GATE_ATTEMPTS_KEY, bad)
    expect(gate.readWrongAttempts()).toBe(0)
  }
  for (const bad of ['not-a-number', String(Date.now() - 1)]) {
    window.sessionStorage.setItem(gate.GATE_LOCKOUT_KEY, bad)
    expect(gate.readLockoutUntil()).toBeNull()
  }
})

test('맞히면 오답 횟수를 지우고 로그인 3종을 보이며, 돌아가면 다시 확인한다', async () => {
  show()
  await answer('11')
  await answer('11')
  await answer('84')
  expect(screen()).toBe('W-19')
  expect(gate.readWrongAttempts()).toBe(0)
  for (const label of LOGIN_LABELS) expect(container.textContent).toContain(label)
  expect(container.textContent).not.toContain('이메일')
  for (const img of container.querySelectorAll('img')) expect(img.getAttribute('src')).toMatch(/^\/assets\/parent\//)

  await click('‹   돌아가기')
  expect(screen()).toBe('W-18')
})

test('로그인을 취소하면 다시 고를 수 있고, 실패하면 같은 방법으로 다시 시도한다', async () => {
  const startLogin = vi.fn<ParentLoginClient['startLogin']>().mockRejectedValue(new Error('fail'))
  startLogin.mockImplementationOnce(() => new Promise(() => {}))
  show({ initialScreen: 'W-19', loginClient: { startLogin } })
  await click('네이버로 로그인')
  expect(screen()).toBe('W-19B')
  await click('로그인 취소')
  expect(screen()).toBe('W-19D')
  expect(startLogin.mock.calls[0][1].aborted).toBe(true)
  for (const label of LOGIN_LABELS) expect(container.textContent).toContain(label)

  await click('Google로 로그인')
  expect(screen()).toBe('W-19C')
  await click('다시 시도')
  expect(startLogin.mock.calls.map(([provider]) => provider)).toEqual(['naver', 'google', 'google'])
  await click('다른 방법으로 로그인')
  expect(screen()).toBe('W-19')
})

test('취소한 로그인이 늦게 끝나도 화면을 바꾸지 않는다', async () => {
  let fail = () => {}
  const startLogin = () => new Promise<never>((_, reject) => (fail = () => reject(new Error('late'))))
  const onLoginSuccess = vi.fn()
  show({ initialScreen: 'W-19', loginClient: { startLogin }, onLoginSuccess })
  await click('카카오로 로그인')
  await click('로그인 취소')
  await act(async () => fail())
  expect(screen()).toBe('W-19D')
  expect(onLoginSuccess).not.toHaveBeenCalled()
})

test('로그인이 연결되기 전에는 기다리지 않고 실패를 알린다', async () => {
  show({ initialScreen: 'W-19' })
  await click('카카오로 로그인')
  // 로그인 주소를 만드는 암호 계산은 컴퓨터가 바쁘면 늦게 끝난다
  await vi.waitFor(async () => {
    await act(async () => {})
    expect(screen()).toBe('W-19C')
  })
})

test('배포판은 주소의 state를 무시하고, 첫 문제는 무작위이며 같은 문제가 이어지지 않는다', () => {
  expect(resolveInitialScreen('?state=W-19', false)).toBe('W-18')
  expect(resolveInitialScreen('?state=W-19', true)).toBe('W-19')
  show({ initialProblemIndex: undefined, randomFn: () => 0.5 })
  expect(container.textContent).toContain(gate.GATE_PROBLEMS[3].prompt)
  for (const r of [0, 0.5, 0.999]) expect(gate.pickRandomProblemIndex(3, () => r)).not.toBe(3)
})

test('없는 주소는 아이 화면을 연다', () => {
  const open = vi.fn()
  vi.mocked(createEngine).mockReturnValue({ open, hold: vi.fn(), goHome: vi.fn(), telling: vi.fn(), type: vi.fn(), setBooks: vi.fn(), dispose: vi.fn() })
  resize(1194, 834)
  act(() =>
    root.render(
      <MemoryRouter initialEntries={['/does-not-exist']}>
        <App />
      </MemoryRouter>,
    ),
  )
  expect(container.querySelector('[data-testid="kid-stage"]')).not.toBeNull()
  expect(container.querySelector('[data-screen="W-18"]')).toBeNull()
  expect(open).toHaveBeenCalledExactlyOnceWith(screenData.flow.start)
  expect(container.textContent).toContain('조금만 기다려요!')
})
