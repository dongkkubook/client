import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, expect, test, vi } from 'vitest'
import { ApiError } from '../../../api/request'
import { PaperShell } from '../../../components/paper'
import { useSession } from '../../../stores/session'
import { booksClient } from '../books/booksClient'
import { GATE_PROBLEMS, gateStorage } from '../gate/gateRules'
import { createContentSession } from './useClearContents'
import { ParentMain } from '../ParentMain'
import { ParentSettings } from './ParentSettings'
import { SettingsRequestError, type SettingsClient } from './settings'
import type { ShelfBook } from '../books/BookShelf'
import type { Voice, VoiceLibrary } from '../voice/voice'

vi.mock('../../../api/testToken', () => ({ testToken: 'synthetic' }))

const child = { id: 'a', nickname: '도윤이', age: 6, filterLevel: 'balanced_protection' } as const
let root: ReturnType<typeof createRoot>
const node = document.createElement('div')
const dialog = () => node.querySelector('[role=dialog]')!
const box = () => node.querySelector<HTMLInputElement>('input[type="checkbox"]')!
const btn = (label: string, scope: ParentNode = dialog() ?? node) => Array.from(scope.querySelectorAll('button'))
  .find(b => !b.closest('[inert]') && (b.getAttribute('aria-label') === label || b.textContent?.trim() === label || b.textContent?.includes(label)))!
