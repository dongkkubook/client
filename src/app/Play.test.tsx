import { act, StrictMode } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { MemoryRouter, useNavigate, useLocation } from 'react-router-dom'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import App from './App'
import { screenData } from './screenData'
import { setFriendList, useSession } from '../stores/session'
import { drawnId, FRIEND_COUNT, FRIEND_PICK, friendIds, friendVars, homeFriend } from '../features/friends/picks'
import { BOOKS } from '../features/shelf/books'
import { BARE_SHELF } from '../features/shelf/shelf'
import { createEngine } from './engine'
import { resolveScreen } from './screen'
import { freshState, usePlay } from './store'
import { loadingScreen, startScreen } from '../features/home/loading'
import { HOME } from '../features/home/home'
import { SHELF } from '../features/shelf/bookScreens'
import { endSession, sessionRevision, startSession } from '../api/access'
import { booksClient, type ShelfBook } from '../api/booksClient'
import { ApiError } from '../api/request'

vi.mock('./engine')

let container: HTMLDivElement
let root: Root
let apps: { open: ReturnType<typeof vi.fn>; hold: ReturnType<typeof vi.fn>; setBooks: ReturnType<typeof vi.fn>; dispose: ReturnType<typeof vi.fn> }[]
const visit = (path: string) =>
  act(() =>
    root.render(
      <StrictMode>
        <MemoryRouter initialEntries={[path]}>
          <App />
        </MemoryRouter>
      </StrictMode>,
    ),
  )

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.stubGlobal('innerWidth', 1194)
  vi.stubGlobal('innerHeight', 834)
  apps = []
  vi.mocked(createEngine).mockImplementation(() => {
    const app = { open: vi.fn(), hold: vi.fn(), goHome: vi.fn(), telling: vi.fn(), type: vi.fn(), setBooks: vi.fn(), dispose: vi.fn() }
    apps.push(app)
    return app
  })
  useSession.setState(useSession.getInitialState())
  usePlay.setState({ ...freshState(), music: true })
  container = document.body.appendChild(document.createElement('div'))
  root = createRoot(container)
})
afterEach(() => {
  act(() => root.unmount())
  container.remove()
  useSession.setState(useSession.getInitialState())
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
})

test('첫 화면은 PaperShell 안에서 로딩부터 열고, StrictMode에서도 엔진 하나만 남기고 떠날 때 치운다', () => {
  visit('/')
  expect(apps).toHaveLength(2)
  expect(apps[0].dispose).toHaveBeenCalledOnce()
  expect(apps[1].open).toHaveBeenCalledExactlyOnceWith(screenData.flow.start)
  const { stage, views } = vi.mocked(createEngine).mock.lastCall![0]
  expect(container.querySelector('[data-testid="paper-shell-content"]')?.firstElementChild).toBe(stage)
  expect(stage.contains(views)).toBe(true)
  expect(container.textContent).toContain('조금만 기다려요!')

  act(() => root.render(null))
  expect(apps[1].dispose).toHaveBeenCalledOnce()
})

test.each([
  ['로딩', null],
  ['시작', startScreen],
  ['홈', HOME],
] as const)('%s 화면에서 보호자 확인 팝업을 열고 아이 모드로 닫아도 아이 화면을 유지하고 초점을 되돌린다', (_, current) => {
  visit('/')
  act(() => usePlay.setState({ cur: current, hots: [{ index: 0, name: '보호자 확인', box: [1040, 26, 120, 120] }] }))
  const opener = container.querySelector<HTMLButtonElement>('button[data-hot="0"]')!
  opener.focus()
  act(() => vi.mocked(createEngine).mock.lastCall![0].onOpenParentGate())

  const dialog = container.querySelector<HTMLElement>('[role="dialog"][aria-modal="true"][aria-label="부모 모드"]')
  const kidStage = container.querySelector('[data-testid="kid-stage"]')!
  expect(dialog).not.toBeNull()
  expect(dialog!.querySelector('[data-screen="W-18"]')).not.toBeNull()
  expect(dialog!.contains(document.activeElement)).toBe(true)
  expect(kidStage.closest('[inert]')).not.toBeNull()
  expect(kidStage.closest('[aria-hidden="true"]')).not.toBeNull()
  expect(apps).toHaveLength(2)
  expect(apps[1].dispose).not.toHaveBeenCalled()
  expect(usePlay.getState().cur).toBe(current)

  act(() => [...dialog!.querySelectorAll('button')].find((button) => button.textContent?.includes('아이 모드로'))!.click())
  expect(container.querySelector('[role="dialog"]')).toBeNull()
  expect(container.querySelector('[data-screen="W-18"]')).toBeNull()
  expect(kidStage.closest('[inert]')).toBeNull()
  expect(kidStage.closest('[aria-hidden="true"]')).toBeNull()
  expect(apps).toHaveLength(2)
  expect(apps[1].dispose).not.toHaveBeenCalled()
  expect(apps[1].open).toHaveBeenCalledExactlyOnceWith(screenData.flow.start)
  expect(usePlay.getState().cur).toBe(current)
  expect(document.activeElement).toBe(opener)
})

