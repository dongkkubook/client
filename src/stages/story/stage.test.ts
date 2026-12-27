import {
  LinearFilter,
  SRGBColorSpace,
  Vector3,
  type Mesh,
  type MeshBasicMaterial,
  type OrthographicCamera,
  type PlaneGeometry,
  type Scene,
} from 'three'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { sampleScene } from './scenes/sample'
import { createStage, type LayerPose, type StageScene } from './stage'

type Loop = (time: number) => void

const mocks = vi.hoisted(() => ({
  render: vi.fn(),
  setAnimationLoop: vi.fn<(loop: Loop | null) => void>(),
  setSize: vi.fn(),
  setPixelRatio: vi.fn(),
  clear: vi.fn(),
  dispose: vi.fn(),
  forceContextLoss: vi.fn(),
  setOptions: vi.fn(),
  load: vi.fn<(url: string) => Promise<ImageBitmap>>(),
}))

vi.mock('three', async (importOriginal) => {
  const three = await importOriginal<typeof import('three')>()
  class WebGLRenderer {
    render = mocks.render
    setAnimationLoop = mocks.setAnimationLoop
    setSize = mocks.setSize
    setPixelRatio = mocks.setPixelRatio
    clear = mocks.clear
    dispose = mocks.dispose
    forceContextLoss = mocks.forceContextLoss
  }
  class ImageBitmapLoader {
    setOptions(options: ImageBitmapOptions) {
      mocks.setOptions(options)
      return this
    }

    loadAsync(url: string) {
      return mocks.load(url)
    }
  }
  return { ...three, WebGLRenderer, ImageBitmapLoader }
})

type Layer = Mesh<PlaneGeometry, MeshBasicMaterial>
type Bitmap = ImageBitmap & { close: ReturnType<typeof vi.fn> }
type Size = [number, number]

const sizes: Record<string, Size> = {
  '/assets/samples/background.png': [1194, 834],
  '/assets/samples/dinosaur.png': [438, 470],
  '/assets/samples/whale.png': [805, 440],
  '/assets/samples/waves.png': [1044, 290],
}
let canvas: HTMLCanvasElement
let lost: boolean
let bitmaps: Bitmap[]

function bitmap(url: string) {
  const [width, height] = sizes[url]
  const created = { width, height, close: vi.fn() } as unknown as Bitmap
  bitmaps.push(created)
  return created
}

function gate() {
  let open = () => {}
  const promise = new Promise<void>((resolve) => { open = resolve })
  return { promise, open }
}

function lastRender() {
  const [scene, camera] = mocks.render.mock.lastCall as [Scene, OrthographicCamera]
  scene.updateMatrixWorld()
  camera.updateMatrixWorld()
  return { scene, camera, layers: scene.children as Layer[] }
}

function bounds(layer: Layer) {
  layer.geometry.computeBoundingBox()
  return layer.geometry.boundingBox!
}

function toScreen(layer: Layer, camera: OrthographicCamera, [width, height]: Size, x: number, y: number): Size {
  const point = new Vector3(x, y, 0).applyMatrix4(layer.matrixWorld).project(camera)
  return [(point.x + 1) / 2 * width, (1 - point.y) / 2 * height]
}

function expectNear(actual: Size, expected: Size) {
  expect(actual[0]).toBeCloseTo(expected[0])
  expect(actual[1]).toBeCloseTo(expected[1])
}

function expectCover(size: Size, fill: 'width' | 'height') {
  const { camera, layers: [background] } = lastRender()
  const { min, max } = bounds(background)
  const [left, top] = toScreen(background, camera, size, min.x, max.y)
  const [right, bottom] = toScreen(background, camera, size, max.x, min.y)
  expect((left + right) / 2).toBeCloseTo(size[0] / 2)
  expect((top + bottom) / 2).toBeCloseTo(size[1] / 2)
  expect((right - left) / (bottom - top)).toBeCloseTo(1194 / 834)
  if (fill === 'width') {
    expectNear([left, right], [0, size[0]])
    expect(top).toBeLessThan(0)
    expect(bottom).toBeGreaterThan(size[1])
  } else {
    expectNear([top, bottom], [0, size[1]])
    expect(left).toBeLessThan(0)
    expect(right).toBeGreaterThan(size[0])
  }
}

