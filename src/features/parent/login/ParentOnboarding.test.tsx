import type { ChildProfile } from '../../../api/profileClient'
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { childDestination } from '../../../stores/childDestination'
import { ParentOnboarding } from './ParentOnboarding'
import { createGateStorage, gateStorage } from '../gate/gateRules'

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
  vi.unstubAllGlobals()
})

const children: ChildProfile[] = [
  { id: 'a', nickname: '별', age: 5, filterLevel: 'active_protection' },
  { id: 'b', nickname: '달', age: 7, filterLevel: 'balanced_protection' },
]

function setup() {
  const client = {
    readConsent: vi.fn(async () => false),
    grantConsent: vi.fn(async () => {}),
    listChildren: vi.fn(async (): Promise<ChildProfile[]> => []),
  }
  const onReady = vi.fn()
  const onPreview = vi.fn()
  const render = () => act(async () => {
    root.render(<ParentOnboarding client={client} onReady={onReady} onPreview={onPreview} onBack={vi.fn()} />)
  })
  return { client, render, onReady, onPreview }
}

function click(label: string) {
  const button = Array.from(node.querySelectorAll('button')).find(b => b.textContent === label)
  if (!button) throw new Error(label)
  return act(async () => button.click())
}

test('아이 수와 유효한 기존 선택에 따라 등록·자동 선택·목록으로 나눈다', () => {
  expect(childDestination([])).toEqual({ screen: 'W-20' })
  expect(childDestination(['a'], 'old')).toEqual({ screen: 'W-21', childId: 'a' })
  expect(childDestination(['a', 'b'], 'old')).toEqual({ screen: 'W-20A' })
  expect(childDestination(['a', 'b'], 'b')).toEqual({ screen: 'W-21', childId: 'b' })
})

test('동의 거절은 저장과 아이 조회 없이 맛보기로 이동한다', async () => {
  const { client, render, onPreview } = setup()
  await render()
  await click('동의하지 않아요')
  expect(onPreview).toHaveBeenCalledOnce()
  expect(client.grantConsent).not.toHaveBeenCalled()
  expect(client.listChildren).not.toHaveBeenCalled()
})

test('동의 저장 후 재조회에서 확인된 경우에만 아이를 조회한다', async () => {
  const { client, render, onReady } = setup()
  await render()
  client.readConsent.mockResolvedValue(true)
  await click('동의하고 계속하기')
  expect(client.grantConsent).toHaveBeenCalledOnce()
  expect(client.readConsent).toHaveBeenCalledTimes(2)
  expect(onReady).toHaveBeenCalledWith({ screen: 'W-20' }, [])
})

test('저장 결과가 불확실하면 재시도에서 동의만 다시 조회한다', async () => {
  const { client, render, onReady } = setup()
  await render()
  client.grantConsent.mockRejectedValueOnce(new Error())
  await click('동의하고 계속하기')
  expect(client.listChildren).not.toHaveBeenCalled()
  client.readConsent.mockResolvedValue(true)
  await click('다시 시도')
  expect(client.grantConsent).toHaveBeenCalledOnce()
  expect(onReady).toHaveBeenCalledOnce()
})

test('동의 조회 실패와 아이 목록 실패를 미동의나 0명으로 처리하지 않는다', async () => {
  const { client, render, onReady } = setup()
  client.readConsent.mockRejectedValueOnce(new Error()).mockResolvedValue(true)
  client.listChildren.mockRejectedValueOnce(new Error()).mockResolvedValue(children)
  await render()
  expect(node.textContent).toContain('동의 여부를 확인하지 못했어요')
  await click('다시 시도')
  expect(node.textContent).toContain('아이 목록을 불러오지 못했어요')
  expect(onReady).not.toHaveBeenCalled()
  await click('다시 시도')
  expect(onReady).toHaveBeenCalledWith({ screen: 'W-20A' }, children)
})

test('돌아간 뒤 도착한 응답은 아이 목록을 열지 않는다', async () => {
  const { client, render, onReady } = setup()
  let finish!: (list: ChildProfile[]) => void
  client.readConsent.mockResolvedValue(true)
  client.listChildren.mockReturnValue(new Promise(resolve => { finish = resolve }))
  await render()
  await click('‹ 돌아가기')
  await act(async () => finish(children))
  expect(onReady).not.toHaveBeenCalled()
})

test('분리된 보호자 확인 기록은 기본 화면에 영향을 주지 않는다', () => {
  const isolated = createGateStorage('test.')
  const before = [gateStorage.readWrongAttempts(), gateStorage.readLockoutUntil()]
  try {
    isolated.writeWrongAttempts(2)
    isolated.writeLockoutUntil(Date.now() + 30000)
    expect(isolated.readWrongAttempts()).toBe(2)
    expect(isolated.readLockoutUntil()).not.toBeNull()
    expect([gateStorage.readWrongAttempts(), gateStorage.readLockoutUntil()]).toEqual(before)
  } finally {
    isolated.writeWrongAttempts(0)
    isolated.writeLockoutUntil(null)
  }
})
