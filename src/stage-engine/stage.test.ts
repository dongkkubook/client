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
import { createStage } from './stage'

const mocks = vi.hoisted(() => ({
  render: vi.fn(),
  setSize: vi.fn(),
  clear: vi.fn(),
  dispose: vi.fn(),
  setOptions: vi.fn(),
  load: vi.fn<(url: string) => Promise<ImageBitmap>>(),
}))

vi.mock('three', async (importOriginal) => {
  const three = await importOriginal<typeof import('three')>()
  class WebGLRenderer {
    render = mocks.render
    setSize = mocks.setSize
    clear = mocks.clear
    dispose = mocks.dispose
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
const canvas = { getContext: () => ({}), width: 300, height: 150 } as unknown as HTMLCanvasElement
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
  bitmaps = []
  mocks.load.mockImplementation(async (url) => bitmap(url))
})

afterEach(() => {
  vi.clearAllMocks()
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
    expect(bitmaps[i].close).not.toHaveBeenCalled()
    texture.onUpdate?.(texture)
    expect(bitmaps[i].close).toHaveBeenCalledOnce()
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
