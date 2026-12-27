import { act, useState } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { useSession } from '../../stores/session'
import type { ChildProfile } from './profile/ChildProfiles'
import { ParentMain } from './ParentMain'
import type { ReaderProps } from './books/BookShelf'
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
    saveLevel: vi.fn<OverviewClient['saveLevel']>().mockResolvedValue(undefined),
    deleteBook: vi.fn<OverviewClient['deleteBook']>().mockResolvedValue('deleted'),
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
  const removed = vi.fn()
  function Reader({ book, childId, from, onClose }: ReaderProps) {
    return <button onClick={onClose}>{from}/{childId}/{book.id} 닫기</button>
  }
  function Host({ openShelf = lookup === 'books' }: { openShelf?: boolean }) {
    const [current, setCurrent] = useState<readonly ChildProfile[]>(profiles)
    return <ParentMain profiles={current} BookReader={Reader} onBookDeleted={removed} provider="카카오"
    initialTab={openShelf ? 'W-24' : 'W-21'}
    initialLibrary={lookup === 'ready' ? initialLibrary : undefined} voiceClient={voiceClient}
    client={client} overview={overview} onProfilesChange={setCurrent} onDeleted={vi.fn()} onExitToKidMode={exit} />
  }
  await act(async () => root.render(<Host />))
  const reopenShelf = () => act(async () => root.render(<Host key="reopened" openShelf />))
  return { overview, exit, client, removed, reopenShelf }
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

test('부모 화면을 다시 열어도 삭제 확인 중인 아이로 진입하지 않고 다른 아이를 선택할 수 있다', async () => {
  useSession.setState({ pendingProfileDeletes: new Set([a.id]) })
  const { client } = await setup()
  expect(node.querySelector('[data-screen="W-20A"]')).not.toBeNull()
  expect(node.querySelector<HTMLButtonElement>('[aria-label="별 프로필 열기"]')!.disabled).toBe(true)
  expect(node.textContent).not.toContain('‹ 돌아가기')
  await click('달 프로필 열기')
  expect(useSession.getState().profile).toEqual(b)
  await click('아이 전환, 달 7세')
  client.list.mockResolvedValueOnce([b])
  await click('별 삭제 여부 다시 확인')
  expect(client.remove).not.toHaveBeenCalled()
  expect(node.textContent).not.toContain('별')
  expect(useSession.getState().profile).toEqual(b)
})

test('선택한 아이가 목록에 없으면 프로필을 다시 고른다', async () => {
  useSession.setState({ profile: { ...a, id: 'deleted' } })
  await setup()
  expect(node.querySelector('[data-screen="W-20A"]')).not.toBeNull()
  await click('달 프로필 열기')
  expect(node.querySelector('[data-screen="W-21"]')).not.toBeNull()
})

