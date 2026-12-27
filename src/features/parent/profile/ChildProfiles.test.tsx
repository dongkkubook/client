import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { startSession } from '../../../api/access'
import { ApiError } from '../../../api/request'
import { useSession } from '../../../stores/session'
import { profileClient, type ChildProfile, type ProfileClient } from '../../../api/profileClient'
import { ChildProfiles } from './ChildProfiles'

const child: ChildProfile = { id: 'a', nickname: '토끼', age: 5, avatar: 'rabbit', filterLevel: 'respect_imagination' }
let root: Root
let node: HTMLDivElement
beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  node = document.body.appendChild(document.createElement('div'))
  root = createRoot(node)
})
afterEach(() => {
  act(() => root.unmount())
  node.remove()
  useSession.setState(useSession.getInitialState())
  vi.unstubAllGlobals()
})

function setup(first = false) {
  const client = {
    list: vi.fn<ProfileClient['list']>().mockResolvedValue([]),
    create: vi.fn<ProfileClient['create']>(),
    update: vi.fn<ProfileClient['update']>(),
    remove: vi.fn<ProfileClient['remove']>(),
  }
  const props = { client, onProfilesChange: vi.fn(), onSelectChild: vi.fn(), onSkipLater: vi.fn(),
    onExitToKidMode: vi.fn(), onDeleted: vi.fn(), profiles: first ? [] : [child] }
  act(() => root.render(<ChildProfiles {...props} initialScreen={first ? 'W-20' : 'W-20A'} />))
  return props
}

function click(label: string) {
  const button = Array.from(node.querySelectorAll('button')).find(b => !b.closest('[inert]') && b.textContent === label)
  if (!button) throw new Error(label)
  return act(async () => button.click())
}

function fill(value: string) {
  const input = node.querySelector('input')!
  act(() => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, value)
    input.dispatchEvent(new Event('input', { bubbles: true }))
  })
}

test('공백, 나이 누락, 한글 조합과 중복 제출을 차단하고 같은 ID로 재시도한다', async () => {
  const { client, onSelectChild } = setup(true)
  const input = node.querySelector('input')!
  const submit = node.querySelector<HTMLButtonElement>('[type=submit]')!
  fill(' 토끼 ')
  expect(submit.disabled).toBe(true)
  await click('5세')
  fill('  ')
  expect(submit.disabled).toBe(true)
  fill(' 토끼 ')
  act(() => { input.dispatchEvent(new CompositionEvent('compositionstart', { bubbles: true })) })
  expect(submit.disabled).toBe(true)
  act(() => { input.dispatchEvent(new CompositionEvent('compositionend', { bubbles: true })) })
  client.create.mockRejectedValueOnce(new Error()).mockResolvedValueOnce(child)
  await act(async () => { submit.click(); submit.click() })
  expect(client.create).toHaveBeenCalledTimes(1)
  expect(input.value).toBe(' 토끼 ')
  await click('다시 시도')
  expect(client.create.mock.calls[1][0]).toEqual({ ...client.create.mock.calls[0][0], nickname: '토끼' })
  expect(onSelectChild).toHaveBeenCalledWith(child)
})

test('수정과 삭제 취소는 자녀를 선택하지 않고 기존 안전 단계를 유지한다', async () => {
  const { client, onSelectChild, onProfilesChange } = setup()
  await click('수정')
  expect(node.querySelector<HTMLButtonElement>('[type=submit]')!.disabled).toBe(true)
  await click('7세')
  await click('프로필 삭제')
  await click('취소')
  client.update.mockResolvedValueOnce({ ...child, age: 7 })
  await click('저장하기')
  expect(client.update.mock.calls[0][1]).toEqual({ nickname: '토끼', age: 7 })
  expect(onProfilesChange).toHaveBeenCalledWith([{ ...child, age: 7 }])
  expect(onSelectChild).not.toHaveBeenCalled()
})

