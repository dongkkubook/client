import { act, StrictMode } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import App from '../../App'
import { sampleScene } from '../../stage-engine/scenes/sample'
import { createStage, type StageScene } from '../../stage-engine/stage'
import PaperStage from './PaperStage'

vi.mock('../../stage-engine/stage')

let host: HTMLDivElement
let root: Root

const makeStage = () => ({
  loadScene: vi.fn(() => Promise.resolve()),
  playAction: vi.fn(() => Promise.resolve()),
  resize: vi.fn(),
  pauseLoop: vi.fn(),
  resumeLoop: vi.fn(),
  disposeScene: vi.fn(),
  dispose: vi.fn(),
})

const stubResizeObserver = () => {
  vi.stubGlobal('ResizeObserver', class {
    observe = vi.fn()
    disconnect = vi.fn()
  })
}

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
})

afterEach(() => {
  act(() => root.unmount())
  host.remove()
  vi.restoreAllMocks()
  vi.resetAllMocks()
  vi.unstubAllGlobals()
})

test('무대는 StrictMode에서도 캔버스 하나에 연결되고 크기 변경과 해제를 전달한다', () => {
  const stage = makeStage()
  const observe = vi.fn()
  const disconnect = vi.fn()
  let onResize = () => {}
  class TestResizeObserver {
    constructor(callback: () => void) {
      onResize = callback
    }

    observe = observe
    disconnect = disconnect
  }
  vi.stubGlobal('ResizeObserver', TestResizeObserver)
  vi.mocked(createStage).mockReturnValue(stage)
  const width = vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(0)
  vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(360)

  act(() => root.render(<StrictMode><MemoryRouter><App /></MemoryRouter></StrictMode>))

  const canvas = host.querySelector('canvas')
  expect(host.querySelectorAll('canvas')).toHaveLength(1)
  expect(createStage).toHaveBeenLastCalledWith(canvas)
  expect(stage.loadScene).toHaveBeenCalledTimes(2)
  expect(stage.loadScene).toHaveBeenLastCalledWith(sampleScene)
  expect(observe).toHaveBeenLastCalledWith(canvas?.parentElement)
  expect(disconnect).toHaveBeenCalledTimes(1)
  expect(stage.dispose).toHaveBeenCalledTimes(1)
  expect(stage.resize).not.toHaveBeenCalled()

  width.mockReturnValue(640)
  onResize()
  expect(stage.resize).toHaveBeenCalledExactlyOnceWith(640, 360)

  act(() => root.render(null))
  expect(host.querySelector('canvas')).toBeNull()
  expect(disconnect).toHaveBeenCalledTimes(2)
  expect(stage.dispose).toHaveBeenCalledTimes(2)
})

test('WebGL2 초기화 실패 시 기존 앱 내용과 무대 오류 안내가 보인다', () => {
  vi.mocked(createStage).mockImplementationOnce(() => { throw new Error('WebGL2 is unavailable') })

  act(() => root.render(<MemoryRouter><App /></MemoryRouter>))

  expect(host.querySelector('h1')?.textContent).toBe('동꾸북')
  expect(host.textContent).toContain('아이의 그림과 목소리로 만드는 동화책')
  expect(host.querySelector('[role="status"]')?.textContent).toBe('이 브라우저에서 동화 무대를 열 수 없어요.')
})

test('장면 불러오기가 실패하면 안내를 보이고 새 장면을 불러오면 지운다', async () => {
  stubResizeObserver()
  const stage = makeStage()
  stage.loadScene.mockRejectedValueOnce(new Error('load failed'))
  vi.mocked(createStage).mockReturnValue(stage)
  const next: StageScene = { ...sampleScene }

  await act(async () => root.render(<PaperStage scene={sampleScene} />))
  expect(host.querySelector('[role="status"]')?.textContent).toBe('그림을 불러오지 못했어요.')
  expect(stage.playAction).not.toHaveBeenCalled()

  await act(async () => root.render(<PaperStage scene={next} />))
  expect(host.querySelector('[role="status"]')).toBeNull()
})