beforeEach(() => {
  lost = false
  canvas = Object.assign(new EventTarget(), { getContext: () => ({ isContextLost: () => lost }), width: 300, height: 150 }) as unknown as HTMLCanvasElement
  bitmaps = []
  mocks.load.mockImplementation(async (url) => bitmap(url))
})

afterEach(() => {
  vi.clearAllMocks()
  vi.unstubAllGlobals()
})

test('브라우저의 가장자리 다듬기를 끄고 연다', () => {
  const getContext = vi.spyOn(canvas, 'getContext')
  createStage(canvas)
  expect(getContext).toHaveBeenCalledWith('webgl2', { antialias: false })
})

test('레이어마다 기준점과 PNG 모서리가 장면 좌표에 놓이고 뒤에서 앞 순서로 그려진다', async () => {
  const stage = createStage(canvas)
  const size: Size = [1194, 834]
  stage.resize(...size)
  await stage.loadScene(sampleScene)

  expect(mocks.setOptions).toHaveBeenCalledWith({ imageOrientation: 'flipY', premultiplyAlpha: 'none' })
  expect(mocks.load.mock.calls.map(([url]) => url)).toEqual(sampleScene.layers.map(({ url }) => url))
  const { camera, layers } = lastRender()
  expect(layers.map((layer) => layer.material.map?.image)).toEqual(bitmaps)
  layers.slice(1).forEach((layer, i) => expect(layer.renderOrder).toBeGreaterThan(layers[i].renderOrder))

  sampleScene.layers.forEach(({ url, pivotPx: [px, py], position: [x, y], height }, i) => {
    const layer = layers[i]
    const [width, textureHeight] = sizes[url]
    const scale = height / textureHeight
    const { min, max } = bounds(layer)
    expectNear(toScreen(layer, camera, size, 0, 0), [x, y])
    expectNear(toScreen(layer, camera, size, min.x, max.y), [x - px * scale, y - py * scale])
    expectNear(toScreen(layer, camera, size, max.x, min.y), [x + (width - px) * scale, y + (textureHeight - py) * scale])

    const { position, uv } = layer.geometry.attributes
    for (let v = 0; v < position.count; v++) {
      expect(uv.getX(v)).toBeCloseTo((position.getX(v) - min.x) / (max.x - min.x))
      expect(uv.getY(v)).toBeCloseTo((position.getY(v) - min.y) / (max.y - min.y))
    }

    const texture = layer.material.map!
    expect(layer.material).toMatchObject({ transparent: true, depthWrite: false })
    expect(texture).toMatchObject({
      flipY: false,
      premultiplyAlpha: false,
      generateMipmaps: false,
      minFilter: LinearFilter,
      colorSpace: SRGBColorSpace,
    })
    // 연결이 끊겼다 돌아오면 다시 올려야 하므로 올린 뒤에도 원본을 닫지 않는다
    texture.onUpdate?.(texture)
    expect(bitmaps[i].close).not.toHaveBeenCalled()
  })
})

test('넓거나 좁은 화면에서도 장면 가운데를 기준으로 넘치는 쪽만 잘라 빈 여백이 없다', async () => {
  const stage = createStage(canvas)
  stage.resize(500, 500)
  const loading = stage.loadScene(sampleScene)
  stage.resize(2000, 1000)
  expect(mocks.render).not.toHaveBeenCalled()
  await loading

  expectCover([2000, 1000], 'width')
  stage.resize(800, 1000)
  expect(mocks.setSize).toHaveBeenLastCalledWith(800, 1000, false)
  expectCover([800, 1000], 'height')
})

