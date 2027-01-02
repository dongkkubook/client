// 종이 인형 무대: 화면 층에 놓인 인물의 그림을 받아 투명한 three.js 무대에서 움직인다. 카메라가 다가가면 뒤의 종이 무대(DOM)도 같은 만큼 옮긴다.
// 준비하지 못하면 층의 그림이 그대로 보인다.
import { mix, part, spring } from '../math'
import { lengthOf, poseAt, type Move, type Standing } from './moves'
import { createStage, type LayerPose, type StageCamera, type StageScene } from './stage'

export const [WIDTH, HEIGHT] = [1194, 834]

/** 무대에 설 그림 하나. foot은 발끝의 높이, w·h는 처음 크기 */
export type Doll = { name: string; url: string; foot: number; w: number; h: number; flip?: boolean; was: Standing; now: Standing; move?: Move; /** 이만큼(초) 기다렸다가 움직인다 */ wait?: number; /** 새 무대면 이때(초) 누워 있다가 일어선다 */ rise?: number }
export type Act = {
  dolls: Doll[]
  /** 카메라가 다가갈 인물과 배율 */
  look?: { name: string; zoom: number }
}

/** 카메라가 옮겨 가는 시간(초) */
const PAN = 0.9
/** 다음 줄이 올 때까지 이만큼(초) 숨을 쉰다 */
const HOLD = 90
const WHOLE: StageCamera = { center: [WIDTH / 2, HEIGHT / 2], zoom: 1 }
/** 발밑 그늘의 높이와, 인물의 폭에 견준 폭 */
const SHADE = { h: 30, wide: 0.86 }
/** 가운데가 짙고 둘레로 옅어지는 그늘 */
function shadeImage() {
  const canvas = Object.assign(document.createElement('canvas'), { width: 256, height: 48 })
  const pen = canvas.getContext('2d')!
  pen.scale(1, 48 / 256)
  const light = pen.createRadialGradient(128, 128, 0, 128, 128, 128)
  light.addColorStop(0, 'rgb(62 44 28 / .5)')
  light.addColorStop(1, 'rgb(62 44 28 / 0)')
  pen.fillStyle = light
  pen.fillRect(0, 0, 256, 256)
  return canvas.toDataURL()
}
const smooth = (k: number) => k * k * (3 - 2 * k)
const between = (from: number, to: number, x: number) => Math.max(from, Math.min(to, x))

/** 무대 밖이 보이지 않게 가운데를 잡는다 */
const cameraOn = (x: number, zoom: number): StageCamera => {
  const [wide, tall] = [WIDTH / 2 / zoom, HEIGHT / 2 / zoom]
  return { zoom, center: [between(wide, WIDTH - wide, mix(WIDTH / 2, x, 0.6)), between(tall, HEIGHT - tall, 450)] }
}

export function createDolls() {
  const canvas = document.createElement('canvas')
  canvas.className = 'kid-dolls'
  Object.assign(canvas.style, { position: 'absolute', left: '0', top: '0', width: `${WIDTH}px`, height: `${HEIGHT}px`, pointerEvents: 'none' })
  const stage = createStage(canvas, { clear: true })
  stage.resize(WIDTH, HEIGHT)
  const shade = shadeImage()
  let eye = WHOLE
  let back: HTMLElement[] = []
  const follow = (view: StageCamera) => {
    eye = view
    const [x, y] = [WIDTH / 2 - view.center[0] * view.zoom, HEIGHT / 2 - view.center[1] * view.zoom]
    for (const el of back) Object.assign(el.style, { transformOrigin: '0 0', translate: `${x}px ${y}px`, scale: String(view.zoom) })
  }

  return {
    canvas,
    /** 카메라를 따라 함께 옮길 뒤의 무대. 새 화면이면 카메라를 처음 자리로 돌린다 */
    backdrop(next: HTMLElement[], fresh: boolean) {
      back = next
      follow(fresh ? WHOLE : eye)
    },
    /** 인물을 세우고 움직인다. 첫 모습을 그리면 끝난다 */
    async play({ dolls, look }: Act) {
      if (!dolls.length) {
        stage.disposeScene()
        return follow(WHOLE)
      }
      const from = eye
      const target = look && dolls.find(({ name }) => name === look.name)
      const to = target ? cameraOn(target.now.gone ? target.was.x : target.now.x, look.zoom) : WHOLE
      const poses = (seconds: number): Record<string, LayerPose> => Object.fromEntries(dolls.flatMap((doll, i) => {
        const { x, lift, turn, spin, size, wide, tall, seen } = poseAt(seconds, { ...doll, breath: i * 1.7 })
        const half = (doll.h * size) / 2
        const up = doll.rise === undefined ? 1 : Math.max(0.02, spring(part(seconds, doll.rise + i * 0.14, 0.7)))
        const shown = doll.rise === undefined || seconds > doll.rise + i * 0.14 ? 1 : 0
        const [sin, cos] = [Math.sin((spin * Math.PI) / 180), Math.cos((spin * Math.PI) / 180)]
        // 가운데를 축으로 돈 것을 발끝의 자리로 바꾼다
        const pose: LayerPose = { position: [x - half * sin, doll.foot + lift - half * (1 - cos)], rotation: turn + spin, scale: size, stretch: [doll.flip ? -wide : wide, tall * up], opacity: seen * shown }
        // 높이 뜰수록 그늘이 작고 옅다
        const high = between(0, 1, -lift / 240)
        const shadow: LayerPose = { position: [x, doll.foot - 2], rotation: 0, stretch: [((doll.w * SHADE.wide) / (SHADE.h * (256 / 48))) * size * (1 - high * 0.45), 1 - high * 0.3], opacity: seen * shown * (1 - high * 0.6) }
        return [[`doll-${i}`, pose], [`shade-${i}`, shadow]]
      }))
      const first = poses(0)
      const scene: StageScene = {
        width: WIDTH,
        height: HEIGHT,
        primed: true,
        layers: dolls.flatMap(({ url, h }, i) => [
          { url: shade, name: `shade-${i}`, pivotPx: [0, 0] as [number, number], anchor: [0.5, 0.5] as [number, number], height: SHADE.h, position: first[`shade-${i}`].position },
          { url, name: `doll-${i}`, pivotPx: [0, 0] as [number, number], anchor: [0.5, 1] as [number, number], height: h, position: first[`doll-${i}`].position },
        ]),
        motion: {
          duration: HOLD + Math.max(0, ...dolls.map(({ move, wait = 0 }) => (move ? lengthOf(move) + wait : 0))),
          poseAt: poses,
          cameraAt: (seconds) => {
            const k = smooth(part(seconds, 0, PAN))
            const view = { zoom: mix(from.zoom, to.zoom, k), center: [mix(from.center[0], to.center[0], k), mix(from.center[1], to.center[1], k)] as [number, number] }
            if (view.zoom !== eye.zoom || view.center[0] !== eye.center[0]) follow(view)
            return view
          },
        },
      }
      await stage.loadScene(scene)
      // 다음 줄이 오면 끊기는 것이 보통이다
      stage.playAction().catch(() => {})
    },
    hold(on: boolean) {
      if (on) stage.pauseLoop()
      else stage.resumeLoop()
    },
    dispose() {
      stage.dispose()
      canvas.remove()
    },
  }
}
export type Dolls = ReturnType<typeof createDolls>