test('언마운트하거나 장면을 바꾼 뒤 늦게 도착한 거부는 무시한다', async () => {
  stubResizeObserver()
  const stage = makeStage()
  const rejects: ((reason: unknown) => void)[] = []
  stage.loadScene.mockImplementation(() => new Promise<void>((_, reject) => { rejects.push(reject) }))
  vi.mocked(createStage).mockReturnValue(stage)
  const next: StageScene = { ...sampleScene }

  act(() => root.render(<PaperStage scene={sampleScene} />))
  act(() => root.render(<PaperStage scene={next} />))
  await act(async () => rejects[0](new DOMException('aborted', 'AbortError')))
  expect(host.querySelector('[role="status"]')).toBeNull()

  act(() => root.render(null))
  await act(async () => rejects[1](new Error('late')))
  expect(host.querySelector('[role="status"]')).toBeNull()
})

test('장면이 준비되면 동작을 한 번 재생하고 중단돼도 안내를 보이지 않는다', async () => {
  stubResizeObserver()
  const stage = makeStage()
  stage.playAction.mockRejectedValue(new DOMException('aborted', 'AbortError'))
  vi.mocked(createStage).mockReturnValue(stage)

  await act(async () => root.render(<PaperStage scene={sampleScene} />))
  expect(stage.playAction).toHaveBeenCalledOnce()
  expect(host.querySelector('[role="status"]')).toBeNull()
})

test('준비됨과 재생 끝을 차례로 한 번씩 알리고, 알림 함수가 바뀌면 최신 함수로 보낸다', async () => {
  stubResizeObserver()
  const stage = makeStage()
  let finish = () => {}
  stage.playAction.mockImplementation(() => new Promise<void>((resolve) => { finish = resolve }))
  vi.mocked(createStage).mockReturnValue(stage)
  const onReady = vi.fn()
  const oldEnd = vi.fn()
  const onEnd = vi.fn()
  const onError = vi.fn()

  await act(async () => root.render(<PaperStage scene={sampleScene} onReady={onReady} onEnd={oldEnd} onError={onError} />))
  expect(onReady).toHaveBeenCalledOnce()
  expect(oldEnd).not.toHaveBeenCalled()

  await act(async () => root.render(<PaperStage scene={sampleScene} onReady={onReady} onEnd={onEnd} onError={onError} />))
  expect(stage.loadScene).toHaveBeenCalledOnce()
  await act(async () => finish())
  expect(onEnd).toHaveBeenCalledOnce()
  expect(oldEnd).not.toHaveBeenCalled()
  expect(onReady).toHaveBeenCalledOnce()
  expect(onError).not.toHaveBeenCalled()
})

test('그림을 못 불러오거나 무대를 열 수 없으면 실패만 알린다', async () => {
  stubResizeObserver()
  const stage = makeStage()
  stage.loadScene.mockRejectedValueOnce(new Error('load failed'))
  vi.mocked(createStage).mockReturnValueOnce(stage)
  const onReady = vi.fn()
  const onEnd = vi.fn()
  const onError = vi.fn()
  const view = <PaperStage scene={sampleScene} onReady={onReady} onEnd={onEnd} onError={onError} />

  await act(async () => root.render(view))
  expect(onError).toHaveBeenCalledOnce()

  act(() => root.render(null))
  vi.mocked(createStage).mockImplementationOnce(() => { throw new Error('WebGL2 is unavailable') })
  await act(async () => root.render(view))
  expect(onError).toHaveBeenCalledTimes(2)
  expect(onReady).not.toHaveBeenCalled()
  expect(onEnd).not.toHaveBeenCalled()
})

