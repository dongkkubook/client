import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { markBookRemoved, setPendingBookDelete, setPendingSafety, useSession } from '../../stores/session'
import { booksClient } from '../parent/booksClient'
import { profileClient } from '../parent/profileClient'
import { useKid } from './kidStore'
import { HOME } from './layers/screens/home'
import { createKidApp } from './kidApp'
import { KidStage } from './KidStage'

vi.mock('./kidApp')
const a = { id: 'a', nickname: '별', age: 5, filterLevel: 'active_protection' } as const
const b = { ...a, id: 'b' }
const book = { id: 'one', title: '고래', date: '', cover: null, voiceId: null }
const other = { ...book, id: 'two' }
const app = vi.mocked(createKidApp)
const props = () => app.mock.lastCall![0]
let root: Root
let node: HTMLDivElement
const render = () => act(async () => {
  root.render(<MemoryRouter initialEntries={['/kid/SCR-01']}><KidStage onOpenParentGate={vi.fn()} /></MemoryRouter>)
})
beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  node = document.body.appendChild(document.createElement('div'))
  root = createRoot(node)
  app.mockImplementation(() => ({ open: vi.fn(), dispose: vi.fn() }))
  useSession.setState({ profile: a, safetyMode: a.filterLevel })
  useKid.setState({ cur: HOME })
})
afterEach(() => {
  act(() => root.unmount())
  node.remove()
  useSession.setState(useSession.getInitialState())
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  vi.clearAllMocks()
})

test('재연결 시 늦게 삭제된 책만 제거하고 다른 아이·목소리·친구 선택값은 보존한다', async () => {
  const list = vi.spyOn(booksClient, 'books').mockResolvedValueOnce([book, other]).mockResolvedValueOnce([other])
  const remove = vi.spyOn(booksClient, 'deleteBook')
  setPendingBookDelete(a.id, book.id)
  setPendingBookDelete(b.id, book.id)
  useSession.setState({ voiceId: 'voice' })
  const vars = useKid.getState().vars
  await render()
  expect(props().books).toEqual([book, other])
  await act(async () => window.dispatchEvent(new Event('online')))
  expect(list.mock.calls.map(call => call[0])).toEqual(['a', 'a'])
  expect(props().books).toEqual([other])
  expect(useSession.getState().pendingBookDeletes.has(a.id)).toBe(false)
  expect(useSession.getState().pendingBookDeletes.has(b.id)).toBe(true)
  expect(useSession.getState().voiceId).toBe('voice')
  expect(useKid.getState().vars).toBe(vars)
  expect(remove).not.toHaveBeenCalled()
})

test('첫 조회에 실패해도 예시 책으로 바꾸지 않고, 늦은 목록의 삭제된 책은 거른다', async () => {
  markBookRemoved(a.id, book.id)
  vi.spyOn(booksClient, 'books').mockRejectedValueOnce(Error()).mockResolvedValue([book, other])
  await render()
  expect(app).not.toHaveBeenCalled()
  expect(node.querySelector('[role=alert]')).not.toBeNull()
  await act(async () => node.querySelector('button')!.click())
  expect(props().books).toEqual([other])
})

test('아이를 바꾼 뒤 늦게 온 응답은 새 아이 책장을 바꾸지 않는다', async () => {
  let finish!: (books: typeof book[]) => void
  vi.spyOn(booksClient, 'books').mockImplementationOnce(() => new Promise(resolve => { finish = resolve }))
    .mockResolvedValueOnce([other])
  await render()
  await act(async () => { useSession.setState({ profile: b }) })
  await act(async () => finish([book]))
  expect(app).toHaveBeenCalledOnce()
  expect(props().books).toEqual([other])
})

test('아이 모드에 복귀한 뒤 늦은 안전 설정을 반영한다. 같은 목록으로 무대를 재시작하지 않는다', async () => {
  vi.useFakeTimers()
  const books = vi.spyOn(booksClient, 'books').mockResolvedValue([book])
  const read = vi.spyOn(profileClient, 'list').mockResolvedValueOnce([a])
    .mockResolvedValueOnce([{ ...a, filterLevel: 'balanced_protection' }])
  setPendingSafety(a.id, 'balanced_protection')
  await render()
  expect(useSession.getState().safetyMode).toBe('active_protection')
  await act(async () => vi.advanceTimersByTimeAsync(1000))
  expect(read).toHaveBeenCalledTimes(2)
  expect(books).toHaveBeenCalledOnce()
  expect(useSession.getState().safetyMode).toBe('balanced_protection')
  expect(useSession.getState().pendingSafety.has(a.id)).toBe(false)
  expect(app).toHaveBeenCalledOnce()
})
