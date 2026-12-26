import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, expect, test, vi } from 'vitest'
import { PaperShell } from '../../components/paper'
import { useSession } from '../../stores/session'
import { GATE_PROBLEMS, gateStorage } from './gateRules'
import { createContentSession } from './useClearContents'
import { ParentMain } from './ParentMain'
import { ParentSettings } from './ParentSettings'
import { SettingsRequestError, type SettingsClient } from './settings'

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
const third = { ...child, id: 'c' }
const refreshed = { generation: 1, books: new Map([['a', new Set<string>()], ['b', new Set<string>()]]), voices: new Set<string>() }
async function setup(withStatusCheck = false, contents: Omit<SettingsClient, 'logout' | 'withdraw' | 'checkAccountStatus'> = {}) {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  rotate(1194, 834)
  root = createRoot(document.body.appendChild(node))
  useSession.setState({ profile: child, voiceId: 'v1', safetyMode: child.filterLevel, pendingSafety: new Map([['a', 'active_protection']]) })
  const lib = { consented: true, voices: [{ id: 'v1', label: '엄마', status: 'ready' as const, preview_url: 'blob:voice-1' }] }
  const voice = { consentText: '', reading: '문장', read: vi.fn().mockResolvedValue(lib), grant: vi.fn(), revoke: vi.fn(), remove: vi.fn(), submit: vi.fn(), retry: vi.fn(), begin: vi.fn() }
  const overview = { saveLevel: vi.fn(), deleteBook: vi.fn(), books: vi.fn().mockResolvedValue([]), summary: vi.fn().mockResolvedValue({ softened: 0, blocked: 0 }) }
  const cb = { onLoggedOut: vi.fn(), onAccountDeleted: vi.fn(), onProfilesChange: vi.fn() }
  const client = { ...contents, logout: vi.fn<SettingsClient['logout']>(), withdraw: vi.fn<SettingsClient['withdraw']>(), ...(withStatusCheck ? { checkAccountStatus: vi.fn<NonNullable<SettingsClient['checkAccountStatus']>>() } : {}) }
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
  vi.unstubAllGlobals()
})
test('P-28A 1차 구성, 비대상 제거, 약관 비활성 및 책장 복귀', async () => {
  const { client } = await setup()
  expect(node.querySelector('[data-screen="P-28A"]')).toBeTruthy()
  expect(node.textContent).toMatch(/도윤이 보호자.*카카오 계정으로 로그인 중.*삭제하면 되돌릴 수 없어요/)
  expect(node.textContent).not.toMatch(/보호자 계정 관리|가족 관리|앱 정보|소리 및 음성|언어 설정|알림 설정|문의하기|대표 보호자|v1\.0\.0|do\*\*\*@example\.com|2명|시연 중|이용권/)
  for (const label of ['이용약관', '개인정보처리방침']) {
    expect(btn(label, node).disabled).toBe(true)
    await click(label, node)
  }
  expect([node.querySelector('[role="dialog"]'), client.logout.mock.calls.length, client.withdraw.mock.calls.length]).toEqual([null, 0, 0])
  await click('← 돌아가기', node)
  expect(node.querySelector('[data-screen="W-24"]')).toBeTruthy()
})
test('W-18 재확인 취소·오답·잠금·단일 딤 및 통과 후 P-28P 정본·체크박스·Esc 복원', async () => {
  const { client } = await setup()
  const trigger = btn('회원 탈퇴', node)
  await click('회원 탈퇴', node)
  expect([Boolean(node.querySelector('[data-screen="W-18"]')), node.querySelector('[role="dialog"]'), node.querySelectorAll('img[src="/assets/parent/stage-background.webp"]').length]).toEqual([true, null, 1])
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
  expect([dialog().getAttribute('data-screen'), node.querySelectorAll('img[src="/assets/parent/stage-background.webp"]').length]).toEqual(['P-28P', 1])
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
    act(() => useSession.setState({ pendingBookDeletes: new Map([[child.id, { bookId: 'book' }]]) }))
    await click(label)
    expect([revoke.mock.calls[0]?.[0], cb[done].mock.calls.length, node.innerHTML]).toEqual(['blob:voice-1', 1, ''])
    if (kind === 'withdraw') expect(cb.onProfilesChange).toHaveBeenCalledWith([])
    expect([useSession.getState().profile, useSession.getState().voiceId, useSession.getState().safetyMode, useSession.getState().pendingSafety.size]).toEqual([null, null, null, 0])
    expect(useSession.getState().pendingBookDeletes.size).toBe(0)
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
test('W-25 취소와 Esc 복귀, 미연결 시 거짓 성공 없음', async () => {
  await setup()
  const trigger = btn(clearLabel)
  await click(clearLabel)
  expect(dialog().textContent).toMatch(/모든 아이.*그림.*마스코트.*목소리.*로그인.*프로필/)
  await press('Escape')
  expect(document.activeElement).toBe(trigger)
  await click(clearLabel)
  await click('취소')
  expect(document.activeElement).toBe(trigger)
  await submitClear()
  expect(node.textContent).toContain('요청을 보내지 않았어요')
  expect(useSession.getState().voiceId).toBe('v1')
})

test('W-25 시간 초과와 후속 인증 오류는 재발송 없이 결과만 확인한다', async () => {
  vi.useFakeTimers()
  const clearContents = vi.fn().mockReturnValue(new Promise(() => {}))
  const checkClearResult = vi.fn().mockRejectedValueOnce({ status: 401 }).mockResolvedValue('notApplied')
  await setup(false, { clearContents, checkClearResult, onContentsCleared: vi.fn() })
  await submitClear()
  await press('Escape')
  expect(btn('영구 삭제').disabled).toBe(true)
  await act(() => vi.advanceTimersByTimeAsync(9001))
  expect(clearContents.mock.calls[0][0].aborted).toBe(true)
  await click('상태 확인')
  expect([btn(clearLabel).disabled, btn('회원 탈퇴').disabled, useSession.getState().voiceId]).toEqual([true, true, 'v1'])
  await click('상태 확인')
  await click(clearLabel)
  expect(clearContents).toHaveBeenCalledTimes(1)
  expect(btn('영구 삭제').disabled).toBe(false)
})

test('W-25 확정 시 음성 참조만 해제하고 목록 오류는 읽기만 재시도한다', async () => {
  const revoke = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {})
  const clearContents = vi.fn().mockResolvedValue(undefined)
  const onContentsCleared = vi.fn().mockRejectedValueOnce({ status: 401 }).mockResolvedValue(refreshed)
  const { cb } = await setup(false, { clearContents, onContentsCleared, ownsPreview: () => true })
  const before = useSession.getState()
  await click(clearLabel)
  const submit = btn('영구 삭제')
  await act(async () => {
    submit.click()
    submit.click()
  })
  expect(useSession.getState()).toEqual({ ...before, voiceId: null })
  expect(revoke.mock.calls).toEqual([['blob:voice-1']])
  expect(btn('돌아가기').disabled).toBe(true)
  await click('목록 다시 불러오기')
  expect(node.querySelector('[role=status]')?.textContent).toContain('삭제했어요')
  expect([clearContents.mock.calls.length, onContentsCleared.mock.calls.length]).toEqual([1, 2])
  expect(cb.onProfilesChange).not.toHaveBeenCalled()
})

test('W-25 전송 계약과 전체 갱신 계약이 함께 있어야 발송한다', async () => {
  const clearContents = vi.fn()
  await setup(false, { clearContents })
  await submitClear()
  expect(clearContents).not.toHaveBeenCalled()
  expect(node.textContent).toContain('요청을 보내지 않았어요')
})

test('W-25 빈 스냅샷 완료 후 이전 ID는 차단하고 신규 목소리·동화·새 아이는 허용한다', async () => {
  vi.useFakeTimers()
  Object.defineProperty(URL, 'createObjectURL', { configurable: true, writable: true, value: () => 'blob:rec' })
  const revoke = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {})
  const clearContents = vi.fn().mockRejectedValue({ code: 'NETWORK_ERROR' })
  const checkClearResult = vi.fn().mockResolvedValueOnce('unknown').mockResolvedValue('cleared')
  const snapshot = structuredClone(refreshed)
  const onContentsCleared = vi.fn().mockResolvedValue(snapshot)
  const { voice, overview, render } = await setup(false, { clearContents, checkClearResult, onContentsCleared })
  const book = { id: 'old', title: '이전 책', date: '', cover: null, voiceId: null }
  overview.books.mockResolvedValue([book])
  await click('돌아가기')
  expect(node.textContent).toContain('이전 책')
  await click('설정')
  useSession.setState({ pendingBookDeletes: new Map([['a', { bookId: 'old' }]]) })
  await submitClear()
  await click('상태 확인')
  expect(onContentsCleared).not.toHaveBeenCalled()
  await click('상태 확인')
  expect([onContentsCleared.mock.calls.length, revoke.mock.calls.length]).toEqual([1, 0])
  expect(useSession.getState().pendingBookDeletes.size).toBe(0)
  snapshot.books.get('a')!.add('new')
  const oldVoice = JSON.parse(JSON.stringify((await voice.read()).voices[0]))
  const staleVoices = [oldVoice, { ...oldVoice, id: 'v-unseen', label: '이모' }]
  const created = { id: 'v2', label: '아빠', status: 'ready' as const, preview_url: null }
  voice.read.mockResolvedValue({ consented: true, voices: staleVoices })
  voice.begin.mockResolvedValue({ finish: vi.fn().mockResolvedValue(new Blob(['a'])) })
  voice.submit.mockResolvedValue(created)
  overview.books.mockImplementation(async (id: string) => id === 'c' ? [{ ...book, id: 'c1', title: '새 아이 책' }] : [JSON.parse(JSON.stringify(book)), { ...book, id: 'new', title: '새 책' }])
  await click('돌아가기')
  expect([node.textContent?.includes('이전 책'), node.textContent?.includes('새 책')]).toEqual([false, true])
  await act(async () => useSession.setState({ profile: sibling }))
  expect(node.textContent).not.toMatch(/이전 책|새 책/)
  await render(undefined, undefined, [child, sibling, third])
  await act(async () => useSession.setState({ profile: third }))
  expect(node.textContent).toContain('새 아이 책')
  await click('목소리')
  expect(node.textContent).not.toMatch(/엄마|이모/)
  for (const label of ['＋ 새 목소리 등록', '아빠', '녹음 시작', '마치기', '등록하기']) await click(label, node)
  expect([node.textContent?.includes('목소리 등록을 마쳤어요.'), node.textContent?.includes('아빠 목소리'), node.textContent?.includes('등록한 목소리가 없어요.')]).toEqual([true, true, false])
  voice.read.mockResolvedValue({ consented: true, voices: [...staleVoices, created] })
  await click('책장')
  await click('목소리')
  expect([/엄마|이모/.test(node.textContent ?? ''), node.textContent?.includes('아빠 목소리')]).toEqual([false, true])
  await click('설정')
  await act(() => vi.advanceTimersByTimeAsync(5100))
  await click('돌아가기')
  expect([/엄마|이모/.test(node.textContent ?? ''), node.textContent?.includes('아빠 목소리'), clearContents.mock.calls.length]).toEqual([false, true, 1])
})