test.each([startScreen, HOME])('브라우저 뒤로 가기로 부모 팝업을 닫아도 화면 %s이 그대로 남는다', (screen) => {
  function Back() {
    const navigate = useNavigate()
    return <button id="back" onClick={() => navigate(-1)} />
  }
  act(() => root.render(<MemoryRouter initialEntries={['/']}><App /><Back /></MemoryRouter>))
  act(() => usePlay.setState({ cur: screen }))
  act(() => vi.mocked(createEngine).mock.lastCall![0].onOpenParentGate())
  expect(container.querySelector('[data-screen="W-18"]')).not.toBeNull()
  expect(apps).toHaveLength(1)
  expect(apps[0].dispose).not.toHaveBeenCalled()

  act(() => container.querySelector<HTMLButtonElement>('#back')!.click())
  expect(container.querySelector('[data-screen="W-18"]')).toBeNull()
  expect(container.querySelector('[data-testid="kid-stage"]')?.closest('[inert]')).toBeNull()
  expect(apps).toHaveLength(1)
  expect(apps[0].dispose).not.toHaveBeenCalled()
  expect(usePlay.getState().cur).toBe(screen)
})

test('로그인 전에는 첫 화면에 로그인 화면이 바로 뜨고 나갈 수 없다. 로그아웃해도 다시 뜬다', () => {
  vi.stubEnv('DEV', false)
  endSession(sessionRevision())
  const login = () => container.querySelector('[role="dialog"] [data-screen="W-19"]')
  const kid = () => container.querySelector('[data-testid="kid-stage"]')!
  visit('/')
  act(() => usePlay.setState({ cur: loadingScreen }))
  expect(login()).toBeNull()
  act(() => usePlay.setState({ cur: startScreen }))
  expect(login()).not.toBeNull()
  expect(kid().closest('[inert]')).not.toBeNull()
  expect(container.textContent).not.toMatch(/돌아가기|먼저 동화|아이 모드로/)

  act(() => root.unmount())
  root = createRoot(container)
  startSession('token', '카카오')
  visit('/')
  act(() => usePlay.setState({ cur: startScreen }))
  expect(container.querySelector('[role="dialog"]')).toBeNull()
  act(() => endSession(sessionRevision()))
  expect(login()).not.toBeNull()
})

test('로그인한 채 자물쇠를 누르면 다시 로그인하지 않고 부모 확인만 한다', () => {
  vi.stubEnv('DEV', false)
  startSession('token', '카카오')
  visit('/')
  act(() => usePlay.setState({ cur: HOME }))
  act(() => vi.mocked(createEngine).mock.lastCall![0].onOpenParentGate())
  expect(container.querySelector('[data-screen="W-18"]')).not.toBeNull()
  expect(container.querySelector('[data-screen="W-19"]')).toBeNull()
  act(() => endSession(sessionRevision()))
})

test('‘아이 모드로’를 빠르게 두 번 눌러도 한 단계만 물러난다', () => {
  const Path = () => <output>{useLocation().pathname}</output>
  act(() => root.render(<MemoryRouter initialEntries={['/before', '/']} initialIndex={1}><App /><Path /></MemoryRouter>))
  for (let round = 0; round < 2; round++) {
    act(() => vi.mocked(createEngine).mock.lastCall![0].onOpenParentGate())
    const button = [...container.querySelectorAll('button')].find((b) => b.textContent?.includes('아이 모드로'))!
    act(() => { button.click(); button.click() })
    expect(container.querySelector('[role="dialog"]')).toBeNull()
    expect(container.querySelector('output')!.textContent).toBe('/')
  }
})

