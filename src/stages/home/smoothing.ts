// 홈의 가장자리 다듬기. 브라우저에 맡기면(antialias) 그림자 지도에 다녀올 때마다 갤럭시 탭의 GPU 부담이 크게 뛰어,
// 화면과 따로 둔 그림판에서 다듬은 뒤 완성본만 화면에 옮긴다.
import { type Camera, Mesh, MeshBasicMaterial, NoBlending, OrthographicCamera, PlaneGeometry, type Scene, Vector4, WebGLRenderTarget, type WebGLRenderer } from 'three'

export function createSmoothing(renderer: WebGLRenderer) {
  const sheet = new WebGLRenderTarget(1, 1, { samples: 4, resolveDepthBuffer: false, storeMultisampledDepthBuffer: false })
  // NoBlending: 투명한 곳도 섞지 않고 그대로 옮긴다
  const copy = new Mesh(new PlaneGeometry(2, 2), new MeshBasicMaterial({ map: sheet.texture, blending: NoBlending, depthTest: false }))
  const front = new OrthographicCamera(-1, 1, 1, -1, 0, 1)
  const view = new Vector4()

  return {
    render(scene: Scene, camera: Camera) {
      // 캔버스 크기는 버림, 그리는 영역은 반올림이라 1픽셀 다를 수 있다. 영역에 맞춰야 옮길 때 흐려지지 않는다
      renderer.getCurrentViewport(view)
      sheet.setSize(view.z, view.w)
      renderer.setRenderTarget(sheet)
      renderer.render(scene, camera)
      renderer.setRenderTarget(null)
      renderer.render(copy, front)
    },
    dispose() {
      sheet.dispose()
      copy.geometry.dispose()
      copy.material.dispose()
    },
  }
}
