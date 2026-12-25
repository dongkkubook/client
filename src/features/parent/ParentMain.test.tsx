import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { useSession } from '../../stores/session'
import type { ChildProfile } from './ChildProfiles'
import { ParentMain } from './ParentMain'
import type { OverviewClient } from './ParentPanels'

const a: ChildProfile = { id: 'a', nickname: '별', age: 5, filterLevel: 'active_protection' }
const b: ChildProfile = { id: 'b', nickname: '달', age: 7, filterLevel: 'balanced_protection' }
let root: Root
let node: HTMLDivElement
beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  node = document.body.appendChild(document.createElement('div'))
  root = createRoot(node)
  useSession.setState({ profile: a, voiceId: 'v1', safetyMode: a.filterLevel })
})
afterEach(() => {
  act(() => root.unmount())
  node.remove()
  useSession.setState(useSession.getInitialState())
  vi.unstubAllGlobals()
})

async function setup(profiles = [a, b], lookup: 'ready' | 'pending' | 'failed' | 'books' = 'ready') {
  const overview = {
    books: vi.fn<OverviewClient['books']>().mockResolvedValue([]),
    summary: vi.fn<OverviewClient['summary']>().mockResolvedValue({ softened: 2, blocked: 1 }),
  }
  const initialLibrary = { consented: true, voices: [{ id: 'v1', label: '엄마', status: 'ready' as const, preview_url: null }] }
  const voiceClient = { consentText: '', reading: '', read: vi.fn().mockResolvedValue(initialLibrary),
    grant: vi.fn(), revoke: vi.fn(), remove: vi.fn(), submit: vi.fn(), retry: vi.fn(), begin: vi.fn() }
  if (lookup === 'failed') voiceClient.read.mockRejectedValue(new Error())
  if (lookup === 'pending') voiceClient.read.mockImplementation(() => new Promise(() => {}))
  const exit = vi.fn()
  const client = { list: vi.fn(), create: vi.fn(), update: vi.fn(), remove: vi.fn() }
  await act(async () => root.render(<ParentMain profiles={profiles} provider="카카오"
    initialTab={lookup === 'books' ? 'W-24' : 'W-21'}
    initialLibrary={lookup === 'ready' ? initialLibrary : undefined} voiceClient={voiceClient}
    client={client} overview={overview} onProfilesChange={vi.fn()} onDeleted={vi.fn()} onExitToKidMode={exit} />))
  return { overview, exit }
}

function click(label: string) {
  const button = Array.from(node.querySelectorAll('button')).find(b => (b.getAttribute('aria-label') ?? b.textContent) === label)
  if (!button) throw new Error(label)
  return act(async () => button.click())
}

test('설정 복귀와 아이 변경 취소 시 기존 탭과 아이를 유지한다', async () => {
  const { exit } = await setup()
  await click('책장')
  await click('설정')
  expect(node.textContent).toContain('별 보호자')
  await click('← 돌아가기')
  await click('아이 전환, 별 5세')
  await click('‹ 돌아가기')
  expect(node.querySelector('[data-screen="W-24"]')).not.toBeNull()
  await click('아이 모드로')
  expect(exit).toHaveBeenCalledExactlyOnceWith(a, 'v1')
})

test('아이를 바꾸면 늦게 온 이전 아이의 기록을 무시하고 안전 단계와 목소리를 유지한다', async () => {
  const { overview, exit } = await setup()
  let finish!: (value: { softened: number; blocked: number }) => void
  overview.summary.mockImplementationOnce(() => new Promise(resolve => { finish = resolve }))
  await click('안전 설정')
  await click('아이 전환, 별 5세')
  expect(overview.summary.mock.calls[0][1].aborted).toBe(true)
  await click('달 프로필 열기')
  expect(overview.summary.mock.calls[1][0]).toBe('b')
  await act(async () => finish({softened: 99, blocked: 99}))
  expect(node.textContent).not.toContain('99번')
  expect(node.textContent).toContain('2번')
  expect(useSession.getState().safetyMode).toBe(b.filterLevel)
  await click('아이 모드로')
  expect(exit).toHaveBeenCalledExactlyOnceWith(b, 'v1')
})

test('조회 실패와 빈 책장을 구별하고 재시도하며 사라진 화자는 전달하지 않는다', async () => {
  useSession.setState({ voiceId: 'deleted' })
  const { overview, exit } = await setup()
  overview.books.mockRejectedValueOnce(new Error())
  await click('책장')
  expect(node.querySelector('[role=alert]')).not.toBeNull()
  expect(node.textContent).not.toContain('아직 완성한 동화')
  await click('다시 시도')
  expect(node.textContent).toContain('아직 완성한 동화')
  await click('아이 모드로')
  expect(exit).toHaveBeenCalledWith(a, null)
})

test('선택한 아이가 목록에 없으면 프로필을 다시 고른다', async () => {
  useSession.setState({ profile: { ...a, id: 'deleted' } })
  await setup()
  expect(node.querySelector('[data-screen="W-20A"]')).not.toBeNull()
  await click('달 프로필 열기')
  expect(node.querySelector('[data-screen="W-21"]')).not.toBeNull()
})

test('등록된 아이가 없어도 아이 모드로 나갈 수 있다', async () => {
  const { exit } = await setup([])
  await click('‹ 아이 모드로')
  expect(exit).toHaveBeenCalledExactlyOnceWith(null, 'v1')
  expect(useSession.getState()).toMatchObject({ profile: null, safetyMode: null })
})

test.each(['pending', 'failed', 'books'] as const)('목록 미확인(%s) 상태에서 아이 모드로 돌아가면 선택한 목소리를 유지한다', async lookup => {
  const { exit } = await setup([a], lookup)
  if (lookup === 'failed') expect(node.textContent).toContain('불러오지 못했어요')
  if (lookup === 'books') expect(node.querySelector('[data-screen="W-24"]')).not.toBeNull()
  await click('아이 모드로')
  expect(exit).toHaveBeenCalledExactlyOnceWith(a, 'v1')
  expect(useSession.getState().voiceId).toBe('v1')
})
