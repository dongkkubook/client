import type { StageScene } from '../stage'

export const sampleScene: StageScene = {
  width: 1194,
  height: 834,
  layers: [
    { url: '/assets/samples/background.png', pivotPx: [0, 0], position: [0, 0], height: 834 },
    // 공룡 기준점은 발이고, position은 고래 등의 탑승점이다
    { url: '/assets/samples/dinosaur.png', pivotPx: [219, 441], position: [705.5, 418.5], height: 229 },
    // 고래 기준점은 아래쪽 가운데다
    { url: '/assets/samples/whale.png', pivotPx: [402.5, 420], position: [545, 626.8], height: 266.5 },
    { url: '/assets/samples/waves.png', pivotPx: [0, 0], position: [150, 560], height: 274 },
  ],
}
