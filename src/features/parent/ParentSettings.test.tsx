import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, expect, test, vi } from 'vitest'
import { useSession } from '../../stores/session'
import { ParentMain } from './ParentMain'
import type { SettingsClient } from './settings'

const child = { id: 'a', nickname: '도윤이', age: 6, filterLevel: 'balanced_protection' } as const
let root: ReturnType<typeof createRoot>
const node = document.createElement('div')
const dialog = () => node.querySelector('[role=dialog]')!
const box = () => node.querySelector('input')!
const button = (label: string, scope = dialog() ?? node) => Array.from(scope.querySelectorAll('button'))
  .find(b => b.getAttribute('aria-label') === label || b.textContent?.includes(label))!
const click = (label: string) => act(async () => button(label).click())
const press = (key: string, shiftKey = false) => act(async () => {
  window.dispatchEvent(new KeyboardEvent('keydown', { key, shiftKey, cancelable: true }))
})
function rotate(height: number) {
  vi.stubGlobal('innerHeight', height)
  act(() => { window.dispatchEvent(new Event('resize')) })
}
async function setup() {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  root = createRoot(document.body.appendChild(node))
  useSession.setState({ profile: child, voiceId: 'v1', safetyMode: child.filterLevel, pendingSafety: new Map([['a', 'active_protection']]) })
  const lib = { consented: true, voices: [{ id: 'v1', label: '엄마', status: 'ready' as const, preview_url: 'blob:voice-1' }] }
  const voice = { consentText: '', reading: '', read: vi.fn().mockResolvedValue(lib),
    grant: vi.fn(), revoke: vi.fn(), remove: vi.fn(), submit: vi.fn(), retry: vi.fn(), begin: vi.fn() }
  const overview = { saveLevel: vi.fn(), deleteBook: vi.fn(),
    books: vi.fn().mockResolvedValue([]), summary: vi.fn().mockResolvedValue({ softened: 0, blocked: 0 }) }
  const cb = { onLoggedOut: vi.fn(), onAccountDeleted: vi.fn(), onProfilesChange: vi.fn() }
  const client = { logout: vi.fn<SettingsClient['logout']>(), withdraw: vi.fn<SettingsClient['withdraw']>() }
  const profiles = { list: vi.fn(), create: vi.fn(), update: vi.fn(), remove: vi.fn() }
  await act(async () => root.render(<ParentMain profiles={[child]} client={profiles} overview={overview} BookReader={() => null}
    onBookDeleted={vi.fn()} provider="카카오" initialLibrary={lib} voiceClient={voice} settingsClient={client}
    accountEmail="me***@example.com" familyCount={3} onDeleted={vi.fn()} onExitToKidMode={vi.fn()} {...cb} />))
  await click('책장')
  await click('설정')
  return { cb, client }
}
afterEach(() => {
  act(() => root.unmount())
  node.remove()
  useSession.setState(useSession.getInitialState())
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})
test('설정 전환, 미연결 메뉴, 책장 복귀', async () => {
  await setup()
  expect(node.querySelector('[data-screen="P-28A"]')).toBeTruthy()
  expect(node.textContent).not.toMatch(/모두 삭제|외부 AI/)
  for (const label of ['가족 관리', '앱 정보', '소리 및 음성', '언어 설정', '알림 설정', '문의하기', '이용약관', '개인정보처리방침'])
    expect(button(label).disabled).toBe(true)
  await click('보호자 계정 관리')
  expect(node.textContent).toMatch(/me\*\*\*@example.com.*3명/)
  expect(button('가족 관리').disabled).toBe(true)
  await click('← 설정')
  await click('← 돌아가기')
  expect(node.querySelector('[data-screen="W-24"]')).toBeTruthy()
})
for (const [kind, label, done] of [['logout', '로그아웃', 'onLoggedOut'], ['withdraw', '회원 탈퇴', 'onAccountDeleted']] as const) {
  test(label + ' 취소 복원, 연타 방지, 실패 유지와 재시도 후 종료', async () => {
    const revoke = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {})
    const { cb, client } = await setup()
    client[kind].mockRejectedValueOnce(Error()).mockResolvedValueOnce(undefined)
    await click('보호자 계정 관리')
    const trigger = button(label)
    await click(label)
    expect(dialog().getAttribute('data-screen')).toBe(kind === 'logout' ? 'P-28O' : 'P-28P')
    const first = box() ?? button('취소')
    expect(document.activeElement).toBe(first)
    await press('Tab', true)
    expect(document.activeElement).toBe(kind === 'logout' ? button(label) : button('취소'))
    await press('Tab')
    expect(document.activeElement).toBe(first)
    if (box()) await act(async () => box().click())
    rotate(1200)
    await press('Escape')
    expect(dialog()).toBeTruthy()
    rotate(768)
    await click('취소')
    expect(document.activeElement).toBe(trigger)
    await click(label)
    if (kind === 'withdraw') {
      expect([box().checked, button(label).disabled]).toEqual([false, true])
      await act(async () => box().click())
    }
    const ok = button(label)
    await act(async () => {
      ok.click()
      ok.click()
    })
    expect(client[kind]).toHaveBeenCalledOnce()
    expect(dialog().querySelector('[role=alert]')?.textContent).toContain('못했어요')
    expect(revoke).not.toHaveBeenCalled()
    expect(useSession.getState().profile).toEqual(child)
    await click(label)
    expect(revoke).toHaveBeenCalledWith('blob:voice-1')
    expect(cb[done]).toHaveBeenCalledOnce()
    if (kind === 'withdraw') expect(cb.onProfilesChange).toHaveBeenCalledWith([])
    expect(useSession.getState()).toMatchObject({ profile: null, voiceId: null, safetyMode: null, pendingSafety: new Map() })
    expect(node.innerHTML).toBe('')
  })
  test(label + ' 요청 중 Esc 차단, 언마운트 취소 및 지연 성공 무시', async () => {
    const { cb, client } = await setup()
    let finish!: () => void
    client[kind].mockReturnValue(new Promise(resolve => { finish = resolve }))
    await click('보호자 계정 관리')
    await click(label)
    if (box()) await act(async () => box().click())
    await click(label)
    await press('Escape')
    const signal = client[kind].mock.calls[0][0]!
    expect(signal.aborted).toBe(false)
    const before = useSession.getState()
    act(() => root.render(null))
    expect(signal.aborted).toBe(true)
    await act(async () => finish())
    expect(cb[done]).not.toHaveBeenCalled()
    expect(useSession.getState()).toEqual(before)
  })
}