const click = (label: string, scope?: ParentNode) => act(async () => btn(label, scope).click())
const press = (key: string, shiftKey = false) => act(async () => { window.dispatchEvent(new KeyboardEvent('keydown', { key, shiftKey, cancelable: true })) })
const rotate = (w: number, h: number) => {
  vi.stubGlobal('innerWidth', w)
  vi.stubGlobal('innerHeight', h)
  act(() => { window.dispatchEvent(new Event('resize')) })
}
const enterGate = async (digits: string) => {
  for (const d of digits) await click(d, node)
  await click('확인', node)
}
const passGate = async () => enterGate(GATE_PROBLEMS.find(p => node.textContent?.includes(p.prompt))!.answer)
const openModal = async (label: string) => {
  await click(label, node)
  if (label === '회원 탈퇴') await passGate()
}
const submitWithdraw = async () => {
  await openModal('회원 탈퇴')
  await act(async () => box().click())
  await click('회원 탈퇴')
}
const sibling = { ...child, id: 'b' }
async function setup(withStatusCheck = false, contents: Omit<SettingsClient, 'logout' | 'withdraw' | 'checkAccountStatus'> = {}) {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  rotate(1194, 834)
  root = createRoot(document.body.appendChild(node))
  useSession.setState({ profile: child, voiceId: 'v1', safetyMode: child.filterLevel, pendingSafety: new Map([['a', 'active_protection']]) })
  const lib = { consented: true, voices: [{ id: 'v1', label: '엄마', status: 'ready' as const, preview_url: 'blob:voice-1' }] }
  const voice = { consentText: '', reading: '문장', read: vi.fn().mockResolvedValue(lib), grant: vi.fn(), revoke: vi.fn(), remove: vi.fn(), submit: vi.fn(), retry: vi.fn(), begin: vi.fn() }
  const overview = { saveLevel: vi.fn(), deleteBook: vi.fn(), books: vi.fn().mockResolvedValue([]), summary: vi.fn().mockResolvedValue({ softened: 0, blocked: 0 }) }
  const cb = { onLoggedOut: vi.fn(), onAccountDeleted: vi.fn(), onProfilesChange: vi.fn() }
  const client = { ...contents, logout: vi.fn<SettingsClient['logout']>(), withdraw: vi.fn<NonNullable<SettingsClient['withdraw']>>(), ...(withStatusCheck ? { checkAccountStatus: vi.fn<NonNullable<SettingsClient['checkAccountStatus']>>() } : {}) }
  const auth = new AbortController()
  const owner = createContentSession('first', auth.signal)
  const render = (contentSession = owner, adapter = client, list = [child, sibling]) => act(async () => root.render(
    <ParentMain profiles={list} contentSession={contentSession} client={{ list: vi.fn(), create: vi.fn(), update: vi.fn(), remove: vi.fn() }}
    overview={overview} BookReader={() => null} onBookDeleted={vi.fn()} provider="카카오" initialLibrary={lib} voiceClient={voice}
    settingsClient={adapter} onDeleted={vi.fn()} onExitToKidMode={vi.fn()} {...cb} />))
  await render()
  await click('책장', node)
  await click('설정', node)
  return { cb, client, overview, voice, render, auth }
}
afterEach(() => {
  act(() => root.unmount())
  node.remove()
  useSession.setState(useSession.getInitialState())
  gateStorage.writeLockoutUntil(null)
  gateStorage.writeWrongAttempts(0)
  window.sessionStorage.clear()
  vi.useRealTimers()
  vi.restoreAllMocks()
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
})
test('P-28A 1차 구성, 비대상 제거, 약관 활성 및 책장 복귀', async () => {
  const { client } = await setup()
  expect(node.querySelector('[data-screen="P-28A"]')).toBeTruthy()
  expect(node.textContent).toMatch(/도윤이 보호자.*카카오 계정으로 로그인 중.*삭제하면 되돌릴 수 없어요/)
  expect(node.textContent).not.toMatch(/보호자 계정 관리|가족 관리|앱 정보|소리 및 음성|언어 설정|알림 설정|문의하기|대표 보호자|v1\.0\.0|do\*\*\*@example\.com|2명|시연 중|이용권/)
  for (const label of ['이용약관', '개인정보처리방침']) {
    expect(btn(label, node).disabled).toBe(false)
  }
  expect([node.querySelector('[role="dialog"]'), client.logout.mock.calls.length, client.withdraw.mock.calls.length]).toEqual([null, 0, 0])
  await click('← 돌아가기', node)
  expect(node.querySelector('[data-screen="W-24"]')).toBeTruthy()
})
test('W-18 재확인 취소·오답·잠금·단일 딤 및 통과 후 P-28P 정본·체크박스·Esc 복원', async () => {
  const { client } = await setup()
  const trigger = btn('회원 탈퇴', node)
  await click('회원 탈퇴', node)
  expect([Boolean(node.querySelector('[data-screen="W-18"]')), node.querySelector('[role="dialog"]'), node.querySelectorAll('[data-stage-backdrop]').length]).toEqual([true, null, 1])
  await click('← 돌아가기', node)
  expect([Boolean(node.querySelector('[data-screen="P-28A"]')), document.activeElement]).toEqual([true, trigger])
  await click('회원 탈퇴', node)
  await enterGate('11')
  expect(node.querySelector('[data-screen="W-18B"]')).toBeTruthy()
  await enterGate('11')
  await enterGate('11')
  expect([Boolean(node.querySelector('[data-screen="W-18C"]')), Boolean(node.querySelector('[role="progressbar"]')), client.withdraw.mock.calls.length]).toEqual([true, true, 0])
  await click('← 돌아가기', node)
  gateStorage.writeLockoutUntil(null)
  await openModal('회원 탈퇴')
  expect([dialog().getAttribute('data-screen'), node.querySelectorAll('[data-stage-backdrop]').length]).toEqual(['P-28P', 1])
  expect(dialog().textContent).toMatch(/모든 기기에서 로그아웃돼요.*재가입해도 복구되지 않아요/)
  expect(dialog().textContent).not.toMatch(/시연 중|가족|구독|이용권/)
  expect(box().className).toContain('checked:after:mt-[3px]')
  const space = new KeyboardEvent('keydown', { key: ' ', cancelable: true })
  box().dispatchEvent(space)
  expect(space.defaultPrevented).toBe(false)
  await press('Escape')
  expect([Boolean(node.querySelector('[data-screen="P-28A"]')), document.activeElement]).toEqual([true, trigger])
})
for (const [kind, label, done] of [['logout', '로그아웃', 'onLoggedOut'], ['withdraw', '회원 탈퇴', 'onAccountDeleted']] as const) {
  test(label + ' 트랩·취소 복원·연타 방지·실패 재시도 및 완료 정리', async () => {
    const revoke = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {})
    const { cb, client } = await setup()
    client[kind].mockRejectedValueOnce(new Error('err')).mockResolvedValueOnce(undefined)
    const trigger = btn(label, node)
    await openModal(label)
    expect(dialog().getAttribute('data-screen')).toBe(kind === 'logout' ? 'P-28O' : 'P-28P')
    if (kind === 'logout') expect(dialog().textContent).toMatch(/도윤이 보호자 · 카카오 계정.*동화와 학습 기록은 계정에 그대로 남아요\./)
    const first = box() ?? btn('취소')
    expect(document.activeElement).toBe(first)
    await press('Tab', true)
    expect(document.activeElement).toBe(kind === 'logout' ? btn(label) : btn('취소'))
    await press('Tab')
    expect(document.activeElement).toBe(first)
    await click('취소')
    expect(document.activeElement).toBe(trigger)
    await openModal(label)
    if (kind === 'withdraw') {
      expect([box().checked, btn(label).disabled]).toEqual([false, true])
      await act(async () => box().click())
    }
    const ok = btn(label)
    await act(async () => {
      ok.click()
      ok.click()
    })
    expect([client[kind].mock.calls.length, Boolean(dialog().querySelector('[role=alert]')?.textContent?.includes('못했어요')), revoke.mock.calls.length, useSession.getState().profile]).toEqual([1, true, 0, child])
    act(() => useSession.setState({ pendingBookDeletes: new Map([[child.id, new Map([['book', {}]])]]), friendPicks: new Map([[child.id, 0]]) }))
    await click(label)
    expect([revoke.mock.calls[0]?.[0], cb[done].mock.calls.length, node.innerHTML]).toEqual(['blob:voice-1', 1, ''])
    if (kind === 'withdraw') expect(cb.onProfilesChange).toHaveBeenCalledWith([])
    expect([useSession.getState().profile, useSession.getState().voiceId, useSession.getState().safetyMode, useSession.getState().pendingSafety.size]).toEqual([null, null, null, 0])
    expect(useSession.getState().pendingBookDeletes.size).toBe(0)
    expect(useSession.getState().friendPicks.size).toBe(0)
  })
  test(label + ' 요청 중 Esc 차단·언마운트 abort·지연 성공 무시', async () => {
    const { cb, client } = await setup()
    let finish!: () => void
    client[kind].mockReturnValue(new Promise(resolve => { finish = resolve }))
    await openModal(label)
    if (box()) await act(async () => box().click())
    await click(label)
    await press('Escape')
    const signal = client[kind].mock.calls[0][0]!
    expect(signal.aborted).toBe(false)
    const before = useSession.getState()
    act(() => root.render(null))
    expect(signal.aborted).toBe(true)
    await act(async () => finish())
    expect([cb[done].mock.calls.length, useSession.getState()]).toEqual([0, before])
  })
}
test('탈퇴 9초 타임아웃 unknown·재진입 차단 및 deleted·active·미제공 분기', async () => {
  vi.useFakeTimers()
  const revoke = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {})
  const { cb, client } = await setup(true)
  client.withdraw.mockImplementation(() => new Promise(() => {}))
  client.checkAccountStatus!.mockRejectedValueOnce(new Error('401')).mockResolvedValueOnce('deleted')
  await submitWithdraw()
  await act(async () => vi.advanceTimersByTimeAsync(9000))
  expect([client.withdraw.mock.calls[0][0]!.aborted, box().disabled, dialog().querySelector('[role="alert"]')?.textContent]).toEqual([true, true, '탈퇴 여부를 확인하지 못했어요. 계정 상태를 먼저 확인해 주세요.'])
  await click('상태 다시 확인')
  for (const label of ['취소', '← 돌아가기', '설정']) await click(label, node)
  await openModal('회원 탈퇴')
  expect([box().disabled, Boolean(btn('상태 다시 확인'))]).toEqual([true, true])
  await click('상태 다시 확인')
  expect([client.withdraw.mock.calls.length, client.checkAccountStatus!.mock.calls.length, cb.onAccountDeleted.mock.calls.length]).toEqual([1, 2, 1])
  expect([revoke.mock.calls[0]?.[0], cb.onProfilesChange.mock.calls]).toEqual(['blob:voice-1', [[[]]]])
  vi.useRealTimers()
  act(() => root.unmount())
  const next = await setup(true)
  next.client.withdraw.mockRejectedValueOnce(new SettingsRequestError('lost', { uncertain: true })).mockResolvedValueOnce(undefined)
  next.client.checkAccountStatus!.mockResolvedValueOnce('active')
  await submitWithdraw()
  await click('상태 다시 확인')
  expect(box().disabled).toBe(false)
  await click('회원 탈퇴')
  expect([next.client.withdraw.mock.calls.length, next.cb.onAccountDeleted.mock.calls.length]).toEqual([2, 1])
  act(() => root.unmount())
  root = createRoot(document.body.appendChild(node))
  const solo: SettingsClient = { logout: vi.fn(), withdraw: vi.fn().mockRejectedValue(new TypeError('offline')) }
  await act(async () => root.render(<PaperShell><ParentSettings child={child} provider="카카오" client={solo} onBack={vi.fn()} /></PaperShell>))
  await submitWithdraw()
  expect([box().disabled, btn('회원 탈퇴').disabled, dialog().querySelector('[role="alert"]')?.textContent]).toEqual([true, true, '탈퇴 여부를 확인하지 못했어요. 계정 상태를 확인하기 전에는 다시 요청할 수 없어요.'])
  await click('취소')
  await openModal('회원 탈퇴')
  expect([box().disabled, btn('회원 탈퇴').disabled]).toEqual([true, true])
  expect(solo.withdraw).toHaveBeenCalledOnce()
})
test('세로→가로 회전 복귀 시 P-28P 체크 유지 및 P-28O·W-18·P-28P 포커스 복원', async () => {
  await setup()
  await openModal('로그아웃')
  rotate(834, 1194)
  await press('Escape')
  rotate(1194, 834)
  expect(dialog().contains(document.activeElement)).toBe(true)
  await click('취소')
  await click('회원 탈퇴', node)
  await click('8', node)
  rotate(834, 1194)
  expect(node.querySelector('[data-screen="SCR-18A"]')).toBeTruthy()
  rotate(1194, 834)
  expect([node.querySelector('[data-testid="gate-digit-0"]')?.textContent, node.querySelector('[data-screen="W-18"]')?.contains(document.activeElement)]).toEqual(['8', true])
  await click('지우기', node)
  await passGate()
  await act(async () => box().click())
  rotate(834, 1194)
  await press('Escape')
  rotate(1194, 834)
  expect([box().checked, dialog().contains(document.activeElement)]).toEqual([true, true])
})

