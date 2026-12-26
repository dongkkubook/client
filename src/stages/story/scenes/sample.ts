import { crossing } from '../crossing'
import type { StageScene } from '../stage'

const WHALE = 'whale'
const DINOSAUR = 'dinosaur'

// 녹화를 보고 조정할 값. 단계 시간 합이 전체 길이(5.5초)다.
// bob과 tilt를 더 키우면 고래 바닥이 물결 위로 드러날 수 있다
const motion = crossing({
  carrier: WHALE,
  rider: DINOSAUR,
  appear: 0.8,
  jump: 0.9,
  settle: 0.3,
  cross: 2.8,
  dismount: 0.7,
  hiddenY: 856.8,
  restY: 626.8,
  x: [338, 605],
  seat: [128.4, -166.6],
  riderStart: [140, 470],
  riderEnd: [895, 470],
  jumpHeight: 90,
  dismountHeight: 60,
  dip: 10,
  bob: 15,
  tilt: 4,
})
const start = motion.poseAt(0)

export const sampleScene: StageScene = {
  width: 1194,
  height: 834,
  layers: [
    { url: '/assets/samples/background.png', pivotPx: [0, 0], position: [0, 0], height: 834 },
    // 공룡 기준점은 발이고, position은 동작 전 왼쪽 강둑 대기 위치다
    { url: '/assets/samples/dinosaur.png', name: DINOSAUR, pivotPx: [219, 441], position: start[DINOSAUR].position, height: 183.2 },
    // 고래 기준점은 아래쪽 가운데이고, position은 동작 전 물속 위치다
    { url: '/assets/samples/whale.png', name: WHALE, pivotPx: [402.5, 420], position: start[WHALE].position, height: 213.2 },
    { url: '/assets/samples/waves.png', pivotPx: [0, 0], position: [150, 560], height: 274 },
  ],
  motion,
}
