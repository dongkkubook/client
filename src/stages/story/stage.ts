import {
  ImageBitmapLoader,
  LinearFilter,
  MathUtils,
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
  /** 동작이 이 레이어를 찾을 때 쓰는 이름 */
  name?: string
  /** PNG 왼쪽 위 기준 기준점(px) */
  pivotPx: [number, number]
  /** 기준점을 그림 크기의 비율로 적는다. 크기를 모르는 그림(아이 그림)에 쓰고, 있으면 pivotPx 대신 쓴다 */
  anchor?: [number, number]
  /** 장면 좌표(왼쪽 위 원점, y 아래)에서 기준점이 놓이는 위치 */
  position: [number, number]
  /** 장면 좌표에서 PNG 전체 높이. 너비는 PNG 비율을 따른다 */
  height: number
  /** 동작을 시작하기 전 투명도 0~1. 없으면 1 */
  opacity?: number
  /** 그림이 준비되면 필요한 층만 투명 영역을 판정할 수 있게 한다. 비트맵은 상하 반전 상태다. */
  onBitmap?: (bitmap: ImageBitmap) => void
}

/** position은 StageLayer와 같은 장면 좌표, rotation은 기준점을 축으로 시계 방향(도). scale은 height의 몇 배인지. scale·opacity를 빼면 그대로 둔다 */
export type LayerPose = { position: [number, number]; rotation: number; scale?: number; opacity?: number; /** scale에 더해 가로, 세로로 따로 늘인다. 가로가 음수면 뒤집힌다 */ stretch?: [number, number] }

/** center는 화면 가운데에 놓을 장면 좌표, zoom은 장면 전체를 볼 때의 몇 배로 다가가는지 */
export type StageCamera = { center: [number, number]; zoom: number }

export type StageMotion = {
  duration: number
  /** 0~duration(초) 시점에 움직이는 레이어의 자세를 이름별로 돌려준다 */
  poseAt: (seconds: number) => Record<string, LayerPose>
  /** 같은 시점에 카메라가 보는 곳. 없으면 장면 전체를 본다. 동작이 끝나면 마지막 곳을 계속 본다 */
  cameraAt?: (seconds: number) => StageCamera
}

/** layers는 뒤 → 앞 순서. layers의 position은 동작을 시작하기 전 모습이다 */
export type StageScene = { width: number; height: number; layers: StageLayer[]; motion?: StageMotion; /** 처음부터 동작의 0초 모습으로 그린다. 앞 장면에서 끊기지 않고 이어질 때 쓴다 */ primed?: boolean }

const frameMs = 1000 / 60

type LayerMesh = Mesh<PlaneGeometry, MeshBasicMaterial>
type LoadedScene = StageScene & { scene: Scene; meshes: LayerMesh[]; view?: StageCamera }

function createLayer({ pivotPx, anchor, position: [x, y], height, opacity = 1 }: StageLayer, bitmap: ImageBitmap, order: number) {
  const { width: textureWidth, height: textureHeight } = bitmap
  const [px, py] = anchor ? [anchor[0] * textureWidth, anchor[1] * textureHeight] : pivotPx
  const texture = new Texture(bitmap)
  texture.flipY = false
  texture.premultiplyAlpha = false
  texture.generateMipmaps = false
  texture.minFilter = LinearFilter
  texture.colorSpace = SRGBColorSpace
  texture.needsUpdate = true

  // 리깅 계약의 x=(u-px)/H, y=(py-v)/H로 기준점을 로컬 원점에 둔다
  const geometry = new PlaneGeometry(textureWidth / textureHeight, 1)
  geometry.translate((textureWidth / 2 - px) / textureHeight, (py - textureHeight / 2) / textureHeight, 0)
  const mesh = new Mesh(geometry, new MeshBasicMaterial({ map: texture, transparent: true, depthWrite: false, opacity }))
  mesh.scale.set(height, height, 1)
  mesh.position.set(x, -y, 0)
  mesh.renderOrder = order
  return mesh
}

// shortcut: 연결이 끊겼다 돌아오면 다시 올리려고 원본을 장면이 바뀔 때까지 들고 있다(샘플 약 20MiB). 서버 그림을 받을 때 압축 파일만 보관하는 방식으로 바꾼다
function disposeMeshes(meshes: LayerMesh[]) {
  for (const { geometry, material } of meshes) {
    const bitmap = material.map?.image as ImageBitmap | undefined
    geometry.dispose()
    material.dispose()
    material.map?.dispose()
    bitmap?.close()
  }
}