test('/parent도 없는 주소처럼 아이 화면을 연다', () => {
  visit('/parent')
  expect(container.querySelector('[data-screen="W-18"]')).toBeNull()
  expect(container.querySelector('[data-testid="kid-stage"]')).not.toBeNull()
  expect(apps[1].open).toHaveBeenCalledExactlyOnceWith(screenData.flow.start)
})

test('태블릿을 세워 들거나 앱을 나가면 이야기를 멈추고, 돌아오면 이어 간다', () => {
  const hidden = vi.spyOn(document, 'hidden', 'get').mockReturnValue(false)
  visit('/')
  const { hold } = apps[1]
  const turn = (width: number, height: number) => act(() => {
    vi.stubGlobal('innerWidth', width)
    vi.stubGlobal('innerHeight', height)
    window.dispatchEvent(new Event('resize'))
  })
  const leave = (away: boolean) => act(() => {
    hidden.mockReturnValue(away)
    document.dispatchEvent(new Event('visibilitychange'))
  })
  expect(hold).toHaveBeenLastCalledWith(false)
  turn(834, 1194)
  expect(hold).toHaveBeenLastCalledWith(true)
  // 세워 든 채 앱을 나갔다 와도 아직 멈춰 있다
  leave(true)
  leave(false)
  expect(hold).toHaveBeenLastCalledWith(true)
  turn(1194, 834)
  expect(hold).toHaveBeenLastCalledWith(false)
  leave(true)
  expect(hold).toHaveBeenLastCalledWith(true)
  leave(false)
  expect(hold).toHaveBeenLastCalledWith(false)
})

test('아이 화면을 연 채 아이를 바꾸거나 로그아웃해도 앞 아이가 정한 친구가 남지 않는다', () => {
  const make = vi.mocked(createEngine).getMockImplementation()!
  vi.mocked(createEngine).mockImplementation((options) => {
    usePlay.setState(freshState())
    return make(options)
  })
  const friend = () => homeFriend(usePlay.getState().vars).name
  const change = (id: string) => act(() => useSession.setState({ profile: { id } }))
  change('a')
  visit('/')
  act(() => usePlay.setState(({ vars }) => ({ vars: { ...vars, [FRIEND_PICK]: 'pung' } })))
  expect(friend()).toBe('퐁이')
  // 같은 아이의 정보만 고치면 다시 열지 않는다
  const opened = apps.length
  change('a')
  expect(apps).toHaveLength(opened)
  change('b')
  expect(friend()).toBe('콩이')
  change('a')
  expect(friend()).toBe('퐁이')
  expect(apps.filter((app) => !app.dispose.mock.calls.length)).toHaveLength(1)
  act(() => useSession.setState(useSession.getInitialState()))
  expect(friend()).toBe('콩이')
})

test('아이를 고르지 않은 채 그린 친구도 로그아웃하거나 다른 계정으로 들어오면 남지 않는다', () => {
  const make = vi.mocked(createEngine).getMockImplementation()!
  vi.mocked(createEngine).mockImplementation((options) => {
    usePlay.setState(freshState())
    return make(options)
  })
  const drawn = drawnId(3)
  const draw = () => act(() => usePlay.setState(({ vars }) => ({ drawings: new Map([[drawn, []]]), vars: { ...vars, ...friendVars(['kong', 'pung', drawn]), [FRIEND_PICK]: drawn } })))
  const now = () => [homeFriend(usePlay.getState().vars).name, usePlay.getState().drawings.size]
  visit('/')
  for (const change of [() => endSession(sessionRevision()), () => void startSession('synthetic-next', '테스트')]) {
    draw()
    expect(now()).toEqual(['내 친구', 1])
    act(change)
    expect(now()).toEqual(['콩이', 0])
    expect(friendIds(usePlay.getState().vars)).not.toContain(drawn)
    expect(apps.filter((app) => !app.dispose.mock.calls.length)).toHaveLength(1)
    // 새로 연 화면에도 멈춤과 책 목록을 알린다
    expect(apps.at(-1)!.hold).toHaveBeenCalled()
    expect(apps.at(-1)!.setBooks).toHaveBeenCalled()
  }
  act(() => endSession(sessionRevision()))
})