test('삭제 실패 시 세션을 유지하고 성공한 뒤에만 활성 아이를 해제한다', async () => {
  useSession.setState({ profile: child, voiceId: 'voice', safetyMode: child.filterLevel,
    pendingSafety: new Map([[child.id, child.filterLevel]]), pendingBookDeletes: new Map([[child.id, new Map([['book', {}]])]]),
    friendPicks: new Map([[child.id, 'kong'], ['b', 'toto']]), friendLists: new Map([[child.id, { ids: [], drawings: new Map() }]]) })
  const { client, onProfilesChange, onDeleted } = setup()
  client.remove.mockResolvedValueOnce('failed').mockResolvedValueOnce('deleted')
  await click('수정')
  await click('프로필 삭제')
  await click('프로필 삭제')
  expect(onDeleted).not.toHaveBeenCalled()
  expect(useSession.getState().profile).toEqual(child)
  expect(client.list).not.toHaveBeenCalled()
  expect(node.textContent).toContain('삭제하지 못했어요')
  await click('다시 시도')
  expect(onProfilesChange).toHaveBeenCalledWith([])
  expect(onDeleted).toHaveBeenCalledWith('a')
  expect(useSession.getState()).toEqual({ profile: null, safetyMode: null, voiceId: 'voice',
    pendingProfileDeletes: new Set(), pendingSafety: new Map(), pendingBookDeletes: new Map(), friendPicks: new Map([['b', 'toto']]), friendLists: new Map() })
})

async function confirmDelete() {
  await click('수정')
  await click('프로필 삭제')
  await click('프로필 삭제')
}

test.each(['TIMEOUT', 'NETWORK_ERROR', 'INVALID_RESPONSE'])('%s 후 목록에서 사라진 아이만 정리한다', async code => {
  const other = { ...child, id: 'b', nickname: '별' }
  useSession.setState({ profile: child, voiceId: 'voice', safetyMode: child.filterLevel,
    pendingSafety: new Map([['a', child.filterLevel], ['b', other.filterLevel]]),
    pendingBookDeletes: new Map([['a', new Map([['1', {}]])], ['b', new Map([['2', {}]])]]),
    friendPicks: new Map([['a', 'kong'], ['b', 'toto']]) })
  const { client, onProfilesChange, onDeleted } = setup()
  client.remove.mockRejectedValueOnce(new ApiError(code))
  client.list.mockResolvedValueOnce([other])
  await confirmDelete()
  expect(client.remove).toHaveBeenCalledTimes(1)
  expect(client.list).toHaveBeenCalledTimes(1)
  expect(onProfilesChange).toHaveBeenCalledExactlyOnceWith([other])
  expect(onDeleted).toHaveBeenCalledExactlyOnceWith('a')
  expect(useSession.getState()).toMatchObject({ profile: null, safetyMode: null, voiceId: 'voice',
    pendingSafety: new Map([['b', other.filterLevel]]), pendingBookDeletes: new Map([['b', new Map([['2', {}]])]]),
    friendPicks: new Map([['b', 'toto']]) })
  expect(node.querySelector('[data-screen="W-20A"]')).not.toBeNull()
})

test('취소 후 목록의 다시 확인은 조회만 하고 이미 사라진 아이를 정리한다', async () => {
  useSession.setState({ profile: child, safetyMode: child.filterLevel })
  const { client, onDeleted, onProfilesChange, onSelectChild } = setup()
  client.remove.mockRejectedValueOnce(new ApiError('NETWORK_ERROR'))
  client.list.mockRejectedValueOnce(new Error()).mockResolvedValueOnce([])
  await click('수정')
  fill('달')
  await click('프로필 삭제')
  await click('프로필 삭제')
  expect(node.textContent).toContain('삭제 여부를 확인할 수 없어요')
  expect(node.textContent).not.toContain('삭제하지 못했어요')
  expect(onDeleted).not.toHaveBeenCalled()
  expect(onProfilesChange).not.toHaveBeenCalled()
  expect(useSession.getState().profile).toEqual(child)
  await click('취소')
  expect(node.querySelector('input')!.value).toBe('달')
  expect(node.querySelector<HTMLButtonElement>('[type=submit]')!.disabled).toBe(true)
  await click('‹ 돌아가기')
  const open = node.querySelector<HTMLButtonElement>('[aria-label="토끼 프로필 열기"]')!
  expect(open.disabled).toBe(true)
  await act(async () => open.click())
  expect(onSelectChild).not.toHaveBeenCalled()
  await click('다시 확인')
  expect(client.remove).toHaveBeenCalledTimes(1)
  expect(client.list).toHaveBeenCalledTimes(2)
  expect(onDeleted).toHaveBeenCalledExactlyOnceWith(child.id)
  expect(onProfilesChange).toHaveBeenCalledExactlyOnceWith([])
})