test('그림 하나가 실패하면 거부하고 받은 비트맵을 모두 닫으며 이전 장면을 유지한다', async () => {
  const stage = createStage(canvas)
  await stage.loadScene(sampleScene)
  const before = lastRender()
  const disposed = vi.fn()
  before.layers.forEach((layer) => layer.material.map?.addEventListener('dispose', disposed))
  const error = new Error('whale.png 404')
  const late = gate()
  bitmaps = []
  mocks.load.mockImplementation(async (url) => {
    if (url.endsWith('whale.png')) throw error
    await late.promise
    return bitmap(url)
  })

  const loading = stage.loadScene(sampleScene)
  late.open()
  await expect(loading).rejects.toBe(error)

  expect(bitmaps).toHaveLength(3)
  bitmaps.forEach((created) => expect(created.close).toHaveBeenCalledOnce())
  expect(mocks.render).toHaveBeenCalledOnce()
  expect(disposed).not.toHaveBeenCalled()
  stage.resize(800, 600)
  expect(lastRender().scene).toBe(before.scene)
})

test.each(['disposeScene', 'dispose', 'loadScene'] as const)('불러오는 중 %s를 부르면 늦은 결과를 버리고 AbortError로 거부한다', async (method) => {
  const stage = createStage(canvas)
  const late = gate()
  mocks.load.mockImplementation(async (url) => {
    await late.promise
    return bitmap(url)
  })
  const nextScene = { ...sampleScene, layers: sampleScene.layers.slice(0, 1) }

  const loading = stage.loadScene(sampleScene)
  const next = method === 'loadScene' ? stage.loadScene(nextScene) : stage[method]()
  late.open()
  await expect(loading).rejects.toBeInstanceOf(DOMException)
  await expect(loading).rejects.toMatchObject({ name: 'AbortError' })
  await next

  const count = sampleScene.layers.length
  bitmaps.slice(0, count).forEach((created) => expect(created.close).toHaveBeenCalledOnce())
  if (method === 'loadScene') {
    expect(mocks.render).toHaveBeenCalledOnce()
    expect(lastRender().layers.map((layer) => layer.material.map?.image)).toEqual(bitmaps.slice(count))
  } else {
    expect(mocks.render).not.toHaveBeenCalled()
  }
})

test('disposeScene은 장면 자원만 해제해 다시 불러올 수 있고 dispose는 렌더러까지 한 번만 해제한다', async () => {
  const stage = createStage(canvas)
  await stage.loadScene(sampleScene)
  const { layers } = lastRender()
  const disposed = vi.fn()
  layers.forEach((layer) => {
    layer.geometry.addEventListener('dispose', disposed)
    layer.material.addEventListener('dispose', disposed)
    layer.material.map?.addEventListener('dispose', disposed)
  })

  stage.disposeScene()
  expect(disposed).toHaveBeenCalledTimes(layers.length * 3)
  bitmaps.forEach((created) => expect(created.close).toHaveBeenCalled())
  expect(mocks.clear).toHaveBeenCalledOnce()
  expect(mocks.dispose).not.toHaveBeenCalled()
  stage.resize(800, 600)
  expect(mocks.render).toHaveBeenCalledOnce()

  await stage.loadScene(sampleScene)
  expect(mocks.render).toHaveBeenCalledTimes(2)
  stage.dispose()
  stage.dispose()
  expect(mocks.clear).toHaveBeenCalledTimes(2)
  expect(mocks.dispose).toHaveBeenCalledOnce()
})

test('dispose는 화면에서 사라진 캔버스의 그래픽 연결만 끊는다', () => {
  createStage(Object.assign(canvas, { isConnected: true })).dispose()
  expect(mocks.forceContextLoss).not.toHaveBeenCalled()

  const stage = createStage(Object.assign(canvas, { isConnected: false }))
  stage.dispose()
  stage.dispose()
  expect(mocks.forceContextLoss).toHaveBeenCalledOnce()
})