const clearLabel = '동화·목소리 모두 삭제'
const submitClear = async () => {
  await click(clearLabel)
  await click('영구 삭제')
}
const reloadLists = () => click('목록 다시 불러오기')
function deferred<T>() {
  let resolve!: (value: T) => void
  let reject!: (reason: Error) => void
  const promise = new Promise<T>((done, fail) => {
    resolve = done
    reject = fail
  })
  return { promise, resolve, reject }
}

test('W-25 미연결이면 확인창을 열기 전에 알리고 뒤로 갈 수 있다', async () => {
  await setup()
  expect(btn(clearLabel).disabled).toBe(true)
  expect(node.textContent).toContain('삭제 서비스가 아직 연결되지 않았어요')
  await click('돌아가기')
  expect(node.querySelector('[data-screen="W-24"]')).toBeTruthy()
})

test('W-25 취소와 Esc는 삭제를 보내지 않고 트리거에 초점을 돌린다', async () => {
  const clearContents = vi.fn()
  await setup(false, { clearContents })
  const trigger = btn(clearLabel)
  await click(clearLabel)
  expect(dialog().textContent).toMatch(/모든 아이.*그림.*마스코트.*목소리.*로그인.*프로필/)
  await press('Escape')
  expect(document.activeElement).toBe(trigger)
  await click(clearLabel)
  await click('취소')
  expect(document.activeElement).toBe(trigger)
  expect(clearContents).not.toHaveBeenCalled()
})

