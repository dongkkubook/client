import { OrthographicCamera, Scene, WebGLRenderer } from 'three'

export function createStage(canvas: HTMLCanvasElement) {
  const context = canvas.getContext('webgl2')
  if (!context) throw new Error('WebGL2 is unavailable')

  const renderer = new WebGLRenderer({ canvas, context })
  const camera = new OrthographicCamera(-1, 1, 1, -1)
  camera.position.z = 1
  let scene: Scene | undefined

  return {
    loadScene() {
      scene = new Scene()
      renderer.render(scene, camera)
    },
    resize(width: number, height: number) {
      const aspect = width / height
      camera.left = -aspect
      camera.right = aspect
      camera.updateProjectionMatrix()
      renderer.setSize(width, height, false)
      if (scene) renderer.render(scene, camera)
    },
    disposeScene() {
      scene = undefined
      renderer.dispose()
    },
  }
}