test('개발용 버튼은 주소에 ?dev=1이 있을 때만 나오고, 누르면 홈부터 다시 연다', () => {
  const button = () => [...container.querySelectorAll('button')].find((one) => one.textContent === '3명')
  visit('/')
  expect(button()).toBeUndefined()
  act(() => root.render(null))
  visit('/?dev=1')
  act(() => button()!.click())
  expect(freshState().vars).toMatchObject({ [FRIEND_COUNT]: 3 })
  expect(apps.at(-2)!.dispose).toHaveBeenCalledOnce()
  expect(apps.at(-1)!.open).toHaveBeenCalledExactlyOnceWith(HOME)
  useSession.setState(useSession.getInitialState())
})

test('개발용 버튼은 ?dev=0에서는 나오지 않는다', () => {
  visit('/?dev=0')
  expect([...container.querySelectorAll('button')].some((one) => one.textContent === '3명')).toBe(false)
})

test('개발용 버튼을 누른 뒤 새로고침 없이 주소를 바꾸면 그 화면을 열고, 미리보기를 벗어나면 고른 목록을 비운다', () => {
  const make = vi.mocked(createEngine).getMockImplementation()!
  vi.mocked(createEngine).mockImplementation((options) => {
    usePlay.setState(freshState())
    return make(options)
  })
  let go!: ReturnType<typeof useNavigate>
  function Go() {
    go = useNavigate()
    return null
  }
  const move = (path: string) => act(() => {
    window.history.replaceState(null, '', path)
    go(path)
  })
  const press = () => act(() => [...container.querySelectorAll('button')].find((one) => one.textContent === '3명')!.click())
  const opened = () => apps.at(-1)!.open.mock.lastCall![0]
  const list = () => usePlay.getState().vars[FRIEND_COUNT]
  act(() => root.render(<MemoryRouter initialEntries={['/SCR-11B?dev=1']}><App /><Go /></MemoryRouter>))
  press()
  expect(opened()).toBe(HOME)
  // 누른 뒤 아이가 바뀌면 지금처럼 홈을 연다
  act(() => useSession.setState({ profile: { id: 'a' } }))
  expect(opened()).toBe(HOME)

  // 고른 목록은 아이마다 따로이고, 미리보기 안에서는 이어진다
  press()
  move(`/${SHELF}?dev=1`)
  expect(opened()).toBe(SHELF)
  expect(list()).toBe(3)
  // 버튼을 눌렀던 주소로 돌아와도 홈이 아니라 그 화면이 열린다
  move('/SCR-11B?dev=1')
  expect(opened()).toBe('685:17234')

  // 화면은 그대로 두고 미리보기만 벗어나도 새로 열어 주소의 설정을 따른다
  press()
  const drawn = { ids: ['kong', 'mine~1'], drawings: new Map() }
  act(() => setFriendList('b', drawn))
  move('/SCR-11B?friends=1')
  expect(opened()).toBe('685:17234')
  expect(list()).toBe(1)
  // 그린 친구가 있는 목록은 지우지 않는다
  expect(useSession.getState().friendLists).toEqual(new Map([['b', drawn]]))
  useSession.setState(useSession.getInitialState())
  window.history.replaceState(null, '', '/')
})

test('주소의 화면 코드는 개발 중에만 읽고, 배포판은 늘 로딩에서 시작한다', () => {
  expect(resolveScreen('SCR-01', true)).toBe(HOME)
  expect(resolveScreen('SCR-11B', true)).toBe('685:17234')
  expect(resolveScreen('685:16968', true)).toBe('685:16968')
  expect(resolveScreen('SCR-99', true)).toBe(screenData.flow.start)
  expect(resolveScreen('SCR-01', false)).toBe(screenData.flow.start)
})

