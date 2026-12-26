import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { currentProvider, endSession, sessionRevision, startSession } from '../../api/access'
import { useSession } from '../../stores/session'
import { GATE_PROBLEMS } from './gate/gateRules'
import { ParentMode } from './ParentMode'

const child = { id: '00000000-0000-4000-8000-000000000001', nickname: '별', age: 5, filter_level: 'active_protection' }
const answer = { agreed: true, latest_version: '2026-12', version: '2026-12' }
const summary = { softened: 0, blocked: 0 }
const story = {
  id: '00000000-0000-4000-8000-000000000002', status: 'completed', title: '파란 고래',
  completed_at: '2026-12-20T16:30:00Z', updated_at: '2026-12-22T01:00:00Z', cover: null,
}
let node: HTMLDivElement
let root: Root
const send = vi.fn<typeof fetch>()
const close = vi.fn()
const startLogin = vi.fn(async () => ({ accessToken: 'synthetic-login', provider: 'google' as const }))

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.stubEnv('VITE_API_BASE_URL', 'http://localhost:8000')
  vi.stubGlobal('fetch', send)
  node = document.body.appendChild(document.createElement('div'))
  root = createRoot(node)
  startSession('synthetic', '팀 테스트')
})
afterEach(() => {
  act(() => root.unmount())
  node.remove()
  endSession(sessionRevision())
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
  vi.clearAllMocks()
  send.mockReset()
})

const click = (name: string) => act(async () => {
  const button = [...node.querySelectorAll('button')].find(b => (b.ariaLabel ?? b.textContent.trim()) === name)
  if (!button) throw Error('버튼 없음 ' + name)
  button.click()
})
const show = async (key = 'first') => {
  await act(async () => root.render(<ParentMode key={key} onClose={close} loginClient={{ startLogin }} />))
  const problem = GATE_PROBLEMS.find(p => node.textContent.includes(p.prompt))
  if (!problem) throw Error('보호자 확인 누락')
  for (const n of problem.answer) await click(n)
  await click('확인')
}
const json = (data: object) => send.mockResolvedValueOnce(Response.json(data))

test.each(['나중에 하기', '‹ 돌아가기'])('첫 등록 응답과 조회가 끊긴 뒤 %s → 재진입하면 저장된 한 명을 다시 읽는다', async action => {
  json(answer)
  json({ children: [] })
  send.mockRejectedValueOnce(new TypeError()).mockRejectedValueOnce(new TypeError())
  await show()
  const input = node.querySelector('input')!
  act(() => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, '별')
    input.dispatchEvent(new Event('input', { bubbles: true }))
  })
  await click('5세')
  await click('저장하고 시작하기')
  expect(node.textContent).toContain('등록 여부를 확인할 수 없어요')
  const created = JSON.parse(String(send.mock.calls.find(([, init]) => init?.method === 'POST')![1]?.body))
  await click(action)
  expect(close).toHaveBeenCalledOnce()
  json(answer)
  json({ children: [{ ...child, id: created.id }] })
  json(summary)
  await show('next')
  expect(node.querySelector('[data-screen="W-23"]')).not.toBeNull()
  expect(useSession.getState().profile).toMatchObject({ id: created.id, nickname: '별' })
  expect(send.mock.calls.filter(([, init]) => init?.method === 'POST')).toHaveLength(1)
})

test('로그인 성공 뒤 동의를 거절하면 자녀 조회 없이 팝업을 닫는다', async () => {
  endSession(sessionRevision())
  await show()
  expect(send).not.toHaveBeenCalled()
  json({ ...answer, agreed: false, version: null })
  await click('Google로 로그인')
  expect(startLogin).toHaveBeenCalledOnce()
  expect(currentProvider()).toBe('Google')
  await click('동의하지 않아요')
  expect(close).toHaveBeenCalledOnce()
  expect(send).toHaveBeenCalledOnce()
})

test('목록 실패와 빈 목록을 구분하고 재조회 시 사라진 이전 선택을 지운다', async () => {
  useSession.setState({ profile: { ...child, id: 'gone' } })
  json(answer)
  send.mockRejectedValueOnce(new Error())
  await show()
  expect(node.textContent).toContain('아이 목록을 불러오지 못했어요')
  json({ children: [child, { ...child, id: '00000000-0000-4000-8000-000000000002', nickname: '달' }] })
  await click('다시 시도')
  expect(node.querySelector('[data-screen="W-20A"]')).not.toBeNull()
  expect(useSession.getState().profile).toBeNull()
  expect(node.textContent).toContain('달')
})

test('유효 세션도 보호자 확인을 거치고 401이면 자녀 정보를 지워 W-19로 보낸다', async () => {
  json(answer)
  json({ children: [child] })
  send.mockResolvedValueOnce(Response.json({ code: 'LOGIN_REQUIRED' }, { status: 401 }))
  await show()
  expect(node.querySelector('[data-screen="W-19"]')).not.toBeNull()
  expect(useSession.getState().profile).toBeNull()
  expect(currentProvider()).toBeUndefined()
})

test('요청이 모두 실패해도 로그아웃하면 W-19로 가고 탈퇴는 꺼져 있다', async () => {
  json(answer)
  json({ children: [child] })
  send.mockRejectedValue(new TypeError('offline'))
  await show()
  await click('설정')
  const withdraw = [...node.querySelectorAll('button')].find(b => b.textContent.includes('회원 탈퇴'))
  expect(withdraw?.disabled).toBe(true)
  expect(node.textContent).toContain('회원 탈퇴는 아직 준비 중이에요.')
  await click('로그아웃')
  await act(async () => [...node.querySelectorAll<HTMLButtonElement>('[role=dialog] button')]
    .find(b => b.textContent === '로그아웃')!.click())
  expect(currentProvider()).toBeUndefined()
  expect(useSession.getState().profile).toBeNull()
  expect(node.querySelector('[data-screen="W-19"]')).not.toBeNull()
  expect(send).toHaveBeenCalledTimes(3)
})

test('목소리 탭은 준비 중 안내를 보이고 책장의 다시 보기는 꺼져 있다', async () => {
  json(answer)
  json({ children: [child] })
  json(summary)
  json({ stories: [story] })
  await show()
  await click('목소리')
  expect(node.textContent).toContain('목소리 기능은 준비 중이에요.')
  await click('책장')
  const readButton = [...node.querySelectorAll('button')].find(b => b.textContent.trim() === '준비 중')
  expect(readButton?.disabled).toBe(true)
  expect(node.textContent).not.toContain('다시 보기')
})
