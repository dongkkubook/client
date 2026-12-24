import {
  ImageBitmapLoader,
  LinearFilter,
  Mesh,
  MeshBasicMaterial,
  OrthographicCamera,
  PlaneGeometry,
  Scene,
  SRGBColorSpace,
  Texture,
  WebGLRenderer,
} from 'three'

export type StageLayer = {
  url: string
  /** PNG 왼쪽 위 기준 기준점(px) */
  pivotPx: [number, number]
  /** 장면 좌표(왼쪽 위 원점, y 아래)에서 기준점이 놓이는 위치 */
  position: [number, number]
  /** 장면 좌표에서 PNG 전체 높이. 너비는 PNG 비율을 따른다 */
  height: number
}

/** layers는 뒤 → 앞 순서 */
export type StageScene = { width: number; height: number; layers: StageLayer[] }

type LayerMesh = Mesh<PlaneGeometry, MeshBasicMaterial>
type LoadedScene = { scene: Scene; meshes: LayerMesh[]; width: number; height: number }

function createLayer({ pivotPx: [px, py], position: [x, y], height }: StageLayer, bitmap: ImageBitmap, order: number) {
  const { width: textureWidth, height: textureHeight } = bitmap
  const texture = new Texture(bitmap)
  texture.flipY = false
  texture.premultiplyAlpha = false
  texture.generateMipmaps = false
  texture.minFilter = LinearFilter
  texture.colorSpace = SRGBColorSpace
  texture.needsUpdate = true
  texture.onUpdate = () => bitmap.close()

  // 리깅 계약의 x=(u-px)/H, y=(py-v)/H로 기준점을 로컬 원점에 둔다
  const geometry = new PlaneGeometry(textureWidth / textureHeight, 1)
  geometry.translate((textureWidth / 2 - px) / textureHeight, (py - textureHeight / 2) / textureHeight, 0)
  const mesh = new Mesh(geometry, new MeshBasicMaterial({ map: texture, transparent: true, depthWrite: false }))
  mesh.scale.set(height, height, 1)
  mesh.position.set(x, -y, 0)
  mesh.renderOrder = order
  return mesh
}

function disposeMeshes(meshes: LayerMesh[]) {
  for (const { geometry, material } of meshes) {
    const bitmap = material.map?.image as ImageBitmap | undefined
    geometry.dispose()
    material.dispose()
    material.map?.dispose()
    // 화면 밖으로 잘려 업로드되지 않은 비트맵도 닫는다
    bitmap?.close()
  }
}

export function createStage(canvas: HTMLCanvasElement) {
  const context = canvas.getContext('webgl2')
  if (!context) throw new Error('WebGL2 is unavailable')

  const renderer = new WebGLRenderer({ canvas, context })
  const loader = new ImageBitmapLoader().setOptions({ imageOrientation: 'flipY', premultiplyAlpha: 'none' })
  const camera = new OrthographicCamera()
  let viewWidth = canvas.width
  let viewHeight = canvas.height
  let current: LoadedScene | undefined
  let loadId = 0
  let disposed = false

  function draw() {
    if (!current) return
    const { width, height } = current
    const aspect = viewWidth / viewHeight
    const halfWidth = Math.min(width, height * aspect) / 2
    const halfHeight = halfWidth / aspect
    camera.left = -halfWidth
    camera.right = halfWidth
    camera.top = halfHeight
    camera.bottom = -halfHeight
    camera.position.set(width / 2, -height / 2, 1)
    camera.updateProjectionMatrix()
    renderer.render(current.scene, camera)
  }

  function disposeScene() {
    loadId++
    if (!current) return
    disposeMeshes(current.meshes)
    current = undefined
    renderer.clear()
  }

  return {
    async loadScene(next: StageScene) {
      const id = ++loadId
      const results = await Promise.allSettled(next.layers.map(({ url }) => loader.loadAsync(url)))
      const bitmaps = results.flatMap((result) => (result.status === 'fulfilled' ? [result.value] : []))
      const failure = results.find((result): result is PromiseRejectedResult => result.status === 'rejected')
      if (id !== loadId || failure) {
        bitmaps.forEach((bitmap) => bitmap.close())
        throw id === loadId ? failure?.reason : new DOMException('Scene load was superseded', 'AbortError')
      }

      const meshes = next.layers.map((layer, i) => createLayer(layer, bitmaps[i], i))
      const scene = new Scene().add(...meshes)
      if (current) disposeMeshes(current.meshes)
      current = { scene, meshes, width: next.width, height: next.height }
      draw()
    },
    resize(width: number, height: number) {
      viewWidth = width
      viewHeight = height
      renderer.setSize(width, height, false)
      draw()
    },
    disposeScene,
    dispose() {
      if (disposed) return
      disposed = true
      disposeScene()
      renderer.dispose()
    },
  }
}