test('누를 수 있는 곳과 알림을 상태대로 그린다', () => {
  visit('/')
  act(() =>
    usePlay.setState({
      cur: HOME,
      hots: [{ index: 6, name: '음악', box: [910, 26, 120, 120], layer: '685:17051' }],
      music: false,
      toast: '이 화면은 아직 넣지 않았어요',
      toastOn: true,
    }),
  )
  expect(container.textContent).not.toContain('조금만 기다려요!')
  const button = container.querySelector<HTMLButtonElement>('button[data-hot="6"]')!
  expect(button.getAttribute('aria-label')).toBe('음악')
  expect(button.getAttribute('aria-pressed')).toBe('false')
  expect(button.dataset.layer).toBe('685:17051')
  expect(button.style.left).toBe('910px')
  expect(container.querySelector('[role="status"]')?.textContent).toBe('이 화면은 아직 넣지 않았어요')
})

test('이야기 무대는 화면 층 뒤에 깔고, WebGL을 못 쓰면 그림으로 보여 주도록 알린다', () => {
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)
  visit('/')
  const { stage, views } = vi.mocked(createEngine).mock.lastCall![0]
  expect(stage.querySelector('canvas')).toBeNull()
  const onError = vi.fn(() => usePlay.setState({ stage: null }))
  let behind = false
  onError.mockImplementationOnce(() => {
    behind = stage.querySelector('canvas')!.compareDocumentPosition(views) === Node.DOCUMENT_POSITION_FOLLOWING
    usePlay.setState({ stage: null })
  })
  act(() => usePlay.setState({ stage: { scene: { width: 1194, height: 834, layers: [] }, onError } }))
  expect(onError).toHaveBeenCalled()
  expect(behind).toBe(true)
  expect(stage.querySelector('canvas')).toBeNull()
})

const book = (id: string, title = id): ShelfBook => ({ id, title, date: '', cover: `https://covers.example/${id}.webp`, voiceId: null })
const deferred = <T,>() => {
  let resolve!: (value: T) => void
  let reject!: (reason?: unknown) => void
  const promise = new Promise<T>((ok, fail) => { resolve = ok; reject = fail })
  return { promise, resolve, reject }
}

test('아이가 없으면 예시 책을 쓰고, 아이가 있으면 서버 목록을 맞추며 팝업이 닫혀도 엔진과 상태를 유지한다', async () => {
  const fetchBooks = vi.spyOn(booksClient, 'books')
  const removeBook = vi.spyOn(booksClient, 'deleteBook')
  act(() => root.render(<MemoryRouter initialEntries={['/']}><App /></MemoryRouter>))
  expect(apps[0].setBooks).toHaveBeenLastCalledWith(BOOKS)
  expect(fetchBooks).not.toHaveBeenCalled()

  const first = deferred<ShelfBook[]>()
  fetchBooks.mockReturnValueOnce(first.promise)
  act(() => useSession.setState({ profile: { id: 'c1' } }))
  expect(apps).toHaveLength(2)
  expect(apps[1].setBooks).toHaveBeenLastCalledWith([])
  await act(async () => { first.resolve([book('b1'), book('b2')]) })
  expect(apps[1].setBooks).toHaveBeenLastCalledWith([book('b1'), book('b2')])

  act(() => usePlay.setState(({ vars }) => ({ cur: HOME, music: false, vars: { ...vars, [FRIEND_PICK]: 'toto' } })))
  const callsBeforePopup = fetchBooks.mock.calls.length
  act(() => vi.mocked(createEngine).mock.lastCall![0].onOpenParentGate())
  act(() => { window.dispatchEvent(new Event('online')) })
  expect(fetchBooks).toHaveBeenCalledTimes(callsBeforePopup)

  fetchBooks.mockResolvedValueOnce([book('b1')])
  await act(async () => {
    ;[...container.querySelectorAll('button')].find((b) => b.textContent?.includes('아이 모드로'))!.click()
  })
  expect(apps).toHaveLength(2)
  expect(apps[1].dispose).not.toHaveBeenCalled()
  expect(apps[1].setBooks).toHaveBeenLastCalledWith([book('b1')])
  expect(usePlay.getState()).toMatchObject({ cur: HOME, music: false })
  expect(usePlay.getState().vars[FRIEND_PICK]).toBe('toto')

  // 실패해도 마지막 목록을 유지한다
  fetchBooks.mockRejectedValueOnce(new Error('network'))
  await act(async () => { window.dispatchEvent(new Event('online')) })
  expect(apps[1].setBooks).toHaveBeenLastCalledWith([book('b1')])

  // 다른 화면에서 홈으로 돌아오면 다시 불러온다
  fetchBooks.mockResolvedValue([book('b1'), book('b3')])
  act(() => usePlay.setState({ cur: SHELF }))
  await act(async () => { usePlay.setState({ cur: HOME }) })
  expect(apps[1].setBooks).toHaveBeenLastCalledWith([book('b1'), book('b3')])
  expect(removeBook).not.toHaveBeenCalled()
})