test('삭제 직후 목록에 남아 있어도 실패로 단정하지 않고 다시 확인할 때 조회만 한다', async () => {
  const other = { ...child, id: 'b' }
  useSession.setState({ profile: other, safetyMode: other.filterLevel })
  const { client, onDeleted, onProfilesChange } = setup()
  client.remove.mockRejectedValueOnce(new ApiError('INTERNAL_ERROR', 500))
  client.list.mockResolvedValueOnce([child, other]).mockResolvedValueOnce([child, other]).mockResolvedValueOnce([other])
  await confirmDelete()
  expect(node.textContent).toContain('목록에 프로필이 남아 있어요')
  expect(onDeleted).not.toHaveBeenCalled()
  await click('다시 확인')
  expect(onDeleted).not.toHaveBeenCalled()
  expect(useSession.getState().pendingProfileDeletes.has('a')).toBe(true)
  await click('다시 확인')
  expect(client.remove).toHaveBeenCalledTimes(1)
  expect(onDeleted).toHaveBeenCalledExactlyOnceWith('a')
  expect(onProfilesChange).toHaveBeenCalledExactlyOnceWith([other])
  expect(useSession.getState().profile).toEqual(other)
})

test.each([new ApiError('NETWORK_ERROR'), new ApiError('INTERNAL_ERROR', 500)])(
  '%s 뒤 재연결은 조회만 하고 보호자가 다시 삭제를 확정할 때만 같은 아이를 삭제한다', async error => {
    useSession.setState({ profile: child, safetyMode: child.filterLevel, voiceId: 'voice' })
    const { client, onDeleted, onProfilesChange } = setup()
    client.remove.mockRejectedValueOnce(error).mockResolvedValueOnce('deleted')
    client.list.mockResolvedValue([child])
    if (error.code === 'NETWORK_ERROR') client.list.mockRejectedValueOnce(error)
    await confirmDelete()
    await click('취소')
    await click('‹ 돌아가기')
    await act(async () => { window.dispatchEvent(new Event('online')) })
    expect(client.list).toHaveBeenCalledTimes(2)
    await click('다시 삭제')
    await click('취소')
    expect(client.remove).toHaveBeenCalledTimes(1)
    await click('다시 삭제')
    const confirm = [...node.querySelectorAll<HTMLButtonElement>('[role=dialog] button')]
      .find(button => button.textContent === '다시 삭제')!
    await act(async () => { confirm.click(); confirm.click() })
    expect(client.remove.mock.calls.map(([id]) => id)).toEqual([child.id, child.id])
    expect(onDeleted).toHaveBeenCalledExactlyOnceWith(child.id)
    expect(onProfilesChange).toHaveBeenCalledExactlyOnceWith([])
    expect(useSession.getState()).toMatchObject({ profile: null, safetyMode: null, voiceId: 'voice' })
    expect(useSession.getState().pendingProfileDeletes.size).toBe(0)
  },
)

test('다시 삭제 전 목록 조회에 실패하거나 이미 삭제됐으면 DELETE를 재전송하지 않는다', async () => {
  const { client, onDeleted } = setup()
  client.remove.mockRejectedValueOnce(new ApiError('TIMEOUT'))
  client.list.mockResolvedValueOnce([child]).mockRejectedValueOnce(new Error()).mockResolvedValueOnce([])
  await confirmDelete()
  await click('다시 삭제')
  expect(onDeleted).not.toHaveBeenCalled()
  await click('다시 삭제')
  expect(client.remove).toHaveBeenCalledTimes(1)
  expect(onDeleted).toHaveBeenCalledExactlyOnceWith(child.id)
})

