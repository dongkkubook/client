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

test('공백, 나이 누락, 한글 조합과 중복 제출을 차단하고 같은 ID로 재시도한다', async () => {
  const { client, onSelectChild } = setup(true)
  const input = node.querySelector('input')!
  const submit = node.querySelector<HTMLButtonElement>('[type=submit]')!
  function fill(value: string) {
    act(() => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, value)
      input.dispatchEvent(new Event('input', { bubbles: true }))
    })
  }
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
  useSession.setState({ profile: child, voiceId: 'voice', safetyMode: child.filterLevel })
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
  expect(useSession.getState()).toEqual({ profile: null, safetyMode: null, voiceId: 'voice' })
})
