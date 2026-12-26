import { act, StrictMode } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { MemoryRouter, useNavigate } from 'react-router-dom'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import App from '../../App'
import { kidData } from './data'
import { useSession } from '../../stores/session'
import { FRIEND_PICK, homeFriend } from './data/friendPicks'
import { createKidApp } from './kidApp'
import { resolveKidScreen } from './kidScreen'
import { freshKidState, useKid } from './kidStore'
import { startScreen } from './layers/screens/loading'
import { HOME } from './layers/screens/home'

vi.mock('./kidApp')

let container: HTMLDivElement
let root: Root
let apps: { open: ReturnType<typeof vi.fn>; hold: ReturnType<typeof vi.fn>; dispose: ReturnType<typeof vi.fn> }[]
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
  vi.mocked(createKidApp).mockImplementation(() => {
    const app = { open: vi.fn(), hold: vi.fn(), dispose: vi.fn() }
    apps.push(app)
    return app
  })
  useKid.setState({ ...freshKidState(), music: true })
  container = document.body.appendChild(document.createElement('div'))
  root = createRoot(container)
})
afterEach(() => {
  act(() => root.unmount())
  container.remove()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

test('/kid는 PaperShell 안에서 로딩부터 열고, StrictMode에서도 엔진 하나만 남기고 떠날 때 치운다', () => {
  visit('/kid')
  expect(apps).toHaveLength(2)
  expect(apps[0].dispose).toHaveBeenCalledOnce()
  expect(apps[1].open).toHaveBeenCalledExactlyOnceWith(kidData.flow.start)
  const { stage, views } = vi.mocked(createKidApp).mock.lastCall![0]
  expect(container.querySelector('[data-testid="paper-shell-content"]')?.firstElementChild).toBe(stage)
  expect(stage.contains(views)).toBe(true)
  expect(container.textContent).toContain('조금만 기다려요!')

  act(() => root.render(null))
  expect(apps[1].dispose).toHaveBeenCalledOnce()
})

test.each([
  ['로딩', null, kidData.flow.start],
  ['시작', startScreen, startScreen],
  ['홈', HOME, HOME],
] as const)('%s 화면에서 보호자 확인을 열고 아이 모드로 돌아오면 원래 화면을 연다', (_, current, expected) => {
  visit('/kid')
  act(() => useKid.setState({ cur: current }))
  act(() => vi.mocked(createKidApp).mock.lastCall![0].onOpenParentGate())
  expect(container.querySelector('[data-screen="W-18"]')).not.toBeNull()
  expect(apps[1].dispose).toHaveBeenCalledOnce()

  act(() => [...container.querySelectorAll('button')].find((button) => button.textContent?.includes('아이 모드로'))!.click())
  expect(container.querySelector('[data-screen="W-18"]')).toBeNull()
  expect(container.querySelector('[data-testid="kid-stage"]')).not.toBeNull()
  expect(apps.at(-1)!.open).toHaveBeenCalledExactlyOnceWith(expected)
})

test.each([startScreen, HOME])('브라우저 뒤로 가기로 자물쇠를 연 화면 %s에 복귀한다', screen => {
  function Back() {
    const navigate = useNavigate()
    return <button id="back" onClick={() => navigate(-1)} />
  }
  act(() => root.render(<MemoryRouter initialEntries={['/', '/kid']}><App /><Back /></MemoryRouter>))
  act(() => useKid.setState({ cur: screen }))
  act(() => vi.mocked(createKidApp).mock.lastCall![0].onOpenParentGate())
  expect(container.querySelector('[data-screen="W-18"]')).not.toBeNull()
  act(() => container.querySelector<HTMLButtonElement>('#back')!.click())
  expect(container.querySelector('[data-testid="kid-stage"]')).not.toBeNull()
  expect(apps.at(-1)!.open).toHaveBeenCalledExactlyOnceWith(screen)
})

test('태블릿을 세워 들거나 앱을 나가면 이야기를 멈추고, 돌아오면 이어 간다', () => {
  const hidden = vi.spyOn(document, 'hidden', 'get').mockReturnValue(false)
  visit('/kid')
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
  const make = vi.mocked(createKidApp).getMockImplementation()!
  vi.mocked(createKidApp).mockImplementation((options) => {
    useKid.setState(freshKidState())
    return make(options)
  })
  const friend = () => homeFriend(useKid.getState().vars).name
  const change = (id: string) => act(() => useSession.setState({ profile: { id } }))
  change('a')
  visit('/kid')
  act(() => useKid.setState(({ vars }) => ({ vars: { ...vars, [FRIEND_PICK]: 2 } })))
  expect(friend()).toBe('토토')
  // 같은 아이의 정보만 고치면 다시 열지 않는다
  const opened = apps.length
  change('a')
  expect(apps).toHaveLength(opened)
  change('b')
  expect(friend()).toBe('콩이')
  change('a')
  expect(friend()).toBe('토토')
  expect(apps.filter((app) => !app.dispose.mock.calls.length)).toHaveLength(1)
  act(() => useSession.setState(useSession.getInitialState()))
  expect(friend()).toBe('콩이')
})

test('첫 화면에 아이 모드 링크가 있다', () => {
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)
  visit('/')
  expect(container.querySelector('a[href="/kid"]')?.textContent).toBe('아이 모드')
})

test('주소의 화면 코드는 개발 중에만 읽고, 배포판은 늘 로딩에서 시작한다', () => {
  expect(resolveKidScreen('SCR-01', true)).toBe(HOME)
  expect(resolveKidScreen('SCR-11B', true)).toBe('685:17234')
  expect(resolveKidScreen('685:16968', true)).toBe('685:16968')
  expect(resolveKidScreen('SCR-99', true)).toBe(kidData.flow.start)
  expect(resolveKidScreen('SCR-01', false)).toBe(kidData.flow.start)
})

test('누를 수 있는 곳과 알림을 상태대로 그린다', () => {
  visit('/kid')
  act(() =>
    useKid.setState({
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
  visit('/kid')
  const { stage, views } = vi.mocked(createKidApp).mock.lastCall![0]
  expect(stage.querySelector('canvas')).toBeNull()
  const onError = vi.fn(() => useKid.setState({ stage: null }))
  let behind = false
  onError.mockImplementationOnce(() => {
    behind = stage.querySelector('canvas')!.compareDocumentPosition(views) === Node.DOCUMENT_POSITION_FOLLOWING
    useKid.setState({ stage: null })
  })
  act(() => useKid.setState({ stage: { scene: { width: 1194, height: 834, layers: [] }, onError } }))
  expect(onError).toHaveBeenCalled()
  expect(behind).toBe(true)
  expect(stage.querySelector('canvas')).toBeNull()
})