test('결과를 모르는 삭제를 다시 보냈다가 거절돼도 미확정 상태를 유지하고 목록만 다시 확인한다', async () => {
  const { client } = setup()
  client.remove.mockRejectedValueOnce(new ApiError('TIMEOUT')).mockResolvedValueOnce('failed')
  client.list.mockResolvedValue([child])
  await confirmDelete()
  await click('다시 삭제')
  expect(client.remove).toHaveBeenCalledTimes(2)
  expect(useSession.getState().pendingProfileDeletes.has(child.id)).toBe(true)
  expect(node.textContent).not.toContain('삭제하지 못했어요')
})

test('삭제와 조회가 멈춰도 각 9초 뒤 풀리고 화면에 재진입해도 조회만 보낸다', async () => {
  const props = setup()
  const { client, onDeleted } = props
  client.remove.mockRejectedValueOnce(new ApiError('TIMEOUT'))
  client.list.mockRejectedValueOnce(new ApiError('TIMEOUT')).mockResolvedValueOnce([])
  vi.useFakeTimers()
  try {
    await confirmDelete()
    expect(node.textContent).toContain('삭제 여부를 확인할 수 없어요')
    act(() => root.render(null))
    act(() => root.render(<ChildProfiles {...props} />))
    await click('다시 확인')
    expect(client.remove).toHaveBeenCalledTimes(1)
    expect(onDeleted).toHaveBeenCalledExactlyOnceWith('a')
    expect(useSession.getState().pendingProfileDeletes.size).toBe(0)
  } finally {
    vi.useRealTimers()
  }
})

test('첫 삭제 요청이 진행되는 동안 확인창과 배경을 미확정 상태로 바꾸지 않는다', async () => {
  const { client } = setup()
  let finish!: (value: 'failed') => void
  client.remove.mockImplementationOnce(() => new Promise(resolve => { finish = resolve }))
  await confirmDelete()
  const dialog = node.querySelector('[role=dialog]')!
  expect(dialog.getAttribute('aria-label')).toBe('토끼 프로필을 삭제할까요?')
  expect(dialog.textContent).toContain('삭제 중…')
  expect(node.textContent).not.toMatch(/다시 확인|다시 삭제|확인 중/)
  await act(async () => { finish('failed') })
  expect(dialog.textContent).toContain('삭제하지 못했어요')
})

test('등록 복구로 목록을 다시 읽을 때도 사라진 아이의 미확정 삭제만 마무리한다', async () => {
  const { client, saved, onDeleted, onProfilesChange } = await loseResponse(false)
  act(() => useSession.setState({ profile: child, safetyMode: child.filterLevel, voiceId: 'voice',
    pendingProfileDeletes: new Set(['a', 'b']), pendingSafety: new Map([['a', child.filterLevel]]),
    pendingBookDeletes: new Map([['a', new Map([['book', {}]])]]) }))
  const other = { ...child, id: 'b' }
  client.list.mockResolvedValueOnce([other, saved])
  await click('다시 시도')
  expect(onDeleted).toHaveBeenCalledExactlyOnceWith('a')
  expect(onProfilesChange).toHaveBeenLastCalledWith([other, saved])
  expect(useSession.getState()).toMatchObject({ profile: null, safetyMode: null, voiceId: 'voice',
    pendingProfileDeletes: new Set(['b']), pendingSafety: new Map(), pendingBookDeletes: new Map() })
})

test('미확정 프로필 확인 중에는 검증 오류 대신 조회 중인 버튼에 진행 상태를 표시한다', async () => {
  const { client } = setup()
  client.remove.mockRejectedValueOnce(new ApiError('NETWORK_ERROR'))
  client.list.mockRejectedValueOnce(new Error())
  await click('수정')
  fill('')
  await click('프로필 삭제')
  await click('프로필 삭제')
  await click('취소')
  let finish!: (profiles: ChildProfile[]) => void
  client.list.mockImplementationOnce(() => new Promise(resolve => { finish = resolve }))
  await click('다시 확인')
  expect(node.querySelector('[type=submit]')?.textContent).toBe('저장하기')
  expect(node.textContent).toContain('확인 중…')
  expect(node.textContent).not.toMatch(/입력해 주세요|나이에 맞춰/)
  await act(async () => { finish([child]) })
  expect(node.textContent).toContain('목록에 프로필이 남아 있어요')
  expect(client.remove).toHaveBeenCalledTimes(1)
})

