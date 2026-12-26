import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { useSession } from '../../stores/session'
import { ChildProfiles, type ChildProfile, type ProfileClient } from './ChildProfiles'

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
    pendingSafety: new Map([[child.id, child.filterLevel]]), pendingBookDeletes: new Map([[child.id, { bookId: 'book' }]]) })
  const { client, onProfilesChange, onDeleted } = setup()
  client.remove.mockRejectedValueOnce(new Error()).mockResolvedValueOnce(undefined)
  await click('수정')
  await click('프로필 삭제')
  await click('프로필 삭제')
  expect(onDeleted).not.toHaveBeenCalled()
  expect(useSession.getState().profile).toEqual(child)
  await click('다시 시도')
  expect(onProfilesChange).toHaveBeenCalledWith([])
  expect(onDeleted).toHaveBeenCalledWith('a')
  expect(useSession.getState()).toEqual({ profile: null, safetyMode: null, voiceId: 'voice', pendingSafety: new Map(), pendingBookDeletes: new Map() })
})

async function loseResponse(first = true) {
  const props = setup(first)
  if (!first) await click('+아이 추가새 프로필 만들기')
  props.client.create.mockRejectedValueOnce(new Error('응답 유실'))
  fill('별')
  await click('5세')
  await click(first ? '저장하고 시작하기' : '저장하기')
  const saved = { ...child, ...props.client.create.mock.calls[0][0] }
  props.client.list.mockResolvedValue([...props.profiles, saved])
  return { ...props, saved }
}

test('등록 응답 유실 뒤 바뀐 입력은 기존 ID에 수정한다', async () => {
  const { client, saved, onProfilesChange } = await loseResponse()
  fill('달')
  await click('7세')
  const edited = { ...saved, nickname: '달', age: 7 as const }
  client.update.mockResolvedValue(edited)
  await click('다시 시도')
  expect(client.create).toHaveBeenCalledTimes(1)
  expect(client.update).toHaveBeenCalledWith(saved.id, { nickname: '달', age: 7 }, expect.anything())
  expect(onProfilesChange).toHaveBeenCalledWith([edited])
})

test('조회 직후 이전 등록이 완료돼도 수정한 애칭을 버리지 않는다', async () => {
  const { client, saved, onSelectChild } = await loseResponse()
  client.list.mockResolvedValue([])
  client.create.mockResolvedValue(saved)
  fill('달')
  client.update.mockResolvedValue({ ...saved, nickname: '달' })
  await click('다시 시도')
  expect(client.create.mock.calls[1][0].id).toBe(saved.id)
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
  const { client, onSkipLater } = await loseResponse()
  client.list.mockReturnValue(new Promise(() => {}))
  vi.useFakeTimers()
  try {
    await click('나중에 하기')
    await act(async () => vi.advanceTimersByTimeAsync(9000))
    expect(client.list.mock.calls[0][0].aborted).toBe(true)
    expect(onSkipLater).toHaveBeenCalledTimes(1)
  } finally {
    vi.useRealTimers()
  }
})

test('randomUUID가 없는 환경에서도 UUID v4로 등록한다', async () => {
  vi.stubGlobal('crypto', { getRandomValues: crypto.getRandomValues.bind(crypto) })
  const { saved } = await loseResponse()
  expect(saved.id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/)
})