/** clear면 바탕을 비워 뒤의 화면이 비친다 */
export function createStage(canvas: HTMLCanvasElement, { clear = false } = {}) {
  // 그림 가장자리가 이미 부드러워 다듬기가 필요 없고, 켜 두면 나중에 그림자 지도를 넣을 때 갤럭시 탭의 GPU 부담이 크게 뛴다
  const context = canvas.getContext('webgl2', { antialias: false })
  if (!context) throw new Error('WebGL2 is unavailable')

  const renderer = new WebGLRenderer({ canvas, context })
  if (clear) renderer.setClearColor(0x000000, 0)
  const loader = new ImageBitmapLoader().setOptions({ imageOrientation: 'flipY', premultiplyAlpha: 'none' })
  const camera = new OrthographicCamera()
  let viewWidth = canvas.width
  let viewHeight = canvas.height
  let current: LoadedScene | undefined
  let loadId = 0
  let disposed = false
  let abortAction: ((reason: DOMException) => void) | undefined
  let loop: ((time: number) => void) | undefined
  let paused = false
  // 재개 뒤 첫 프레임이 멈춘 시간을 더하지 않도록 바깥에 둔다
  let last: number | undefined

  function stopAction() {
    if (!abortAction) return
    renderer.setAnimationLoop(null)
    loop = undefined
    abortAction(new DOMException('Action was interrupted', 'AbortError'))
    abortAction = undefined
  }

  function draw() {
    if (!current) return
    const { width, height, view = { center: [width / 2, height / 2], zoom: 1 } } = current
    const aspect = viewWidth / viewHeight
    const halfWidth = Math.min(width, height * aspect) / 2 / view.zoom
    const halfHeight = halfWidth / aspect
    camera.left = -halfWidth
    camera.right = halfWidth
    camera.top = halfHeight
    camera.bottom = -halfHeight
    camera.position.set(view.center[0], -view.center[1], 1)
    camera.updateProjectionMatrix()
    renderer.render(current.scene, camera)
  }

  /** 층과 카메라를 동작의 그 시점 모습으로 옮긴다 */
  function pose(loaded: LoadedScene, seconds: number) {
    const { motion, layers, meshes } = loaded
    const poses = motion?.poseAt(seconds) ?? {}
    loaded.view = motion?.cameraAt?.(seconds)
    layers.forEach(({ name, height }, i) => {
      const at = name === undefined ? undefined : poses[name]
      if (!at) return
      meshes[i].position.set(at.position[0], -at.position[1], 0)
      meshes[i].rotation.z = -MathUtils.degToRad(at.rotation)
      if (at.scale !== undefined || at.stretch) {
        const [wide, tall] = at.stretch ?? [1, 1]
        meshes[i].scale.set(height * (at.scale ?? 1) * wide, height * (at.scale ?? 1) * tall, 1)
      }
      if (at.opacity !== undefined) meshes[i].material.opacity = at.opacity
    })
  }

  // three.js가 같은 신호를 먼저 받아 다시 준비한 뒤에 그리도록 렌더러를 만든 다음 등록한다
  canvas.addEventListener('webglcontextrestored', draw)

  /** 연결이 끊긴 동안 그린 것은 보이지 않으므로, 돌아와 위의 draw가 다시 그린 뒤에 부른다 */
  const whenShown = (done: () => void) => {
    if (context.isContextLost()) canvas.addEventListener('webglcontextrestored', done, { once: true })
    else done()
  }

  function disposeScene() {
    loadId++
    stopAction()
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

      next.layers.forEach((layer, i) => layer.onBitmap?.(bitmaps[i]))
      const meshes = next.layers.map((layer, i) => createLayer(layer, bitmaps[i], i))
      const scene = new Scene().add(...meshes)
      stopAction()
      if (current) disposeMeshes(current.meshes)
      current = { ...next, scene, meshes }
      if (next.primed) pose(current, 0)
      draw()
      await new Promise<void>(whenShown)
      if (id !== loadId) throw new DOMException('Scene load was superseded', 'AbortError')
    },
    playAction() {
      stopAction()
      if (!current?.motion) return Promise.resolve()
      const playing = current
      const { motion } = current
      return new Promise<void>((resolve, reject) => {
        abortAction = reject
        let elapsed = 0
        let next = -Infinity
        last = undefined
        loop = (time) => {
          // 고주사율 화면에서도 평균 초당 60장만 그린다. rAF 시각 반올림은 1ms 봐준다
          if (time < next - 1) return
          // 한 장 넘게 늦으면 지금부터, 일찍 오면 지금 기준으로 잡아 60Hz 근처에서 빠뜨리지 않는다
          next = (time - next >= frameMs ? time : Math.min(next, time)) + frameMs
          // 앱을 나갔다 돌아온 긴 공백은 건너뛰고 멈춘 곳부터 잇는다
          if (last !== undefined) elapsed += Math.min(time - last, 100) / 1000
          last = time
          const done = elapsed >= motion.duration
          const seconds = done ? motion.duration : elapsed
          pose(playing, seconds)
          draw()
          if (!done) return
          renderer.setAnimationLoop(null)
          loop = undefined
          whenShown(() => {
            // 기다리는 동안 중단됐으면 이미 거부됐고, abortAction은 새 동작의 것일 수 있다
            if (abortAction === reject) abortAction = undefined
            resolve()
          })
        }
        if (!paused) renderer.setAnimationLoop(loop)
      })
    },
    pauseLoop() {
      paused = true
      renderer.setAnimationLoop(null)
    },
    resumeLoop() {
      if (!paused) return
      paused = false
      if (!loop) return
      last = undefined
      renderer.setAnimationLoop(loop)
    },
    resize(width: number, height: number) {
      viewWidth = width
      viewHeight = height
      renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5))
      renderer.setSize(width, height, false)
      draw()
    },
    disposeScene,
    dispose() {
      if (disposed) return
      disposed = true
      canvas.removeEventListener('webglcontextrestored', draw)
      disposeScene()
      renderer.dispose()
      // 연결이 쌓이면 브라우저가 가장 오래된 홈의 연결을 끊는다. 화면에 남은 캔버스는 개발 모드(StrictMode)에서 곧바로 다시 쓴다
      if (!canvas.isConnected) renderer.forceContextLoss()
    },
  }
}
