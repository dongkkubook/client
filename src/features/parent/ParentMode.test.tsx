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

const loginFirst = async () => {
  endSession(sessionRevision())
  await act(async () => root.render(<ParentMode loginFirst onClose={close} loginClient={{ startLogin }} />))
  json(answer)
}

test('로그인하고 첫 아이를 등록하면 부모 화면에 머물지 않고 아이 모드로 간다', async () => {
  await loginFirst()
  json({ children: [] })
  await click('Google로 로그인')
  const input = node.querySelector('input')!
  act(() => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, '별')
    input.dispatchEvent(new Event('input', { bubbles: true }))
  })
  await click('5세')
  expect(close).not.toHaveBeenCalled()
  send.mockImplementationOnce(async (_, init) => Response.json({ ...child, id: JSON.parse(String(init!.body)).id }))
  await click('저장하고 시작하기')
  expect(close).toHaveBeenCalledOnce()
  expect(useSession.getState().profile).toMatchObject({ nickname: '별', age: 5 })
})

test('로그인한 계정에 아이가 있으면 바로, 여러 명이면 고른 뒤 아이 모드로 간다', async () => {
  await loginFirst()
  json({ children: [child] })
  await click('Google로 로그인')
  expect(close).toHaveBeenCalledOnce()
  expect(useSession.getState().profile).toMatchObject({ id: child.id })

  act(() => root.unmount())
  root = createRoot(node)
  localStorage.clear()
  await loginFirst()
  json({ children: [child, { ...child, id: '00000000-0000-4000-8000-000000000003', nickname: '달' }] })
  await click('Google로 로그인')
  expect(close).toHaveBeenCalledOnce()
  await act(async () => [...node.querySelectorAll('button')].find(b => b.textContent.includes('달'))!.click())
  expect(close).toHaveBeenCalledTimes(2)
  expect(useSession.getState().profile).toMatchObject({ nickname: '달' })
})

test('로그인 뒤 동의 화면에서 돌아가면 로그아웃하고 로그인 화면으로 간다', async () => {
  await loginFirst()
  send.mockReset()
  json({ ...answer, agreed: false, version: null })
  await click('Google로 로그인')
  await click('‹ 돌아가기')
  expect(node.querySelector('[data-screen="W-19"]')).not.toBeNull()
  expect(currentProvider()).toBeUndefined()
  expect(close).not.toHaveBeenCalled()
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

test('책장의 다시 보기는 꺼져 있다', async () => {
  json(answer)
  json({ children: [child] })
  json(summary)
  json({ stories: [story] })
  await show()
  await click('책장')
  const readButton = [...node.querySelectorAll('button')].find(b => b.textContent.trim() === '준비 중')
  expect(readButton?.disabled).toBe(true)
  expect(node.textContent).not.toContain('다시 보기')
})

const mom = { id: '00000000-0000-4000-8000-00000000000a', label: '엄마', status: 'ready', preview_url: 'https://example.com/demo/mom.mp3' }
/** 주소로 답하는 서버 */
const serve = (consented: boolean, voices: object[]) => send.mockImplementation(async (url, init) => {
  const path = String(url)
  if (init?.method === 'DELETE') return new Response(null, { status: 204 })
  if (path.endsWith('voice-clone')) return Response.json({ agreed: consented, latest_version: '2026-12', version: null })
  if (path.endsWith('/voices')) return Response.json({ voices })
  if (path.endsWith('child-ai')) return Response.json(answer)
  if (path.endsWith('/children')) return Response.json({ children: [child] })
  return Response.json(path.includes('/stories') ? { stories: [] } : summary)
})
const inDialog = (name: string) => act(async () => [...node.querySelectorAll<HTMLButtonElement>('[role=dialog] button')]
  .find(b => b.textContent === name)!.click())
const deleted = () => send.mock.calls.filter(([, init]) => init?.method === 'DELETE').map(([url]) => new URL(String(url)).pathname)

test('등록한 목소리를 보고 지울 수 있고, 새 목소리 등록은 준비 중으로 막는다', async () => {
  serve(true, [mom])
  await show()
  await click('목소리')
  expect(node.textContent).toContain('엄마 목소리')
  expect(node.textContent).toContain('새 목소리 등록은 아직 준비 중이에요.')
  expect([...node.querySelectorAll('button')].find(b => b.textContent.includes('새 목소리 등록'))!.disabled).toBe(true)
  await click('▶ 미리 듣기')
  expect(node.textContent).toContain('재생할 수 없어요.')
  await click('삭제')
  await inDialog('목소리 삭제')
  expect(deleted()).toEqual([`/v1/voices/${mom.id}`])
  expect(node.textContent).toContain('등록한 목소리가 없어요.')
})

test('목소리 동의 전에는 등록할 수 없으므로 동의도 받지 않는다', async () => {
  serve(false, [])
  await show()
  await click('목소리')
  expect(node.textContent).toContain('새 목소리 등록은 아직 준비 중이에요.')
  expect(node.textContent).not.toContain('목소리 복제 동의')
})

test('설정에서 동화와 목소리를 모두 지우고, 결과를 모르면 팝업을 다시 열어도 확인이 이어진다', async () => {
  serve(true, [])
  await show()
  await click('설정')
  await click('동화·목소리 모두 삭제')
  await inDialog('영구 삭제')
  expect(deleted()).toEqual(['/v1/me/contents'])
  expect(node.textContent).toContain('앱에서 모든 아이의 콘텐츠와 등록 목소리를 삭제했어요.')

  send.mockRejectedValueOnce(new TypeError('offline'))
  await click('동화·목소리 모두 삭제')
  await inDialog('영구 삭제')
  expect(node.textContent).toContain('삭제 결과를 확인하지 못했어요.')
  await show('again')
  await click('설정')
  expect(node.textContent).toContain('삭제 결과를 확인하지 못했어요.')
})
