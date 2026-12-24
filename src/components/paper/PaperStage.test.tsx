import { act, StrictMode } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import App from '../../App'
import { createStage } from '../../stage-engine/stage'

vi.mock('../../stage-engine/stage')

let host: HTMLDivElement
let root: Root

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
  const stage = { loadScene: vi.fn(), resize: vi.fn(), disposeScene: vi.fn() }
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

  act(() => root.render(<StrictMode><App /></StrictMode>))

  const canvas = host.querySelector('canvas')
  expect(host.querySelectorAll('canvas')).toHaveLength(1)
  expect(createStage).toHaveBeenLastCalledWith(canvas)
  expect(stage.loadScene).toHaveBeenCalledTimes(2)
  expect(observe).toHaveBeenLastCalledWith(canvas?.parentElement)
  expect(disconnect).toHaveBeenCalledTimes(1)
  expect(stage.disposeScene).toHaveBeenCalledTimes(1)
  expect(stage.resize).not.toHaveBeenCalled()

  width.mockReturnValue(640)
  onResize()
  expect(stage.resize).toHaveBeenCalledExactlyOnceWith(640, 360)

  act(() => root.render(null))
  expect(host.querySelector('canvas')).toBeNull()
  expect(disconnect).toHaveBeenCalledTimes(2)
  expect(stage.disposeScene).toHaveBeenCalledTimes(2)
})

test('WebGL2 초기화 실패 시 기존 앱 내용과 무대 오류 안내가 보인다', () => {
  vi.mocked(createStage).mockImplementationOnce(() => { throw new Error('WebGL2 is unavailable') })

  act(() => root.render(<App />))

  expect(host.querySelector('h1')?.textContent).toBe('동꾸북')
  expect(host.textContent).toContain('아이의 그림과 목소리로 만드는 동화책')
  expect(host.querySelector('[role="status"]')?.textContent).toBe('이 브라우저에서 동화 무대를 열 수 없어요.')
})
