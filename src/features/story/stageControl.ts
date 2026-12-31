// 이야기의 사건, 질문, 말하기(SCR-47, 46, 05), 구름과 장면 꾸미기(SCR-06, SCR-07): 배경과 주인공은 stages/story가 그리고, 그 위의 버튼과 글은 층으로 얹는다.
// 첫 장면을 보는 동안 뒤에서 멈춘 채 준비해 두므로, 넘어갈 때 같은 그림에서 이어서 움직인다.
import type { StageProps } from '../../stages/story/StoryStage'
import { brokenBridge } from '../../stages/story/scenes/brokenBridge'
import { createRiver, type River } from '../../stages/story/scenes/river'
import { createClouds, type Clouds, type CloudStep } from '../minigames/clouds'
import { cloudStepOf, RIVER } from './cloudScreens'
import { BOARD } from './guest'
import { YES } from './heardSign'
import { isPhoto } from './photoPick'
import { MIC } from './talk'
import type { Layer, ScreenDef } from '../../screen-player/types'
import { LAYER_BASE } from '../../figma/assets'
import type { View } from '../../screen-player/view'
import { STORY_STARTS } from './storyOpen'

/** 이 시간(ms) 안에 준비하지 못하면 Figma 그림으로 보여 준다 */
const PREPARE_TIMEOUT = 9000
/** 다리가 무너진 뒤에 친구가 말한다(ms) */
export const TALK_DELAY = 1950
/** 다리가 무너진 강가 배경. 이 그림이 있는 화면을 무대로 바꾼다 */
const BROKEN = 'p8c63801ab7'
/** 장면 위에 얹은 화면(나가기 확인, 멈춤)의 id 끝 */
const OVER = /-(leave|rest)$/
export const isOver = (id: string) => OVER.test(id)
export const sceneOf = (id: string) => id.replace(OVER, '')

const isRiver = ({ layers }: ScreenDef) => layers[0]?.k === RIVER
const isStaged = (def: ScreenDef) => def.layers[0]?.k === BROKEN || isRiver(def)
/** 다리가 이미 무너진 뒤의 화면: 질문과 말하기, 들은 말 확인, 사진으로 고르기 */
const isAfter = ({ layers }: ScreenDef) => layers.some((L) => L.n === '그릴래!' || L.n === MIC || L.n === YES || isPhoto(L))

const riverStep = (step: CloudStep) => (step === 'cloud' || step === 'last' ? 'covered' : step)

/** 구름으로 덮은 강. 주인공과 새 친구, 배는 층에서 읽는다 */
const riverOf = (def: ScreenDef, urlOf: (key: string) => string, onLand: () => void) => {
  const actor = (name: string, pixels: (L: Layer) => number, foot: number) => {
    const L = def.layers.find(({ n }) => n.startsWith(name))!
    return { url: urlOf(L.k!), x: L.x, y: L.y, w: L.w, h: L.h, pixels: pixels(L), foot }
  }
  const boat = def.layers.some(({ n }) => n === '배')
  const first = cloudStepOf(sceneOf(def.id))!
  // 배에 선 그림은 고래보다 키가 커서, 흩어진 구름이 얼굴을 가리지 않게 더 위로 간다
  const clouds = createClouds({ first, puffUp: boat ? 100 : 0 })
  const river = createRiver({
    // 첫 장면의 주인공 그림은 셋 다 1060×848이고 발이 824px에 있다
    rider: actor('주인공 / ', () => 1060, 824 / 848),
    friend: actor('아이 그림 / ', (L) => L.w * 1.5, 0.62),
    ...(boat && { boat: actor('배', (L) => L.w * 1.5, 0.5), shift: BOARD }),
    first: riverStep(first),
    cover: clouds,
    onLand,
  })
  return { river, clouds }
}

type Stage = { river?: River; clouds?: Clouds; cast: string; props: StageProps; state: 'loading' | 'ready' | 'failed'; settled: Promise<void>; close(): void }