test('책을 한 번도 못 받은 채 빈 책장에 가면 구름을 띄우고, 이어지면 책을 넣는다. 책이 정말 없으면 띄우지 않는다', async () => {
  vi.useFakeTimers()
  const fetchBooks = vi.spyOn(booksClient, 'books').mockRejectedValue(new ApiError('NETWORK_ERROR'))
  const go = (cur: string) => act(async () => { usePlay.setState({ cur }) })
  const pass = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms))
  const cloud = () => usePlay.getState().cloud
  try {
    act(() => root.render(<MemoryRouter initialEntries={['/']}><App /></MemoryRouter>))
    await act(async () => { useSession.setState({ profile: { id: 'c1' } }) })
    await go(HOME)
    expect(cloud()).toBe(null)
    await go(BARE_SHELF)
    expect(cloud()).toBe('lost')
    // 구름에서 홈으로 가면 구름도 걷힌다
    await go(HOME)
    expect(cloud()).toBe(null)
    await go(BARE_SHELF)
    fetchBooks.mockResolvedValue([book('b1')])
    // 다시 이어졌다는 소식이 먼저 와도 구름은 깬 뒤에 걷힌다
    await act(async () => { window.dispatchEvent(new Event('online')) })
    await pass(3000)
    expect(cloud()).toBe('awake')
    await pass(2500)
    expect(cloud()).toBe(null)
    expect(apps.at(-1)!.setBooks).toHaveBeenLastCalledWith([book('b1')])

    fetchBooks.mockResolvedValue([])
    await go(HOME)
    fetchBooks.mockRejectedValue(new ApiError('NETWORK_ERROR'))
    await go(BARE_SHELF)
    expect(cloud()).toBe(null)
  } finally {
    vi.useRealTimers()
  }
})

test('앞 아이의 늦은 응답은 바뀐 아이의 목록을 덮어쓰지 않는다', async () => {
  const first = deferred<ShelfBook[]>()
  const late = deferred<ShelfBook[]>()
  const next = deferred<ShelfBook[]>()
  vi.spyOn(booksClient, 'books')
    .mockReturnValueOnce(first.promise)
    .mockReturnValueOnce(late.promise)
    .mockReturnValueOnce(next.promise)
  useSession.setState({ profile: { id: 'c1' } })
  act(() => root.render(<MemoryRouter initialEntries={['/']}><App /></MemoryRouter>))
  await act(async () => { first.resolve([book('b1')]) })
  expect(apps[0].setBooks).toHaveBeenLastCalledWith([book('b1')])

  act(() => { window.dispatchEvent(new Event('online')) })
  act(() => useSession.setState({ profile: { id: 'c2' } }))
  expect(apps[1].setBooks).toHaveBeenLastCalledWith([])
  await act(async () => { late.resolve([book('b1'), book('b2')]) })
  expect(apps[1].setBooks).toHaveBeenLastCalledWith([])
  await act(async () => { next.resolve([book('b9')]) })
  expect(apps[1].setBooks).toHaveBeenLastCalledWith([book('b9')])
})

const kids = ['1', '2'].map((n) => ({ id: `00000000-0000-4000-8000-00000000000${n}`, nickname: `별${n}`, age: 5, filter_level: 'active_protection' }))
const answer = ({ agreed = true, children = kids }): typeof fetch => async (url) => Response.json(String(url).includes('/consents/')
    ? { agreed, version: agreed ? '2026-12' : null, latest_version: '2026-12' }
    : String(url).endsWith('/children') ? { children } : { stories: [] })