test('그래픽 연결이 돌아오면 현재 장면을 다시 그리고 해제한 뒤에는 반응하지 않는다', async () => {
  const stage = createStage(canvas)
  const restore = () => canvas.dispatchEvent(new Event('webglcontextrestored'))
  restore()
  expect(mocks.render).not.toHaveBeenCalled()

  await stage.loadScene(sampleScene)
  const { scene } = lastRender()
  restore()
  expect(mocks.render).toHaveBeenCalledTimes(2)
  expect(lastRender().scene).toBe(scene)

  const remove = vi.spyOn(canvas, 'removeEventListener')
  stage.dispose()
  expect(remove).toHaveBeenCalledWith('webglcontextrestored', expect.any(Function))
  restore()
  expect(mocks.render).toHaveBeenCalledTimes(2)
})

function actionScene(duration = 2) {
  const poseAt = vi.fn((s: number): Record<string, LayerPose> => ({
    whale: { position: [100 + s * 10, 200 + s * 20], rotation: s * 30 },
    ghost: { position: [0, 0], rotation: 90 },
  }))
  const scene: StageScene = {
    width: 1194,
    height: 834,
    layers: [
      { url: '/assets/samples/background.png', pivotPx: [0, 0], position: [10, 20], height: 834 },
      { url: '/assets/samples/whale.png', name: 'whale', pivotPx: [0, 0], position: [100, 200], height: 440 },
    ],
    motion: { duration, poseAt },
  }
  return { scene, poseAt }
}

function tick(time: number) {
  const [loop] = mocks.setAnimationLoop.mock.lastCall as [Loop]
  loop(time)
}

function loops() {
  return mocks.setAnimationLoop.mock.calls.filter(([loop]) => loop)
}

function expectPose(s: number) {
  const [background, whale] = lastRender().layers
  expect(background.position.toArray()).toEqual([10, -20, 0])
  expect(whale.position.x).toBeCloseTo(100 + s * 10)
  expect(whale.position.y).toBeCloseTo(-(200 + s * 20))
  expect(whale.rotation.z).toBeCloseTo(-s * 30 * Math.PI / 180)
}

test('동작은 첫 프레임 0초부터 이름이 같은 레이어에 자세를 적용하고 끝 자세를 그린 뒤 멈춘다', async () => {
  const stage = createStage(canvas)
  const { scene, poseAt } = actionScene()
  await stage.loadScene(scene)
  expectPose(0)
  const playing = stage.playAction()

  tick(1000)
  expectPose(0)
  tick(1050)
  expectPose(0.05)
  for (let time = 1150; mocks.setAnimationLoop.mock.lastCall?.[0] && time < 5000; time += 100) tick(time)
  await playing

  expect(poseAt).toHaveBeenLastCalledWith(2)
  expectPose(2)
  expect(mocks.setAnimationLoop).toHaveBeenLastCalledWith(null)
  expect(mocks.render).toHaveBeenCalledTimes(poseAt.mock.calls.length + 1)
})

test('자세의 크기와 투명도를 적용하고, 빼면 앞 모습을 그대로 둔다', async () => {
  const stage = createStage(canvas)
  const size: Size = [1194, 834]
  const { scene } = actionScene(0.1)
  scene.layers[1].opacity = 0.25
  const pose = { position: [100, 200] as Size, rotation: 0 }
  scene.motion!.poseAt = (s) => ({ whale: s ? pose : { ...pose, scale: 2, opacity: 0.5 } })
  stage.resize(...size)
  await stage.loadScene(scene)
  const [background, whale] = lastRender().layers
  expect([background.material.opacity, whale.material.opacity]).toEqual([1, 0.25])

  void stage.playAction()
  for (const time of [0, 100]) {
    tick(time)
    const { camera } = lastRender()
    const { min, max } = bounds(whale)
    expectNear(toScreen(whale, camera, size, min.x, max.y), [100, 200])
    expectNear(toScreen(whale, camera, size, max.x, min.y), [100 + 805 * 2, 200 + 440 * 2])
    expect(whale.material.opacity).toBe(0.5)
  }
})