/** urlOf는 그림 키의 주소. 아이 그림은 파일이 아니라 메모리에 있다. onLand는 강을 다 건넜을 때 부른다 */
export function createStoryStageControl(set: (stage: StageProps | null) => void, urlOf = (key: string) => `${LAYER_BASE}${key}.webp`, onLand = () => {}) {
  let stage: Stage | null = null
  const heroOf = (def: ScreenDef) => def.layers.find((L) => L.n.startsWith('주인공 / '))!.k!
  /** 주인공과 새 친구. 새로 그린 그림이면 무대도 새로 연다 */
  const castOf = (def: ScreenDef) => def.layers.flatMap((L) => (/^(주인공|아이 그림) \/ /.test(L.n) ? [L.k] : [])).join()

  const drop = () => {
    if (!stage) return
    stage.close()
    stage = null
    set(null)
  }

  /** 무대를 연다. 이미 연 것이 있으면 그대로 쓴다 */
  const prepare = (def: ScreenDef): Promise<void> => {
    const [hero, cast] = [heroOf(def), castOf(def)]
    if (stage?.cast === cast) return stage.settled
    drop()
    const over = isAfter(def)
    const { river, clouds } = isRiver(def) ? riverOf(def, urlOf, onLand) : {}
    let settle = () => {}
    const settled = new Promise<void>((done) => { settle = done })
    const finish = (state: 'ready' | 'failed') => {
      if (stage !== mine || mine.state !== 'loading') return
      mine.state = state
      clearTimeout(timer)
      if (state === 'failed') set(null)
      settle()
    }
    const timer = setTimeout(() => finish('failed'), PREPARE_TIMEOUT)
    const props: StageProps = { scene: river?.scene ?? brokenBridge(hero, over), paused: !over, onError: () => finish('failed'), [over ? 'onEnd' : 'onReady']: () => finish('ready') }
    const mine: Stage = { river, clouds, cast, props, state: 'loading', settled, close: () => { clearTimeout(timer); settle() } }
    stage = mine
    set(props)
    return settled
  }

  return {
    isStaged,
    prepare,
    drop,
    river: () => stage?.river,
    /** 강을 덮은 구름. 무대를 열지 못했어도 걷은 구름은 센다 */
    clouds: () => stage?.clouds,
    /** 구름과 강을 이 단계로 옮긴다 */
    enter(step: CloudStep) {
      stage?.clouds?.enter(step)
      stage?.river?.enter(riverStep(step))
    },
    /** 무대가 강을 건너는 중인지. 다 건너면 onLand로 알린다 */
    sails: (id: string) => cloudStepOf(id) === 'play' && !!stage?.river && stage.state === 'ready',
    /** 움직임을 잇거나(true) 나가기 확인과 커튼 뒤에서 멈춘다 */
    play(on: boolean) {
      if (stage && stage.props.paused === on) set((stage.props = { ...stage.props, paused: !on }))
    },
    /** 이 화면을 무대로든 그림으로든 바로 보여 줄 수 있는지 */
    settled: (def: ScreenDef) => !isStaged(def) || (stage?.cast === castOf(def) && stage.state !== 'loading'),
    /** 이 화면의 배경과 주인공을 무대가 그리는지. 준비하지 못했을 때만 Figma 그림을 쓴다 */
    draws: (def: ScreenDef) => isStaged(def) && !(stage?.cast === castOf(def) && stage.state === 'failed'),
    /** 이 화면으로 가도 무대를 치우지 않는지. 첫 장면에서는 뒤에서 준비 중이다 */
    keeps: (def: ScreenDef) => isStaged(def) || STORY_STARTS.includes(sceneOf(def.id)),
  }
}
export type StoryStageControl = ReturnType<typeof createStoryStageControl>

/** 무대가 그리는 층: 배경, 그림자, 주인공 */
export const isScenery = (p = '') => p === '배경' || p === '장면'

/** 첫 장면의 그림을 한 덩어리로 묶어 걷어 내고 뒤의 무대를 드러낸다. 층마다 따로 흐려지면 겹친 곳이 비쳐 보인다 */
export function uncover(view: View, duration: number) {
  const scene = view.items.filter(({ L }) => isScenery(L.p))
  const [back, ...actors] = scene
  const old = document.createElement('div')
  old.className = 'kid-story-fill'
  old.append(back.g, ...view.root.querySelectorAll(':scope > .kid-story-fill'), ...actors.map(({ g }) => g))
  view.root.prepend(old)
  view.items = view.items.filter((o) => !scene.includes(o))
  const gone = () => {
    scene.forEach(({ m }) => m.stop())
    old.remove()
  }
  old.animate([{ opacity: 1 }, { opacity: 0 }], { duration, fill: 'forwards' }).finished.then(gone, gone)
}