test('W-25 타임아웃 이후 돌아가기, 부분 조회 실패, 새 확인을 순서대로 처리한다', async () => {
  vi.useFakeTimers()
  const clearContents = vi.fn().mockReturnValueOnce(new Promise(() => {}))
  const { client, overview, render } = await setup(false, { clearContents })
  await click(clearLabel)
  const confirm = btn('영구 삭제')
  await act(async () => {
    confirm.click()
    confirm.click()
  })
  await press('Escape')
  expect(btn('취소').disabled).toBe(true)
  await act(() => vi.advanceTimersByTimeAsync(9001))
  expect(clearContents.mock.calls[0][0].aborted).toBe(true)
  expect([btn(clearLabel).disabled, btn('돌아가기').disabled]).toEqual([true, false])
  await click('돌아가기')
  await act(() => root.render(null))
  await render(undefined, { ...client })
  await click('설정')
  expect(btn(clearLabel).disabled).toBe(true)
  overview.books.mockRejectedValueOnce(new ApiError('LOGIN_REQUIRED', 401))
  await reloadLists()
  expect(node.textContent).toContain('목록을 불러오지 못했어요')
  expect(btn(clearLabel).disabled).toBe(true)
  await reloadLists()
  expect(node.textContent).toContain('이전 삭제 결과는 아직 알 수 없어요')
  expect(clearContents).toHaveBeenCalledTimes(1)
  await click(clearLabel)
  expect(dialog().textContent).toContain('그사이 만든 동화와 목소리도 함께 지워져요')
  await click('취소')
  expect(clearContents).toHaveBeenCalledTimes(1)
  clearContents.mockRejectedValueOnce(new ApiError('LOGIN_REQUIRED', 401))
  await submitClear()
  expect(clearContents).toHaveBeenCalledTimes(2)
  expect(node.querySelector('[role=alert]')?.textContent).toContain('이전 삭제 결과는 아직 알 수 없어요')
  await act(() => root.render(null))
  await render(undefined, { ...client })
  await click('설정')
  await click('다시 시도')
  expect(dialog().textContent).toContain('그사이 만든 동화와 목소리도 함께 지워져요')
  await click('취소')
  await click('다시 시도')
  expect(clearContents).toHaveBeenCalledTimes(2)
  expect(dialog().textContent).toContain('그사이 만든 동화와 목소리도 함께 지워져요')
  clearContents.mockResolvedValueOnce(undefined)
  await click('영구 삭제')
  expect(clearContents).toHaveBeenCalledTimes(3)
  await click(clearLabel)
  expect(dialog().textContent).not.toContain('그사이 만든 동화와 목소리도 함께 지워져요')
})