test('카메라는 동작을 따라 다가가고, 끝난 뒤 크기가 바뀌어도 마지막 곳을 보며, 새 장면은 다시 전체를 본다', async () => {
  const stage = createStage(canvas)
  const { scene } = actionScene(0.1)
  scene.motion!.cameraAt = (s) => ({ center: [597 + s * 1000, 417], zoom: 1 + s * 20 })
  // 화면의 가운데와 왼쪽 위에 놓이는 장면 좌표
  const seen = () => {
    const { camera } = lastRender()
    const point = (x: number, y: number) => new Vector3(x, y, 0).unproject(camera)
    return [point(0, 0), point(-1, 1)].flatMap(({ x, y }) => [Math.round(x) + 0, Math.round(-y) + 0])
  }
  stage.resize(1194, 834)
  await stage.loadScene(scene)
  expect(seen()).toEqual([597, 417, 0, 0])
  const playing = stage.playAction()
  tick(0)
  expect(seen()).toEqual([597, 417, 0, 0])
  tick(100)
  await playing
  const end = [697, 417, 697 - 597 / 3, 417 - 417 / 3]
  expect(seen()).toEqual(end)
  stage.resize(597, 417)
  expect(seen()).toEqual(end)

  await stage.loadScene(sampleScene)
  expect(seen()).toEqual([597, 417, 0, 0])
})

function restoreContext() {
  lost = false
  canvas.dispatchEvent(new Event('webglcontextrestored'))
}

test('연결이 끊긴 동안 준비된 장면은 돌아와 그린 뒤에 한 번만 준비를 알린다', async () => {
  const stage = createStage(canvas)
  const rendersAtReady: number[] = []
  lost = true
  const loading = stage.loadScene(sampleScene).then(() => { rendersAtReady.push(mocks.render.mock.calls.length) })
  await vi.waitFor(() => expect(mocks.render).toHaveBeenCalledOnce())
  await new Promise((resolve) => setTimeout(resolve))
  expect(rendersAtReady).toEqual([])

  restoreContext()
  await loading
  lost = true
  restoreContext()
  await new Promise((resolve) => setTimeout(resolve))
  expect(rendersAtReady).toEqual([2])
})

test('연결이 끊긴 채 동작 시간이 다 지나면 돌아와 끝 자세를 그린 뒤에 끝난다', async () => {
  const stage = createStage(canvas)
  await stage.loadScene(actionScene(0.1).scene)
  const ended = vi.fn()
  const playing = stage.playAction().then(ended)
  tick(0)
  lost = true
  tick(100)
  expect(mocks.setAnimationLoop).toHaveBeenLastCalledWith(null)
  await new Promise((resolve) => setTimeout(resolve))
  expect(ended).not.toHaveBeenCalled()

  const drawn = mocks.render.mock.calls.length
  restoreContext()
  await playing
  expect(mocks.render).toHaveBeenCalledTimes(drawn + 1)
  expectPose(0.1)
})

test.each(['loadScene', 'disposeScene', 'dispose'] as const)('연결이 끊겨 기다리는 준비와 끝은 %s를 부르면 AbortError로 버린다', async (method) => {
  const interrupt = (stage: ReturnType<typeof createStage>) => {
    if (method === 'loadScene') stage.loadScene(sampleScene).catch(() => {})
    else stage[method]()
  }
  const waitingReady = createStage(canvas)
  lost = true
  const loading = waitingReady.loadScene(sampleScene)
  await vi.waitFor(() => expect(mocks.render).toHaveBeenCalledOnce())
  interrupt(waitingReady)
  restoreContext()
  await expect(loading).rejects.toMatchObject({ name: 'AbortError' })

  const waitingEnd = createStage(canvas)
  await waitingEnd.loadScene(actionScene(0.1).scene)
  const playing = waitingEnd.playAction()
  tick(0)
  lost = true
  tick(100)
  interrupt(waitingEnd)
  await expect(playing).rejects.toMatchObject({ name: 'AbortError' })
})