test.each(['나중에 하기', '‹ 돌아가기'])('등록된 아이가 없어도 %s로 아이 모드로 나갈 수 있다', async label => {
  const { exit } = await setup([])
  expect(node.querySelector('[data-screen="W-20"]')).not.toBeNull()
  await click(label)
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

function radio(name: string) {
  return node.querySelector<HTMLInputElement>('input[aria-label="' + name + '"]')!
}

test('세 단계를 저장하고 탭과 아이 모드에 마지막 확정값을 전달한다', async () => {
  const { overview, exit } = await setup()
  await click('안전 설정')
  expect(radio('적극 보호').checked).toBe(true)
  for (const name of ['균형 보호', '적극 보호', '상상 존중']) {
    await act(async () => radio(name).click())
    expect(radio(name).checked).toBe(true)
  }
  expect(overview.saveLevel).toHaveBeenCalledTimes(3)
  expect(overview.saveLevel).toHaveBeenLastCalledWith('a', 'respect_imagination', expect.anything())
  expect(node.textContent).toContain('안전 단계를 바꿨어요')
  await click('책장')
  await click('안전 설정')
  expect(radio('상상 존중').checked).toBe(true)
  await click('아이 모드로')
  expect(exit).toHaveBeenCalledWith({ ...a, filterLevel: 'respect_imagination' }, 'v1')
  expect(useSession.getState().safetyMode).toBe('respect_imagination')
})

test('저장 거절이 확실하면 재조회 없이 직전 단계를 복원하고 같은 단계로 재시도한다', async () => {
  const { overview, client } = await setup()
  overview.saveLevel.mockResolvedValueOnce('failed')
  await click('안전 설정')
  await act(async () => radio('균형 보호').click())
  expect(radio('적극 보호').checked).toBe(true)
  expect(node.textContent).toContain('안전 단계를 바꾸지 못했어요')
  expect(client.list).not.toHaveBeenCalled()
  await click('안전 단계 저장 다시 시도')
  expect(radio('균형 보호').checked).toBe(true)
  expect(overview.saveLevel).toHaveBeenCalledTimes(2)
})

test('응답 유실 후 재조회까지 실패하면 확인만 재시도하고 중복 저장하지 않는다', async () => {
  const { overview, client } = await setup()
  overview.saveLevel.mockRejectedValueOnce(Error())
  client.list.mockRejectedValueOnce(Error()).mockResolvedValue([{ ...a, filterLevel: 'balanced_protection' }])
  await click('안전 설정')
  await act(async () => radio('균형 보호').click())
  expect(node.textContent).toContain('저장 여부를 확인하지 못했어요')
  await click('저장 여부 다시 확인')
  expect(overview.saveLevel).toHaveBeenCalledOnce()
  expect(radio('균형 보호').checked).toBe(true)
})

test('응답 유실 직후 이전 값이 조회돼도 뒤늦게 저장된 단계가 같은 아이와 세션에 반영된다', async () => {
  const { overview, client, exit } = await setup()
  overview.saveLevel.mockRejectedValueOnce(new TypeError('offline'))
  const updated = { ...a, filterLevel: 'respect_imagination' }
  client.list.mockResolvedValueOnce([b, a]).mockResolvedValueOnce([b, updated])
  await click('안전 설정')
  await act(async () => radio('상상 존중').click())
  expect(node.textContent).toContain('저장 여부를 확인하지 못했어요')
  expect(useSession.getState().safetyMode).toBe(a.filterLevel)
  expect(useSession.getState().pendingSafety.get(a.id)).toBe('respect_imagination')
  await act(async () => radio('균형 보호').click())
  await click('저장 여부 다시 확인')
  expect(overview.saveLevel).toHaveBeenCalledOnce()
  expect(client.list).toHaveBeenCalledTimes(2)
  expect(radio('상상 존중').checked).toBe(true)
  expect(useSession.getState().pendingSafety.has(a.id)).toBe(false)
  expect(useSession.getState().safetyMode).toBe('respect_imagination')
  await click('아이 모드로')
  expect(exit).toHaveBeenCalledExactlyOnceWith(updated, 'v1')
})

test('요약 실패 중에도 단계 변경이 가능하고 요약만 다시 조회해 0건을 표시한다', async () => {
  const { overview } = await setup()
  overview.summary.mockRejectedValueOnce(Error()).mockResolvedValue({ softened: 0, blocked: 0 })
  await click('안전 설정')
  expect(node.textContent).toContain('안전 기록을 불러오지 못했어요')
  await act(async () => radio('상상 존중').click())
  await click('다시 시도')
  expect(node.textContent).toContain('아직 순화하거나 다시 물어본 말이 없어요')
  expect(radio('상상 존중').checked).toBe(true)
  expect(overview.saveLevel).toHaveBeenCalledOnce()
})

test('저장 중 연타를 막고 자녀를 바꾸면 이전 응답을 무시한다', async () => {
  const { overview } = await setup()
  let finish!: () => void
  overview.saveLevel.mockImplementationOnce(() => new Promise(resolve => { finish = resolve }))
  await click('안전 설정')
  await act(async () => { radio('상상 존중').click(); radio('균형 보호').click() })
  expect(overview.saveLevel).toHaveBeenCalledOnce()
  expect(node.textContent).toContain('저장하고 있어요')
  await click('아이 전환, 별 5세')
  await click('달 프로필 열기')
  expect(overview.saveLevel.mock.calls[0][2].aborted).toBe(true)
  await act(async () => finish())
  expect(radio('균형 보호').checked).toBe(true)
  expect(useSession.getState().profile).toEqual(b)
  expect(node.textContent).not.toContain('바꿨어요')
})

test('저장 중 탭을 나갔다가 돌아오면 다시 보내기 전에 저장 결과를 확인한다', async () => {
  const { overview, client } = await setup()
  overview.saveLevel.mockImplementationOnce(() => new Promise(() => {}))
  client.list.mockResolvedValue([{ ...a, filterLevel: 'respect_imagination' }, b])
  await click('안전 설정')
  await act(async () => radio('상상 존중').click())
  await click('책장')
  await click('안전 설정')
  expect(radio('균형 보호').matches(':disabled')).toBe(true)
  await click('저장 여부 다시 확인')
  expect(radio('상상 존중').checked).toBe(true)
  expect(overview.saveLevel).toHaveBeenCalledOnce()
})

test('시간 초과 뒤 이전 값이 두 번 보여도 재저장하지 않고 늦은 저장을 확인한다', async () => {
  vi.useFakeTimers()
  try {
    const { overview, client } = await setup()
    overview.saveLevel.mockImplementationOnce(() => new Promise(() => {}))
    client.list.mockResolvedValueOnce([a, b]).mockResolvedValueOnce([a, b])
      .mockResolvedValueOnce([{ ...a, filterLevel: 'balanced_protection' }, b])
    await click('안전 설정')
    await act(async () => radio('균형 보호').click())
    await act(async () => vi.advanceTimersByTimeAsync(9000))
    expect(overview.saveLevel.mock.calls[0][2].aborted).toBe(true)
    expect(client.list).toHaveBeenCalledOnce()
    expect(radio('적극 보호').checked).toBe(true)
    expect(radio('상상 존중').matches(':disabled')).toBe(true)
    expect(node.textContent).toContain('저장 여부를 확인하지 못했어요')
    await click('저장 여부 다시 확인')
    expect(overview.saveLevel).toHaveBeenCalledOnce()
    expect(client.list).toHaveBeenCalledTimes(2)
    expect(node.textContent).toContain('저장 여부를 확인하지 못했어요')
    expect(radio('적극 보호').checked).toBe(true)
    expect(radio('상상 존중').matches(':disabled')).toBe(true)
    await click('저장 여부 다시 확인')
    expect(client.list).toHaveBeenCalledTimes(3)
    expect(radio('균형 보호').checked).toBe(true)
    expect(node.textContent).toContain('안전 단계를 바꿨어요')
  } finally {
    vi.useRealTimers()
  }
})

test('미확정 안전 저장은 backoff 조회로 늦게 반영된 값까지 자동 확인한다', async () => {
  vi.useFakeTimers()
  try {
    const { overview, client } = await setup()
    overview.saveLevel.mockImplementationOnce(() => new Promise(() => {}))
    client.list.mockResolvedValueOnce([a, b])
      .mockResolvedValueOnce([{ ...a, filterLevel: 'respect_imagination' }, b])
    await click('안전 설정')
    await act(async () => radio('상상 존중').click())
    await act(async () => vi.advanceTimersByTimeAsync(9000))
    expect(client.list).toHaveBeenCalledOnce()
    expect(useSession.getState().pendingSafety.get(a.id)).toBe('respect_imagination')
    await act(async () => vi.advanceTimersByTimeAsync(1000))
    expect(client.list).toHaveBeenCalledTimes(2)
    expect(overview.saveLevel).toHaveBeenCalledOnce()
    expect(radio('상상 존중').checked).toBe(true)
    expect(useSession.getState().pendingSafety.has(a.id)).toBe(false)
    expect(useSession.getState().safetyMode).toBe('respect_imagination')
  } finally {
    vi.useRealTimers()
  }
})

const whale = { id: 'whale', title: '파란 고래', cover: null, date: '2026.12.20', voiceId: null }
const pig = { ...whale, id: 'pig', title: '아기 돼지' }

test('부모 책장에서 연 책에는 삭제가 없고 닫으면 같은 아이의 책장으로 돌아온다', async () => {
  const { overview } = await setup()
  overview.books.mockResolvedValue([whale, pig])
  await click('책장')
  await click('다시 보기')
  expect(node.textContent).not.toContain('삭제')
  await click('W-24/a/whale 닫기')
  expect(node.textContent).toContain('파란 고래')
  expect(overview.books).toHaveBeenLastCalledWith('a', expect.anything())
})

test('한 권 삭제 취소와 실패는 목록을 보존하고 재시도 성공 후 이전 응답으로 복원하지 않는다', async () => {
  const { overview, removed } = await setup()
  overview.books.mockResolvedValue([whale, pig])
  overview.deleteBook.mockResolvedValueOnce('failed')
  await click('책장')
  await click('삭제')
  expect(node.querySelector('[role=dialog]')?.textContent).toContain('파란 고래')
  await click('취소')
  expect(overview.deleteBook).not.toHaveBeenCalled()
  await click('삭제')
  await click('동화책 삭제')
  expect(node.textContent).toContain('파란 고래')
  expect(removed).not.toHaveBeenCalled()
  await click('다시 시도')
  await click('동화책 삭제')
  expect(removed).toHaveBeenCalledExactlyOnceWith('a', 'whale')
  await click('안전 설정')
  await click('책장')
  expect(node.textContent).not.toContain('파란 고래')
  expect(node.textContent).toContain('아기 돼지')
})

test('삭제 응답과 재조회가 끊기면 다시 확인만 하고 마지막 책 삭제 결과를 반영한다', async () => {
  const { overview, removed } = await setup()
  overview.books.mockResolvedValueOnce([whale]).mockRejectedValueOnce(Error()).mockResolvedValue([])
  overview.deleteBook.mockRejectedValueOnce(Error())
  await click('책장')
  const shelf = () => node.querySelector('img[src^="/assets/kid/home/shelf"]')?.getAttribute('src')
  expect(shelf()).toBe('/assets/kid/home/shelf-3.webp')
  await click('삭제')
  const confirm = node.querySelectorAll<HTMLButtonElement>('[role=dialog] button')[1]
  await act(async () => { confirm.click(); confirm.click() })
  expect(node.textContent).toContain('삭제 여부를 확인하지 못했어요')
  await click('다시 확인')
  expect(overview.deleteBook).toHaveBeenCalledOnce()
  expect(removed).toHaveBeenCalledExactlyOnceWith('a', 'whale')
  expect(node.textContent).toContain('아직 완성한 동화가 없어요')
  expect(shelf()).toBe('/assets/kid/home/shelf-0.webp')
})

test.each(['다시 확인', '아이 모드로'])('9초 뒤에도 책이 남아 있으면 미확정 상태를 유지하고 늦은 삭제를 반영한다 (%s)', async destination => {
  vi.useFakeTimers()
  try {
    const { overview, removed } = await setup()
    overview.books.mockResolvedValue([whale, pig])
    overview.deleteBook.mockImplementationOnce(() => new Promise(() => {}))
    await click('책장')
    await click('삭제')
    await click('동화책 삭제')
    await act(async () => vi.advanceTimersByTimeAsync(9000))
    expect(overview.deleteBook.mock.calls[0][2].aborted).toBe(true)
    expect(overview.books).toHaveBeenCalledTimes(2)
    expect(node.textContent).toContain('삭제 여부를 확인하지 못했어요')
    expect(node.textContent).not.toContain('동화책을 삭제하지 못했어요')
    await click('다시 확인')
    expect(overview.books).toHaveBeenCalledTimes(3)
    expect(useSession.getState().pendingBookDeletes.get(a.id)?.has(whale.id)).toBe(true)
    const [first, second] = node.querySelectorAll('article')
    expect(first.querySelector('button')?.disabled).toBe(true)
    expect(first.textContent).toContain('다시 삭제')
    expect(first.querySelector<HTMLButtonElement>('button:last-child')?.disabled).toBe(false)
    expect(second.querySelector('button')?.disabled).toBe(false)
    expect(removed).not.toHaveBeenCalled()

    overview.books.mockResolvedValue([pig])
    await click(destination)
    expect(removed).toHaveBeenCalledExactlyOnceWith(a.id, whale.id)
    await act(async () => { window.dispatchEvent(new Event('online')) })
    expect(removed).toHaveBeenCalledOnce()
    expect(overview.deleteBook).toHaveBeenCalledOnce()
    expect(useSession.getState().pendingBookDeletes.size).toBe(0)
    expect(node.textContent).not.toContain('파란 고래')
    expect(node.textContent).toContain('아기 돼지')
  } finally {
    vi.useRealTimers()
  }
})

test('미확정 삭제는 같은 책 이름으로 다시 확인을 거쳐 명시적으로 삭제하고 취소하면 요청하지 않는다', async () => {
  const { overview, removed } = await setup()
  overview.books.mockResolvedValue([whale, pig])
  overview.deleteBook.mockRejectedValueOnce(Error()).mockResolvedValueOnce('deleted')
  await click('책장')
  await click('삭제')
  await click('동화책 삭제')
  expect(node.textContent).toContain('삭제 여부를 확인하지 못했어요')
  const whaleRow = () => Array.from(node.querySelectorAll('article')).find(row => row.textContent?.includes('파란 고래'))!
  await act(async () => whaleRow().querySelector<HTMLButtonElement>('button:last-child')!.click())
  expect(node.querySelector('[role="dialog"]')?.textContent).toContain('파란 고래')
  await click('취소')
  expect(overview.deleteBook).toHaveBeenCalledOnce()
  await act(async () => whaleRow().querySelector<HTMLButtonElement>('button:last-child')!.click())
  await click('동화책 다시 삭제')
  expect(overview.books).toHaveBeenCalledTimes(3)
  expect(overview.deleteBook).toHaveBeenCalledTimes(2)
  expect(overview.deleteBook.mock.calls[1][1]).toBe(whale.id)
  expect(removed).toHaveBeenCalledExactlyOnceWith('a', whale.id)
})

test('재삭제가 거절되면 이전 삭제는 미확정으로 두고 다시 시도할 때 확인부터 받는다', async () => {
  const { overview, removed } = await loseDeleteResponse()
  const token = useSession.getState().pendingBookDeletes.get(a.id)?.get(whale.id)
  overview.books.mockResolvedValue([whale, pig])
  overview.deleteBook.mockResolvedValueOnce('failed')
  await click('다시 삭제')
  await click('동화책 다시 삭제')
  expect(node.querySelector('[role=alert]')?.textContent).toContain('동화책을 삭제하지 못했어요')
  expect(useSession.getState().pendingBookDeletes.get(a.id)?.get(whale.id)).toBe(token)
  await click('다시 시도')
  expect(node.querySelector('[role=dialog]')?.textContent).toContain('파란 고래')
  await click('취소')
  expect(overview.deleteBook).toHaveBeenCalledTimes(2)
  expect(removed).not.toHaveBeenCalled()
})

test('재삭제 전 조회가 실패하면 DELETE를 보내지 않고 책마다 다시 확인할 수 있다', async () => {
  const { overview, removed } = await setup()
  overview.books.mockResolvedValue([whale, pig])
  overview.deleteBook.mockRejectedValueOnce(Error()).mockResolvedValueOnce('deleted')
  await click('책장')
  await click('삭제')
  await click('동화책 삭제')
  overview.books.mockRejectedValueOnce(Error())
  await click('다시 삭제')
  await click('동화책 다시 삭제')
  expect(overview.deleteBook).toHaveBeenCalledOnce()
  await click('삭제')
  await click('동화책 삭제')
  overview.books.mockResolvedValue([])
  await click('다시 확인')
  expect(overview.deleteBook).toHaveBeenCalledTimes(2)
  expect(removed.mock.calls).toEqual([[a.id, pig.id], [a.id, whale.id]])
})

test('재삭제 확인창에서 재연결 후 삭제가 확인되면 창도 닫고 다시 요청하지 않는다', async () => {
  const { overview, removed } = await setup()
  overview.books.mockResolvedValue([whale])
  overview.deleteBook.mockRejectedValueOnce(Error())
  await click('책장')
  await click('삭제')
  await click('동화책 삭제')
  await click('다시 삭제')
  expect(node.querySelector('[role="dialog"]')).not.toBeNull()
  overview.books.mockResolvedValue([])
  await act(async () => window.dispatchEvent(new Event('online')))
  expect(node.querySelector('[role="dialog"]')).toBeNull()
  expect(removed).toHaveBeenCalledExactlyOnceWith(a.id, whale.id)
  expect(overview.deleteBook).toHaveBeenCalledOnce()
})

test('500과 재연결 GET 실패는 미확정 기록과 이미 읽은 책장을 보존한다', async () => {
  const { overview, removed } = await setup()
  overview.books.mockResolvedValueOnce([whale, pig]).mockRejectedValueOnce(Error()).mockRejectedValueOnce(Error()).mockResolvedValueOnce([pig])
  overview.deleteBook.mockRejectedValueOnce(Error('500'))
  await click('책장')
  await click('삭제')
  await click('동화책 삭제')
  expect(node.textContent).toContain('파란 고래')
  expect(node.textContent).toContain('삭제 여부를 확인하지 못했어요')
  expect(useSession.getState().pendingBookDeletes.get(a.id)?.has(whale.id)).toBe(true)
  await act(async () => window.dispatchEvent(new Event('online')))
  expect(node.textContent).toContain('파란 고래')
  await act(async () => window.dispatchEvent(new Event('online')))
  expect(node.textContent).not.toContain('파란 고래')
  expect(removed).toHaveBeenCalledExactlyOnceWith(a.id, whale.id)
})

test('재삭제 확인 GET에서 책이 사라졌으면 DELETE를 다시 보내지 않는다', async () => {
  const { overview, removed } = await setup()
  overview.books.mockResolvedValueOnce([whale]).mockRejectedValueOnce(Error()).mockResolvedValueOnce([])
  overview.deleteBook.mockRejectedValueOnce(Error())
  await click('책장')
  await click('삭제')
  await click('동화책 삭제')
  const row = () => Array.from(node.querySelectorAll('article')).find(item => item.textContent?.includes('파란 고래'))!
  await act(async () => row().querySelector<HTMLButtonElement>('button:last-child')!.click())
  await click('동화책 다시 삭제')
  expect(overview.deleteBook).toHaveBeenCalledOnce()
  expect(removed).toHaveBeenCalledExactlyOnceWith(a.id, whale.id)
})

test('새 세션이 같은 책 ID를 다시 보유하면 늦은 이전 응답을 무시한다', async () => {
  const { overview, removed } = await setup()
  overview.books.mockResolvedValue([whale])
  let finish!: (result: 'deleted') => void
  overview.deleteBook.mockImplementationOnce(() => new Promise(resolve => { finish = resolve }))
  await click('책장')
  await click('삭제')
  await click('동화책 삭제')
  act(() => useSession.setState({ pendingBookDeletes: new Map() }))
  const replacement = new Map([[whale.id, {}]])
  act(() => useSession.setState({ pendingBookDeletes: new Map([[a.id, replacement]]) }))
  await act(async () => finish('deleted'))
  expect(removed).not.toHaveBeenCalled()
  expect(useSession.getState().pendingBookDeletes.get(a.id)).toBe(replacement)
})

test('둘 이상의 미확정 삭제가 자녀 세션에 함께 남는다', async () => {
  const { overview } = await setup()
  overview.books.mockResolvedValue([whale, pig])
  overview.deleteBook.mockRejectedValue(Error())
  await click('책장')
  const row = (title: string) => Array.from(node.querySelectorAll('article')).find(item => item.textContent?.includes(title))!
  for (const title of ['파란 고래', '아기 돼지']) {
    await act(async () => row(title).querySelector<HTMLButtonElement>('button:last-child')!.click())
    await click('동화책 삭제')
  }
  expect([...useSession.getState().pendingBookDeletes.get(a.id)!.keys()]).toEqual([whale.id, pig.id])
  expect(row('파란 고래').textContent).toContain('다시 삭제')
  expect(row('아기 돼지').textContent).toContain('다시 삭제')
})

test('한 책의 삭제 결과가 미확정이어도 다른 책은 독립적으로 삭제할 수 있다', async () => {
  const { overview, removed } = await setup()
  overview.books.mockResolvedValue([whale, pig])
  overview.deleteBook.mockRejectedValueOnce(Error()).mockResolvedValueOnce('deleted')
  await click('책장')
  const row = (title: string) => Array.from(node.querySelectorAll('article')).find(item => item.textContent?.includes(title))!
  await act(async () => row('파란 고래').querySelector<HTMLButtonElement>('button:last-child')!.click())
  await click('동화책 삭제')
  expect(node.textContent).toContain('파란 고래')
  await act(async () => row('아기 돼지').querySelector<HTMLButtonElement>('button:last-child')!.click())
  await click('동화책 삭제')
  expect(overview.deleteBook.mock.calls.map(call => call[1])).toEqual([whale.id, pig.id])
  expect(removed).toHaveBeenCalledExactlyOnceWith('a', pig.id)
  expect(useSession.getState().pendingBookDeletes.get(a.id)?.has(whale.id)).toBe(true)
})

async function loseDeleteResponse() {
  const host = await setup()
  host.overview.books.mockResolvedValueOnce([whale, pig]).mockRejectedValue(Error())
  host.overview.deleteBook.mockRejectedValueOnce(Error())
  await click('책장')
  await click('삭제')
  await click('동화책 삭제')
  expect(node.textContent).toContain('삭제 여부를 확인하지 못했어요')
  return host
}

test.each(['책장', '안전 설정', '아이 모드로'])('삭제 미확정 뒤 %s에서 목록만 확인해 한 번만 알린다', async destination => {
  const { overview, removed } = await loseDeleteResponse()
  if (destination !== '책장') await click('안전 설정')
  expect(removed).not.toHaveBeenCalled()
  overview.books.mockResolvedValue([pig])
  if (destination === '아이 모드로') await click('아이 모드로')
  else await act(async () => { window.dispatchEvent(new Event('online')) })
  expect(removed).toHaveBeenCalledExactlyOnceWith('a', 'whale')
  await act(async () => { window.dispatchEvent(new Event('online')) })
  await click('책장')
  expect(removed).toHaveBeenCalledOnce()
  expect(overview.deleteBook).toHaveBeenCalledOnce()
  expect(node.textContent).toContain('아기 돼지')
  expect(node.textContent).not.toContain('파란 고래')
})

test('책장을 떠날 때 미확정 삭제를 확인하고 다른 아이의 책은 유지한다', async () => {
  const { overview, removed } = await loseDeleteResponse()
  overview.books.mockImplementation(async id => id === 'a' ? [pig] : [whale])
  await click('아이 전환, 별 5세')
  expect(removed).toHaveBeenCalledExactlyOnceWith('a', 'whale')
  await click('달 프로필 열기')
  expect(node.textContent).toContain('파란 고래')
  expect(overview.deleteBook).toHaveBeenCalledOnce()
})

test('재진입 시 책이 남아 있어도 미확정 기록을 유지하고 재연결 시 목록만 조회한다', async () => {
  const { overview, removed } = await loseDeleteResponse()
  await click('안전 설정')
  overview.books.mockResolvedValue([whale, pig])
  await click('책장')
  expect(node.textContent).toContain('삭제 여부를 확인하지 못했어요')
  expect(node.textContent).toContain('파란 고래')
  expect(overview.deleteBook).toHaveBeenCalledOnce()
  expect(removed).not.toHaveBeenCalled()
  expect(useSession.getState().pendingBookDeletes.get(a.id)?.has(whale.id)).toBe(true)
  overview.books.mockResolvedValue([pig])
  await act(async () => { window.dispatchEvent(new Event('online')) })
  expect(removed).toHaveBeenCalledExactlyOnceWith(a.id, whale.id)
  expect(overview.deleteBook).toHaveBeenCalledOnce()
  expect(useSession.getState().pendingBookDeletes.size).toBe(0)
})

test('책장 재진입 중 아이 모드로 나갈 때 보낸 조회가 먼저 삭제를 확인하면 최신 목록을 다시 읽는다', async () => {
  const { overview, removed, reopenShelf } = await loseDeleteResponse()
  let finishExit!: (books: typeof pig[]) => void
  let finishShelf!: (books: typeof pig[]) => void
  overview.books
    .mockImplementationOnce(() => new Promise(resolve => { finishExit = resolve }))
    .mockImplementationOnce(() => new Promise(resolve => { finishShelf = resolve }))
    .mockResolvedValue([pig])
  await click('아이 모드로')
  await reopenShelf()
  expect(node.textContent).toContain('책장을 불러오고 있어요')
  await act(async () => finishExit([pig]))
  await act(async () => finishShelf([whale, pig]))
  expect(node.textContent).toContain('아기 돼지')
  expect(node.textContent).not.toContain('파란 고래')
  expect(removed).toHaveBeenCalledExactlyOnceWith(a.id, whale.id)
  expect(overview.deleteBook).toHaveBeenCalledOnce()
})

test('수동 재확인과 아이 모드 복귀가 겹쳐도 먼저 확인한 결과만 알린다', async () => {
  const { overview, removed } = await loseDeleteResponse()
  let finish!: (books: typeof pig[]) => void
  overview.books.mockImplementationOnce(() => new Promise(resolve => { finish = resolve })).mockResolvedValue([pig])
  await click('다시 확인')
  await click('아이 모드로')
  await act(async () => finish([pig]))
  expect(removed).toHaveBeenCalledExactlyOnceWith('a', 'whale')
  expect(overview.deleteBook).toHaveBeenCalledOnce()
})

test('아이 모드 복귀 후 이전 세션에서 늦게 확인된 삭제는 반영하지 않는다', async () => {
  const { overview, removed, exit } = await loseDeleteResponse()
  let finish!: (books: typeof pig[]) => void
  overview.books.mockImplementationOnce(() => new Promise(resolve => { finish = resolve }))
  await click('아이 모드로')
  expect(exit).toHaveBeenCalledOnce()
  act(() => useSession.setState(useSession.getInitialState()))
  await act(async () => finish([pig]))
  expect(removed).not.toHaveBeenCalled()
})

test('삭제 미확정 뒤 아이 모드로 갈 때 책이 아직 목록에 있으면 삭제로 처리하지 않는다', async () => {
  const { overview, removed } = await loseDeleteResponse()
  overview.books.mockResolvedValue([whale, pig])
  await click('아이 모드로')
  expect(removed).not.toHaveBeenCalled()
  expect(useSession.getState().pendingBookDeletes.get(a.id)?.has(whale.id)).toBe(true)
})

test('자녀 전환 후 이전 아이의 책장 응답은 무시한다', async () => {
  const { overview } = await setup()
  let finish!: (books: typeof whale[]) => void
  overview.books.mockImplementationOnce(() => new Promise(resolve => { finish = resolve })).mockResolvedValue([pig])
  await click('책장')
  await click('아이 전환, 별 5세')
  await click('달 프로필 열기')
  await act(async () => finish([whale]))
  expect(node.textContent).toContain('아기 돼지')
  expect(node.textContent).not.toContain('파란 고래')
})

test('안전 단계 저장 중에는 아이 모드 복귀를 막고 성공 후 새 단계로 복귀한다', async () => {
  const { overview, exit } = await setup()
  let finish!: () => void
  overview.saveLevel.mockImplementationOnce(() => new Promise(resolve => { finish = resolve }))
  await click('안전 설정')
  await act(async () => radio('균형 보호').click())
  await click('아이 모드로')
  expect(exit).not.toHaveBeenCalled()
  await act(async () => finish())
  await click('아이 모드로')
  expect(exit).toHaveBeenCalledExactlyOnceWith({ ...a, filterLevel: 'balanced_protection' }, 'v1')
})

test('저장 미확정 시 안내 후 나갈 수 있고 재진입하면 같은 아이의 저장 여부를 다시 확인한다', async () => {
  const { overview, client, exit } = await setup()
  overview.saveLevel.mockRejectedValueOnce(Error())
  client.list.mockRejectedValueOnce(Error())
  await click('안전 설정')
  await act(async () => radio('균형 보호').click())
  await click('책장')
  await click('아이 모드로')
  expect(exit).not.toHaveBeenCalled()
  expect(node.querySelector('[role=dialog]')?.textContent).toContain('기존 안전 단계')
  await click('기존 단계로 나가기')
  expect(exit).toHaveBeenCalledExactlyOnceWith(a, 'v1')
  act(() => root.render(null))
  const next = await setup()
  expect(node.textContent).toContain('저장 여부를 확인하지 못했어요')
  next.client.list.mockResolvedValue([{ ...a, filterLevel: 'balanced_protection' }, b])
  await click('저장 여부 다시 확인')
  expect(next.overview.saveLevel).not.toHaveBeenCalled()
  await click('아이 모드로')
  expect(next.exit).toHaveBeenCalledExactlyOnceWith({ ...a, filterLevel: 'balanced_protection' }, 'v1')
})

test.each([
  ['적극 보호', 'active_protection'],
  ['상상 존중', 'respect_imagination'],
] as const)('마지막 자동 조회에서 서버 값이 %s일 때 선택을 복원하고 직접 재시도할 수 있다', async (label, filterLevel) => {
  vi.useFakeTimers()
  try {
    const { overview, client } = await setup()
    overview.saveLevel.mockRejectedValueOnce(new Error())
    client.list.mockResolvedValue([b, { ...a, filterLevel }])
    await click('안전 설정')
    await act(async () => radio('균형 보호').click())
    for (const ms of [1000, 2000, 4000, 8000, 16000, 29999]) {
      await act(async () => vi.advanceTimersByTimeAsync(ms))
    }
    expect(client.list).toHaveBeenCalledTimes(6)
    expect(radio('균형 보호').matches(':disabled')).toBe(true)
    await act(async () => vi.advanceTimersByTimeAsync(1))
    expect(client.list).toHaveBeenCalledTimes(7)
    expect(overview.saveLevel).toHaveBeenCalledOnce()
    expect(radio(label).checked).toBe(true)
    expect(radio('균형 보호').matches(':disabled')).toBe(false)
    expect(node.textContent).toContain('안전 단계를 바꾸지 못했어요')
    expect(useSession.getState().pendingSafety.has(a.id)).toBe(false)
    expect(useSession.getState().safetyMode).toBe(filterLevel)
    expect(useSession.getState().profile).toEqual({ ...a, filterLevel })
    await click('안전 단계 저장 다시 시도')
    expect(overview.saveLevel).toHaveBeenCalledTimes(2)
    expect(overview.saveLevel).toHaveBeenLastCalledWith(a.id, 'balanced_protection', expect.any(AbortSignal))
    expect(radio('균형 보호').checked).toBe(true)
  } finally {
    vi.useRealTimers()
  }
})

test.each([
  ['균형 보호', 'balanced_protection'],
  ['적극 보호', 'active_protection'],
] as const)('자동 조회가 전부 실패해도 재연결하면 저장 요청 없이 현재 아이의 단계만 확인한다 (%s)', async (label, filterLevel) => {
  vi.useFakeTimers()
  try {
    const { overview, client } = await setup()
    overview.saveLevel.mockRejectedValueOnce(new Error())
    client.list.mockRejectedValue(new Error())
    await click('안전 설정')
    await act(async () => radio('균형 보호').click())
    for (const ms of [1000, 2000, 4000, 8000, 16000, 30000, 60000]) {
      await act(async () => vi.advanceTimersByTimeAsync(ms))
    }
    expect(client.list).toHaveBeenCalledTimes(7)
    expect(useSession.getState().pendingSafety.get(a.id)).toBe('balanced_protection')
    expect(radio('적극 보호').matches(':disabled')).toBe(true)
    client.list.mockResolvedValueOnce([b]).mockResolvedValue([b, { ...a, filterLevel }])
    await click('저장 여부 다시 확인')
    expect(useSession.getState().pendingSafety.has(a.id)).toBe(true)
    await act(async () => window.dispatchEvent(new Event('online')))
    expect(overview.saveLevel).toHaveBeenCalledOnce()
    expect(radio(label).checked).toBe(true)
    expect(radio('균형 보호').matches(':disabled')).toBe(false)
    expect(useSession.getState().pendingSafety.has(a.id)).toBe(false)
  } finally {
    vi.useRealTimers()
  }
})

test('자동 확인으로 닫힌 아이 모드 전환 경고가 다음 저장 중 다시 나타나지 않는다', async () => {
  vi.useFakeTimers()
  try {
    const { overview, client, exit } = await setup()
    let finish!: () => void
    overview.saveLevel.mockRejectedValueOnce(new Error())
      .mockImplementationOnce(() => new Promise(resolve => { finish = resolve }))
    client.list.mockResolvedValueOnce([a]).mockResolvedValueOnce([{ ...a, filterLevel: 'balanced_protection' }])
    await click('안전 설정')
    await act(async () => radio('균형 보호').click())
    await click('아이 모드로')
    expect(node.querySelector('[role=dialog]')?.textContent).toContain('기존 안전 단계')
    await act(async () => vi.advanceTimersByTimeAsync(1000))
    expect(node.querySelector('[role=dialog]')).toBeNull()
    await act(async () => radio('상상 존중').click())
    expect(node.textContent).toContain('안전 단계를 저장하고 있어요')
    expect(node.querySelector('[role=dialog]')).toBeNull()
    await act(async () => finish())
    expect(exit).not.toHaveBeenCalled()
    expect(useSession.getState().safetyMode).toBe('respect_imagination')
  } finally {
    vi.useRealTimers()
  }
})
