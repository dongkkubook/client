import type { StageScene } from './stage'

// 무대 시험만 쓰는 작은 장면이다. 그림은 시험에서 가짜로 불러오므로 파일이 없어도 된다.
// 이름이 있는 두 층(small, wide)은 시작 자세가 position과 같다
export const testScene: StageScene = {
  width: 1194,
  height: 834,
  layers: [
    { url: '/test/back.png', pivotPx: [0, 0], position: [0, 0], height: 834 },
    { url: '/test/small.png', name: 'small', pivotPx: [219, 441], position: [140, 470], height: 183.2 },
    { url: '/test/wide.png', name: 'wide', pivotPx: [402.5, 420], position: [338, 856.8], height: 213.2 },
    { url: '/test/front.png', pivotPx: [0, 0], position: [150, 560], height: 274 },
  ],
  motion: {
    duration: 1,
    poseAt: (seconds) => ({
      small: { position: [140 + 100 * seconds, 470], rotation: 0 },
      wide: { position: [338, 856.8 - 230 * seconds], rotation: 0 },
    }),
  },
}