test('긴 공백 뒤에는 멈춘 곳부터 잇고 재생 중 크기를 바꿔도 현재 자세를 그린다', async () => {
  const stage = createStage(canvas)
  const { scene, poseAt } = actionScene()
  await stage.loadScene(scene)
  void stage.playAction()

  tick(0)
  tick(500)
  tick(60_000)
  expect(poseAt.mock.calls.map(([s]) => s)).toEqual([0, 0.1, 0.2])
  stage.resize(800, 600)
  expectPose(0.2)
})

test.each(['loadScene', 'disposeScene', 'dispose', 'playAction'] as const)('재생 중 %s를 부르면 루프를 멈추고 AbortError로 거부한다', async (method) => {
  const stage = createStage(canvas)
  const { scene, poseAt } = actionScene()
  await stage.loadScene(scene)
  const playing = stage.playAction()
  tick(0)
  tick(100)

  if (method === 'loadScene') await stage.loadScene(actionScene().scene)
  else void stage[method]()
  await expect(playing).rejects.toBeInstanceOf(DOMException)
  await expect(playing).rejects.toMatchObject({ name: 'AbortError' })
  expect(mocks.setAnimationLoop).toHaveBeenCalledWith(null)

  if (method === 'playAction') {
    tick(5000)
    expect(poseAt).toHaveBeenLastCalledWith(0)
  }
})

test('장면 불러오기가 실패하면 이전 장면의 재생이 이어진다', async () => {
  const stage = createStage(canvas)
  const { scene, poseAt } = actionScene(0.1)
  await stage.loadScene(scene)
  const playing = stage.playAction()
  tick(0)

  mocks.load.mockRejectedValue(new Error('404'))
  await expect(stage.loadScene(scene)).rejects.toThrow('404')
  tick(100)

  await expect(playing).resolves.toBeUndefined()
  expect(poseAt).toHaveBeenLastCalledWith(0.1)
})

test.each([
  ['장면이 없으면', undefined],
  ['motion이 없으면', { ...actionScene().scene, motion: undefined }],
])('%s 재생하지 않고 바로 끝난다', async (_, scene) => {
  const stage = createStage(canvas)
  if (scene) await stage.loadScene(scene)
  await expect(stage.playAction()).resolves.toBeUndefined()
  expect(mocks.setAnimationLoop).not.toHaveBeenCalled()
})

test('멈춘 동안 그리지 않고 재개 뒤 첫 프레임은 멈출 때 자세에서 이어진다', async () => {
  const stage = createStage(canvas)
  const { scene } = actionScene()
  await stage.loadScene(scene)
  void stage.playAction()
  tick(0)
  tick(50)

  stage.pauseLoop()
  stage.pauseLoop()
  expect(mocks.setAnimationLoop).toHaveBeenLastCalledWith(null)
  const renders = mocks.render.mock.calls.length
  stage.resize(800, 600)
  expectPose(0.05)
  expect(mocks.render).toHaveBeenCalledTimes(renders + 1)

  stage.resumeLoop()
  stage.resumeLoop()
  tick(10_000)
  expectPose(0.05)
  tick(10_050)
  expectPose(0.1)
  expect(loops()).toHaveLength(2)
})

test('재생 중인 동작이 없으면 재개해도 루프를 켜지 않는다', async () => {
  const stage = createStage(canvas)
  await stage.loadScene(actionScene().scene)
  stage.resumeLoop()
  stage.pauseLoop()
  stage.resumeLoop()
  expect(loops()).toHaveLength(0)
})