test('W-25 같은 세션 재진입과 아이 변경으로 미확정 잠금을 풀 수 없다', async () => {
  const clearContents = vi.fn().mockRejectedValue({ code: 'TIMEOUT' })
  const { client, render } = await setup(false, { clearContents, checkClearResult: vi.fn().mockResolvedValue('cleared'), onContentsCleared: vi.fn().mockResolvedValue(refreshed) })
  await submitClear()
  await act(() => root.render(null))
  useSession.setState({ profile: sibling })
  await render(undefined, { ...client })
  expect(btn(clearLabel).disabled).toBe(true)
  expect(node.textContent).toContain('삭제 결과를 확인하지 못했어요')
  await click('상태 확인')
  expect(node.querySelector('[role=status]')?.textContent).toContain('삭제했어요')
  expect(clearContents).toHaveBeenCalledOnce()
})

test('W-25 설정 진입 시 재생을 멈추고 확정 후에만 소유 Blob을 해제한다', async () => {
  const pause = vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {})
  vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined)
  const revoke = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {})
  const clearContents = vi.fn().mockResolvedValueOnce('notApplied').mockResolvedValue(undefined)
  await setup(false, { clearContents, onContentsCleared: vi.fn(), ownsPreview: () => true })
  await click('돌아가기')
  await click('목소리')
  await click('미리 듣기')
  await click('설정')
  expect(pause).toHaveBeenCalledOnce()
  await submitClear()
  expect(revoke).not.toHaveBeenCalled()
  expect(node.textContent).toContain('삭제하지 못했어요')
  await click(clearLabel)
  expect(clearContents).toHaveBeenCalledOnce()
  await click('영구 삭제')
  expect(revoke).toHaveBeenCalledOnce()
  expect(pause.mock.invocationCallOrder[0]).toBeLessThan(revoke.mock.invocationCallOrder[0])
})

test('W-25 같은 어댑터로 계정을 바꾼 후 이전 인증의 완료를 무시한다', async () => {
  let finish!: () => void
  const pending = new Promise<void>(resolve => { finish = resolve })
  const onContentsCleared = vi.fn()
  const { render, auth } = await setup(false, { clearContents: () => pending, onContentsCleared })
  await submitClear()
  auth.abort()
  useSession.setState({ voiceId: 'v1' })
  await render(createContentSession('second', new AbortController().signal))
  await act(async () => finish())
  await click('설정')
  expect(btn(clearLabel).disabled).toBe(false)
  expect(useSession.getState().voiceId).toBe('v1')
  expect(onContentsCleared).not.toHaveBeenCalled()
})

test('W-25 비활성 아이가 빠진 갱신은 성공 처리하지 않는다', async () => {
  const onContentsCleared = vi.fn().mockResolvedValue({ ...refreshed, books: new Map([['a', new Set()]]) })
  await setup(false, { clearContents: vi.fn(), onContentsCleared })
  await submitClear()
  expect(btn('목록 다시 불러오기')).toBeTruthy()
})