/** 로그인한 채 앱을 켠다. online이 false면 인터넷이 끊긴 채 켠다 */
async function launch({ agreed = true, children = kids, saved = '', cur = null as string | null, online = true } = {}) {
  const send = vi.fn<typeof fetch>(online ? answer({ agreed, children }) : async () => { throw new TypeError('offline') })
  vi.stubGlobal('fetch', send)
  vi.stubEnv('VITE_API_BASE_URL', 'http://localhost:8000')
  startSession('synthetic', '팀 테스트')
  if (saved) localStorage.setItem('dongkkubook.child', saved)
  usePlay.setState({ cur })
  await act(async () => root.render(<MemoryRouter initialEntries={['/']}><App /></MemoryRouter>))
  return { send, id: () => (useSession.getState().profile as { id: string } | null)?.id }
}

test.each([
  ['지난번에 고른 아이', { saved: kids[1].id }, kids[1].id],
  ['하나뿐인 아이', { children: [kids[0]] }, kids[0].id],
  ['여럿인데 고른 적이 없으면 아무도', {}, undefined],
  ['지난번 아이가 지워졌으면 아무도', { saved: 'gone' }, undefined],
  ['동의하지 않았으면 아무도', { agreed: false, saved: kids[1].id }, undefined],
  ['이야기를 하는 중이면 아무도', { saved: kids[1].id, cur: SHELF }, undefined],
])('앱을 켜면 이어서 고른다: %s', async (_, options, expected) => {
  const { id } = await launch(options)
  expect(id()).toBe(expected)
  endSession(sessionRevision())
  localStorage.clear()
})

test('켤 때 인터넷이 끊겨 있었으면 다시 연결될 때 아이를 고른다', async () => {
  const { send, id } = await launch({ children: [] })
  send.mockRejectedValueOnce(new TypeError('offline'))
  await act(async () => { window.dispatchEvent(new Event('online')) })
  expect(id()).toBeUndefined()
  send.mockImplementation(async (url) => Response.json(String(url).includes('/consents/')
    ? { agreed: true, version: '2026-12', latest_version: '2026-12' } : String(url).endsWith('/children') ? { children: [kids[0]] } : { stories: [] }))
  await act(async () => { window.dispatchEvent(new Event('online')) })
  expect(id()).toBe(kids[0].id)
  endSession(sessionRevision())
  localStorage.clear()
})

test('켤 때부터 끊겨 누구인지 모르면 예시 책 대신 구름을 띄우고, 이어지면 아이와 책을 함께 받는다', async () => {
  const { send, id } = await launch({ saved: kids[1].id, online: false, cur: HOME })
  vi.useFakeTimers()
  try {
    expect(usePlay.getState().cloud).toBe(null)
    expect(apps[0].setBooks).toHaveBeenLastCalledWith([])
    await act(async () => { usePlay.setState({ cur: BARE_SHELF }) })
    await act(() => vi.advanceTimersByTimeAsync(100))
    expect(usePlay.getState().cloud).toBe('lost')
    send.mockImplementation(answer({}))
    const fetchBooks = vi.spyOn(booksClient, 'books').mockResolvedValue([book('b1')])
    await act(() => vi.advanceTimersByTimeAsync(3000))
    // 책까지 받은 뒤에 깬다
    expect(usePlay.getState().cloud).toBe('awake')
    expect(fetchBooks).toHaveBeenCalledWith(kids[1].id, expect.anything())
    await act(() => vi.advanceTimersByTimeAsync(2500))
    expect(usePlay.getState().cloud).toBe(null)
    expect(id()).toBe(kids[1].id)
    expect(apps).toHaveLength(1)
    expect(apps[0].setBooks).toHaveBeenLastCalledWith([book('b1')])
  } finally {
    vi.useRealTimers()
    endSession(sessionRevision())
    localStorage.clear()
  }
})