test('멈춘 채 장면을 불러오고 재생하면 첫 모습만 그리고 기다렸다가 재개하면 0초부터 재생한다', async () => {
  const stage = createStage(canvas)
  const { scene, poseAt } = actionScene(0.1)
  stage.pauseLoop()
  await stage.loadScene(scene)
  expect(mocks.render).toHaveBeenCalledOnce()
  expectPose(0)

  const playing = stage.playAction()
  expect(loops()).toHaveLength(0)
  expect(poseAt).not.toHaveBeenCalled()

  stage.resumeLoop()
  tick(5000)
  expect(poseAt).toHaveBeenLastCalledWith(0)
  tick(5100)
  await expect(playing).resolves.toBeUndefined()
  expectPose(0.1)
})

test.each(['loadScene', 'disposeScene', 'dispose', 'playAction'] as const)('멈춘 동안 %s를 부르면 AbortError로 거부하고 멈춘 상태를 유지한다', async (method) => {
  const stage = createStage(canvas)
  const { scene, poseAt } = actionScene()
  await stage.loadScene(scene)
  const playing = stage.playAction()
  tick(0)
  stage.pauseLoop()

  if (method === 'loadScene') await stage.loadScene(actionScene().scene)
  else void stage[method]()
  await expect(playing).rejects.toMatchObject({ name: 'AbortError' })
  expect(mocks.setAnimationLoop).toHaveBeenLastCalledWith(null)
  if (method === 'loadScene') void stage.playAction()
  expect(loops()).toHaveLength(1)

  if (method === 'playAction') {
    stage.resumeLoop()
    tick(5000)
    expect(poseAt).toHaveBeenLastCalledWith(0)
  }
})

test.each([[1, 1], [1.25, 1.25], [2, 1.5], [3, 1.5]])('기기 배율 %s에서 렌더러 배율은 %s이고 크기는 CSS 크기를 쓴다', (dpr, expected) => {
  vi.stubGlobal('devicePixelRatio', dpr)
  const stage = createStage(canvas)
  stage.resize(800, 600)
  expect(mocks.setPixelRatio).toHaveBeenLastCalledWith(expected)
  expect(mocks.setSize).toHaveBeenLastCalledWith(800, 600, false)
})

test.each([
  ['60Hz', 1000 / 60, false, 62, 62],
  ['1ms로 반올림한 60Hz', 1000 / 60, true, 62, 62],
  ['16.5ms 간격', 16.5, false, 63, 63],
  ['90Hz', 1000 / 90, false, 62, 93],
  ['120Hz', 1000 / 120, false, 62, 123],
])('%s에서도 평균 초당 60장 이하로 그리고 동작 길이는 같다', async (_, interval, round, draws, callbacks) => {
  const stage = createStage(canvas)
  const { scene, poseAt } = actionScene(1.01)
  await stage.loadScene(scene)
  const renders = mocks.render.mock.calls.length
  const playing = stage.playAction()

  let count = 0
  let time = 0
  while (mocks.setAnimationLoop.mock.lastCall?.[0]) {
    time = round ? Math.round(count * interval) : count * interval
    tick(time)
    count++
  }
  await playing

  expect(mocks.render.mock.calls.length - renders).toBe(draws)
  expect(count).toBe(callbacks)
  expect(time).toBeGreaterThanOrEqual(1010)
  expect(time).toBeLessThan(1010 + 1000 / 60)
  expect(poseAt).toHaveBeenLastCalledWith(1.01)
  expectPose(1.01)
})

test('120Hz에서 긴 공백 뒤에도 두 번에 한 번만 그린다', async () => {
  const stage = createStage(canvas)
  await stage.loadScene(actionScene().scene)
  const renders = mocks.render.mock.calls.length
  void stage.playAction()
  for (const time of [0, 8, 60_000, 60_008, 60_017, 60_025, 60_033]) tick(time)
  expect(mocks.render.mock.calls.length - renders).toBe(4)
})