test('W-25 미확정 이후 빈 목록을 확인해도 성공으로 처리하지 않는다', async () => {
  const clearContents = vi.fn().mockRejectedValue(new ApiError('TIMEOUT'))
  const { voice } = await setup(false, { clearContents })
  await submitClear()
  voice.read.mockResolvedValue({ consented: true, voices: [] })
  await reloadLists()
  expect(node.textContent).toContain('남은 항목이 없어요. 이전 삭제 결과는 아직 알 수 없어요')
  expect(btn(clearLabel).disabled).toBe(true)
  expect(clearContents).toHaveBeenCalledOnce()
})

test.each([
  ['서버 인증 거절', new ApiError('LOGIN_REQUIRED', 401)],
  ['요청 횟수 제한', new ApiError('TOO_MANY_REQUESTS', 429)],
  ['인증 누락으로 미전송', new ApiError('LOGIN_REQUIRED')],
  ['주소 누락으로 미전송', new ApiError('INVALID_API_URL')],
])('W-25 %s 뒤에는 뒤로 갈 수 있다', async (_, error) => {
  const clearContents = vi.fn().mockRejectedValue(error)
  const { voice } = await setup(false, { clearContents })
  await submitClear()
  expect(node.textContent).toContain('삭제하지 못했어요')
  expect([btn(clearLabel).disabled, btn('돌아가기').disabled]).toEqual([false, false])
  expect(voice.read).not.toHaveBeenCalled()
  expect(node.querySelector('[role=alert] [aria-hidden=true]')?.textContent).toBe('!')
  await click('다시 시도')
  expect(dialog().getAttribute('data-screen')).toBe('W-25')
  expect(clearContents).toHaveBeenCalledOnce()
  await click('취소')
  expect(btn('다시 시도').disabled).toBe(false)
})