test('장면을 바꾸거나 언마운트하면 이전 장면의 알림은 오지 않는다', async () => {
  stubResizeObserver()
  const stage = makeStage()
  type Pending = { resolve: () => void; reject: (reason: unknown) => void }
  const loads: Pending[] = []
  const plays: Pending[] = []
  const pending = (list: Pending[]) => () => new Promise<void>((resolve, reject) => { list.push({ resolve, reject }) })
  stage.loadScene.mockImplementation(pending(loads))
  stage.playAction.mockImplementation(pending(plays))
  vi.mocked(createStage).mockReturnValue(stage)
  const onReady = vi.fn()
  const onEnd = vi.fn()
  const onError = vi.fn()
  const show = (scene: StageScene) => root.render(<PaperStage scene={scene} onReady={onReady} onEnd={onEnd} onError={onError} />)

  act(() => show(sampleScene))
  await act(async () => loads[0].resolve())
  expect(onReady).toHaveBeenCalledOnce()

  // 새 그림을 받는 동안에는 이전 장면이 계속 재생되다가 끝날 수 있다
  act(() => show({ ...sampleScene }))
  await act(async () => plays[0].resolve())
  act(() => show({ ...sampleScene }))
  await act(async () => loads[1].resolve())
  act(() => root.render(null))
  await act(async () => loads[2].reject(new Error('late')))

  expect(onReady).toHaveBeenCalledOnce()
  expect(onEnd).not.toHaveBeenCalled()
  expect(onError).not.toHaveBeenCalled()
})

test('언마운트하거나 장면을 바꾼 뒤 늦게 준비되면 재생하지 않는다', async () => {
  stubResizeObserver()
  const stage = makeStage()
  const resolves: (() => void)[] = []
  stage.loadScene.mockImplementation(() => new Promise<void>((resolve) => { resolves.push(resolve) }))
  vi.mocked(createStage).mockReturnValue(stage)

  act(() => root.render(<PaperStage scene={sampleScene} />))
  act(() => root.render(<PaperStage scene={{ ...sampleScene }} />))
  await act(async () => resolves[0]())
  act(() => root.render(null))
  await act(async () => resolves[1]())
  expect(stage.playAction).not.toHaveBeenCalled()
})

test('장면을 바꾸면 무대를 다시 만들지 않고 장면만 다시 불러온다', () => {
  stubResizeObserver()
  const stage = makeStage()
  vi.mocked(createStage).mockReturnValue(stage)
  const next: StageScene = { ...sampleScene }

  act(() => root.render(<PaperStage scene={sampleScene} />))
  act(() => root.render(<PaperStage scene={next} />))

  expect(createStage).toHaveBeenCalledTimes(1)
  expect(stage.loadScene).toHaveBeenCalledTimes(2)
  expect(stage.loadScene).toHaveBeenLastCalledWith(next)
  expect(stage.dispose).not.toHaveBeenCalled()
})

test('처음부터 멈춘 상태면 장면을 불러오기 전에 루프를 멈춘다', () => {
  stubResizeObserver()
  const stage = makeStage()
  vi.mocked(createStage).mockReturnValue(stage)

  act(() => root.render(<PaperStage scene={sampleScene} paused />))

  expect(stage.pauseLoop).toHaveBeenCalledOnce()
  expect(stage.pauseLoop.mock.invocationCallOrder[0]).toBeLessThan(stage.loadScene.mock.invocationCallOrder[0])
})

test('paused가 바뀌면 무대와 장면은 그대로 두고 멈춤·재개만 전달한다', () => {
  stubResizeObserver()
  const stage = makeStage()
  vi.mocked(createStage).mockReturnValue(stage)

  act(() => root.render(<PaperStage scene={sampleScene} />))
  stage.pauseLoop.mockClear()
  stage.resumeLoop.mockClear()

  act(() => root.render(<PaperStage scene={sampleScene} paused />))
  expect(stage.pauseLoop).toHaveBeenCalledOnce()
  expect(stage.resumeLoop).not.toHaveBeenCalled()

  act(() => root.render(<PaperStage scene={sampleScene} paused={false} />))
  expect(stage.pauseLoop).toHaveBeenCalledOnce()
  expect(stage.resumeLoop).toHaveBeenCalledOnce()

  expect(createStage).toHaveBeenCalledTimes(1)
  expect(stage.loadScene).toHaveBeenCalledTimes(1)
  expect(stage.dispose).not.toHaveBeenCalled()
})