test('로그아웃하고 다시 로그인한 뒤 누구인지 모르면 예시 책 대신 구름을 띄운다', async () => {
  const { send } = await launch({ cur: HOME })
  expect(apps[0].setBooks).toHaveBeenLastCalledWith(BOOKS)
  send.mockImplementation(async () => { throw new TypeError('offline') })
  await act(async () => { endSession(sessionRevision()); startSession('synthetic-next', '팀 테스트') })
  await act(async () => { usePlay.setState({ cur: BARE_SHELF }) })
  expect(apps.at(-1)!.setBooks).toHaveBeenLastCalledWith([])
  expect(usePlay.getState().cloud).toBe('lost')
  endSession(sessionRevision())
  localStorage.clear()
})

test('구름에서 홈으로 가는 사이에 책이 와도 책장으로 끌려가지 않고, 홈이 나올 때까지 구름이 덮고 있다', async () => {
  vi.useFakeTimers()
  const fetchBooks = vi.spyOn(booksClient, 'books').mockRejectedValue(new ApiError('NETWORK_ERROR'))
  try {
    useSession.setState({ profile: { id: 'c1' } })
    act(() => root.render(<MemoryRouter initialEntries={['/']}><App /></MemoryRouter>))
    await act(async () => { usePlay.setState({ cur: BARE_SHELF }) })
    expect(usePlay.getState().cloud).toBe('lost')
    const before = vi.mocked(apps[0].setBooks).mock.calls.length
    fetchBooks.mockResolvedValue([book('b1')])
    await act(async () => { usePlay.setState({ leaving: 'lost' }) })
    await act(() => vi.advanceTimersByTimeAsync(6000))
    expect([usePlay.getState().cloud, vi.mocked(apps[0].setBooks).mock.calls.length]).toEqual([null, before])
    expect([container.querySelector<HTMLElement>('.kid-cloud')!.hidden, container.querySelector<HTMLElement>('[data-testid=kid-stage]')!.hasAttribute('inert')]).toEqual([false, true])
  } finally {
    vi.useRealTimers()
  }
})

test('끊겼다 이어졌는데 고를 아이가 없으면 예시 책을 보인다', async () => {
  const { send, id } = await launch({ online: false, cur: HOME })
  expect(apps[0].setBooks).toHaveBeenLastCalledWith([])
  send.mockImplementation(answer({}))
  await act(async () => { window.dispatchEvent(new Event('online')) })
  expect(id()).toBeUndefined()
  expect(apps[0].setBooks).toHaveBeenLastCalledWith(BOOKS)
  endSession(sessionRevision())
  localStorage.clear()
})

test.each([['로딩', loadingScreen], ['시작', startScreen], ['홈', HOME]])('아이를 늦게 찾아도 보던 %s 화면이 그대로 남고, 부모가 아이를 바꾸거나 로그아웃하면 새로 연다', async (_, cur) => {
  const { send, id } = await launch({ children: [], cur })
  expect(apps).toHaveLength(1)
  send.mockImplementation(async (url) => Response.json(String(url).includes('/consents/')
    ? { agreed: true, version: '2026-12', latest_version: '2026-12' } : String(url).endsWith('/children') ? { children: [kids[0]] } : { stories: [] }))
  await act(async () => { window.dispatchEvent(new Event('online')) })
  expect(id()).toBe(kids[0].id)
  expect(apps).toHaveLength(1)
  expect(apps[0].dispose).not.toHaveBeenCalled()
  expect(usePlay.getState().cur).toBe(cur)
  // 책장은 찾은 아이의 것으로 바뀐다
  expect(apps[0].setBooks).toHaveBeenLastCalledWith([])

  await act(async () => useSession.setState({ profile: { id: kids[1].id } }))
  expect(apps).toHaveLength(2)
  expect(apps[0].dispose).toHaveBeenCalledOnce()
  act(() => { endSession(sessionRevision()) })
  expect(id()).toBeUndefined()
  expect(apps).toHaveLength(3)
  localStorage.clear()
})

test('늦게 찾은 아이로 놀다가 로그아웃하면 새로 연다', async () => {
  const { id } = await launch({ children: [kids[0]], cur: HOME })
  expect(id()).toBe(kids[0].id)
  expect(apps).toHaveLength(1)
  act(() => { endSession(sessionRevision()) })
  expect(apps).toHaveLength(2)
  localStorage.clear()
})