test('W-25 성공 뒤 실패한 목록만 다시 읽고 새 동화·목소리를 표시한다', async () => {
  const revoke = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {})
  const clearContents = vi.fn().mockResolvedValue(undefined)
  const { cb, overview, voice } = await setup(false, { clearContents, ownsPreview: () => true })
  const delayedVoice = deferred<VoiceLibrary>()
  const delayedBooks = deferred<readonly ShelfBook[]>()
  overview.books.mockReturnValueOnce(delayedBooks.promise)
  await click('돌아가기')
  voice.read.mockReturnValueOnce(delayedVoice.promise)
  await click('목소리')
  await click('설정')
  const before = useSession.getState()
  const pendingList = deferred<never>()
  overview.books.mockReturnValueOnce(pendingList.promise)
  await submitClear()
  expect(btn('취소').disabled).toBe(true)
  await act(async () => pendingList.reject(new ApiError('NETWORK_ERROR')))
  expect(node.textContent).toContain('삭제했어요. 목록을 새로 불러오지 못했어요')
  expect(revoke.mock.calls).toEqual([['blob:voice-1']])
  expect(useSession.getState()).toEqual({ ...before, voiceId: null })
  const newVoice: Voice = { id: 'v2', label: '새 목소리', status: 'ready', preview_url: null }
  voice.read.mockResolvedValue({ consented: true, voices: [newVoice] })
  vi.stubEnv('VITE_API_BASE_URL', 'http://127.0.0.1:8000')
  const send = vi.fn(async () => Response.json({ stories: [{
    id: '00000000-0000-4000-8000-000000000003', status: 'completed', title: '새 동화', completed_at: '2026-12-26', cover: null,
  }] }))
  vi.stubGlobal('fetch', send)
  overview.books.mockImplementation((id, signal) =>
    booksClient.books(id === child.id ? '00000000-0000-4000-8000-000000000001' : '00000000-0000-4000-8000-000000000002', signal))
  await reloadLists()
  await click('돌아가기')
  expect(node.textContent).toContain('새 목소리')
  await act(async () => delayedVoice.resolve({ consented: true, voices: [{ ...newVoice, id: 'v1', label: '이전 목소리' }] }))
  expect(node.textContent).not.toContain('이전 목소리')
  await click('책장')
  await act(async () => delayedBooks.resolve([{ id: 'old', title: '이전 동화', date: '', cover: null, voiceId: null }]))
  expect(node.textContent).toContain('새 동화')
  expect(node.textContent).not.toContain('이전 동화')
  expect(send).toHaveBeenCalledTimes(3)
  expect(clearContents).toHaveBeenCalledOnce()
  expect(cb.onProfilesChange).not.toHaveBeenCalled()
})

test.each(['삭제', '조회'])('W-25 계정 교체 후 이전 인증의 늦은 %s를 무시한다', async action => {
  const pending = deferred<void>()
  const reading = deferred<never>()
  const clearContents = vi.fn().mockReturnValue(action === '삭제' ? pending.promise : Promise.resolve())
  const { render, auth, voice } = await setup(false, { clearContents })
  voice.read.mockReturnValueOnce(reading.promise)
  await submitClear()
  auth.abort()
  useSession.setState({ voiceId: '다른 계정 목소리' })
  await render(createContentSession('second', new AbortController().signal))
  await act(async () => {
    pending.resolve()
    if (action === '조회') reading.reject(new Error('늦은 조회 실패'))
  })
  await click('설정')
  expect(btn(clearLabel).disabled).toBe(false)
  expect(useSession.getState().voiceId).toBe('다른 계정 목소리')
  expect(node.textContent).not.toMatch(/삭제했어요|목록을 불러오지 못했어요/)
})

test.each([
  ['NETWORK_ERROR', 0, true],
  ['TIMEOUT', 0, true],
  ['INVALID_REQUEST', 403, false],
] as const)('탈퇴 %s(%i) 오류는 미확정과 실패를 구분한다', async (code, status, uncertain) => {
  const { client } = await setup()
  client.withdraw.mockRejectedValueOnce(new ApiError(code, status))
  await submitWithdraw()
  expect(dialog().querySelector('[role="alert"]')?.textContent).toContain(
    uncertain ? '탈퇴 여부를 확인하지 못했어요' : '회원 탈퇴를 완료하지 못했어요',
  )
  expect(box().disabled).toBe(uncertain)
})