async function loseResponse(first = true, age: ChildProfile['age'] = 5) {
  const props = setup(first)
  if (!first) await click('+아이 추가새 프로필 만들기')
  props.client.create.mockRejectedValueOnce(new Error('응답 유실'))
  fill('별')
  await click(`${age}세`)
  await click(first ? '저장하고 시작하기' : '저장하기')
  const saved: ChildProfile = { ...child, ...props.client.create.mock.calls[0][0],
    filterLevel: age === 5 ? 'active_protection' : 'balanced_protection' }
  props.client.list.mockResolvedValue([...props.profiles, saved])
  return { ...props, saved }
}

test.each([
  [6, 5, 'active_protection'],
  [5, 6, 'balanced_protection'],
  [5, 7, 'balanced_protection'],
] as const)('등록 응답 유실 뒤 %i세에서 %i세로 바꾸면 같은 ID에 새 나이의 기본 단계를 저장한다', async (from, age, filterLevel) => {
  const { client, saved, onProfilesChange, onSelectChild } = await loseResponse(true, from)
  fill('달')
  await click(`${age}세`)
  const edited = { ...saved, nickname: '달', age, filterLevel }
  client.update.mockResolvedValue(edited)
  await click('다시 시도')
  expect(client.create).toHaveBeenCalledTimes(1)
  expect(client.update).toHaveBeenCalledWith(saved.id, { nickname: '달', age, applyAgeDefault: true }, expect.anything())
  expect(onProfilesChange).toHaveBeenCalledWith([edited])
  expect(onSelectChild).toHaveBeenCalledWith(edited)
  expect(useSession.getState().safetyMode).toBe(filterLevel)
})

test('추가 등록을 재시도할 때 같은 ID의 POST가 이전 나이를 돌려줘도 안전 단계를 보정한다', async () => {
  const { client, saved, onProfilesChange, onSelectChild } = await loseResponse(false, 6)
  client.list.mockResolvedValueOnce([child])
  client.create.mockResolvedValueOnce(saved)
  const edited = { ...saved, age: 5, filterLevel: 'active_protection' } as const
  client.update.mockResolvedValueOnce(edited)
  await click('5세')
  await click('다시 시도')
  expect(client.create.mock.calls[1][0].id).toBe(saved.id)
  expect(client.update).toHaveBeenCalledExactlyOnceWith(saved.id, { nickname: '별', age: 5, applyAgeDefault: true }, expect.anything())
  expect(onProfilesChange).toHaveBeenCalledExactlyOnceWith([child, edited])
  expect(onSelectChild).not.toHaveBeenCalled()
})

test('조회 직후 이전 등록이 완료돼도 수정한 애칭을 버리지 않는다', async () => {
  const { client, saved, onSelectChild } = await loseResponse()
  client.list.mockResolvedValue([])
  client.create.mockResolvedValue(saved)
  fill('달')
  client.update.mockResolvedValue({ ...saved, nickname: '달' })
  await click('다시 시도')
  expect(client.create.mock.calls[1][0].id).toBe(saved.id)
  expect(client.update).toHaveBeenCalledWith(saved.id, { nickname: '달', age: 5 }, expect.anything())
  expect(onSelectChild).toHaveBeenCalledWith({ ...saved, nickname: '달' })
})

test('재조회 실패 시 입력을 유지하고 재조회 성공 시 중복 저장하지 않는다', async () => {
  const { client, saved, onSelectChild } = await loseResponse()
  client.list.mockRejectedValueOnce(new Error())
  await click('다시 시도')
  expect(node.querySelector('input')!.value).toBe('별')
  await click('다시 시도')
  expect(client.create).toHaveBeenCalledTimes(1)
  expect(client.update).not.toHaveBeenCalled()
  expect(onSelectChild).toHaveBeenCalledWith(saved)
})

test('응답 유실 후 돌아가기 전에 등록된 아이를 목록에 반영한다', async () => {
  const { saved, onProfilesChange } = await loseResponse(false)
  await click('‹ 돌아가기')
  expect(onProfilesChange).toHaveBeenCalledWith([child, saved])
  expect(node.querySelector('input')).toBeNull()
})

test('추가 등록 후 조회가 실패해도 목록으로 나가고, 다시 추가하면 같은 ID로 이어서 등록한다', async () => {
  const { client, saved, onProfilesChange } = await loseResponse(false)
  client.list.mockRejectedValueOnce(new Error())
  await click('‹ 돌아가기')
  expect(node.querySelector('input')).toBeNull()
  expect(onProfilesChange).not.toHaveBeenCalled()
  // 다른 아이를 고쳐도 확인할 ID는 남는다
  client.update.mockResolvedValueOnce({ ...child, age: 7 })
  await click('수정')
  await click('7세')
  await click('저장하기')
  expect(client.list).toHaveBeenCalledTimes(1)
  await click('+아이 추가새 프로필 만들기')
  fill('별')
  await click('5세')
  await click('저장하기')
  expect(client.create).toHaveBeenCalledTimes(1)
  expect(onProfilesChange).toHaveBeenLastCalledWith([child, saved])
})

test.each(['나중에 하기', '‹ 돌아가기'])('첫 등록 후 조회가 실패해도 %s로 나간다', async label => {
  const { client, onSkipLater, onExitToKidMode, onProfilesChange } = await loseResponse()
  client.list.mockRejectedValueOnce(new Error())
  await click(label)
  expect(label === '나중에 하기' ? onSkipLater : onExitToKidMode).toHaveBeenCalledTimes(1)
  expect(onProfilesChange).not.toHaveBeenCalled()
})

test('첫 등록 뒤 목록 조회가 응답하지 않으면 조회를 중단하고 나간다', async () => {
  // 화면에는 따로 시간 제한이 없으므로 실제 요청의 9초 제한으로 풀리는지 본다.
  vi.stubEnv('VITE_API_BASE_URL', 'http://127.0.0.1:8000')
  vi.stubGlobal('fetch', vi.fn((_: URL, init: RequestInit) => new Promise((_, reject) => {
    init.signal!.addEventListener('abort', () => reject(init.signal!.reason))
  })))
  startSession('synthetic', '테스트')
  const { client, onSkipLater } = await loseResponse()
  client.list.mockImplementation(profileClient.list)
  vi.useFakeTimers()
  try {
    await click('나중에 하기')
    await act(async () => vi.advanceTimersByTimeAsync(8999))
    expect(onSkipLater).not.toHaveBeenCalled()
    await act(async () => vi.advanceTimersByTimeAsync(1))
    expect(onSkipLater).toHaveBeenCalledTimes(1)
  } finally {
    vi.useRealTimers()
    vi.unstubAllEnvs()
  }
})

test('randomUUID가 없는 환경에서도 UUID v4로 등록한다', async () => {
  vi.stubGlobal('crypto', { getRandomValues: crypto.getRandomValues.bind(crypto) })
  const { saved } = await loseResponse()
  expect(saved.id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/)
})

test('두 아이를 차례로 등록하면 서로 다른 ID로 만든다', async () => {
  const { client } = setup()
  client.create.mockImplementation(async input => ({
    ...input,
    filterLevel: input.age === 5 ? 'active_protection' : 'balanced_protection',
  }))
  for (const [name, age] of [['별', '5세'], ['달', '6세']]) {
    await click('+아이 추가새 프로필 만들기')
    fill(name)
    await click(age)
    await click('저장하기')
  }
  expect(client.create).toHaveBeenCalledTimes(2)
  expect(client.create.mock.calls[1][0].id).not.toBe(client.create.mock.calls[0][0].id)
  expect(client.update).not.toHaveBeenCalled()
})
