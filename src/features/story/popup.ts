// 장면마다의 종이 무대. 서버가 준 배경 이름(prefab_key)으로 고르고, 무대가 바뀌면 새로 나온 조각만 뒤에서 앞으로 차례로 일어선다.
import { calm } from '../../screen-player/calm'
import type { View } from '../../screen-player/view'
import type { Scene } from '../../api/storyClient'
import { ROWS, type Row } from './popupStages'
import { STAND } from '../../screen-player/motion'
import { CAST, DRAWN, HERO_POSES, type Actor } from './cast'
import { buildVillage, VILLAGE, VILLAGE_MS, type Piece } from './village'

export type PopupStage = {
  /** 바탕 그림 */
  base: string
  pieces: Piece[]
  /** 주인공이 서는 발끝 자리 */
  hero: [x: number, y: number]
  /** 무대에 덧씌우는 어둠 */
  dark?: string
}

const DARK = 'stage-room-dark'
/** 앞 화면이 조금 걷힌 뒤에 일어서기 시작한다(ms) */
const LEAD = 140
/** 조각이 다 선 뒤에 어두워지는 시간(ms) */
const DUSK = 900

const set = (file: keyof typeof ROWS, without: string[] = []): Piece[] =>
  ROWS[file].filter(([name]) => !without.includes(name) && !without.includes(name.replace(/^sh-/, ''))).map(([name, x, y, w, h, wave, hinge = y + h]: Row) => ({
    key: `stage-${file}-${name}`, x, y, w, h, wave, hinge, shade: name.startsWith('sh'),
  }))
const stage = (name: string, file: keyof typeof ROWS, hero: [number, number], without?: string[], dark?: string): [string, PopupStage] =>
  [name, { base: `stage-${file}`, pieces: set(file, without), hero, dark }]

// 버섯 숲은 바탕과 먼 나무, 앞 흙이 숲과 같아서 그림을 다시 싣지 않고 가운데 조각만 바꾼다
const [farTrees, front] = ['far-trees', 'front'].map((name) => set('forest').find((p) => p.key === `stage-forest-${name}`)!)
const mushroom: PopupStage = { base: 'stage-forest', pieces: [farTrees, ...set('mushroom'), front], hero: [430, 579] }

const OPENED = ['wardrobe-open', 'sh-wardrobe']
const CLOSED = ['wardrobe', 'sh2']
const DOOR = ['house-open', 'sh-open']
const LOT = ['lot', 'sh4']

/** 배경 이름 → 무대. 여기에 없으면 첫 장면의 마을이다 */
export const STAGES: Record<string, PopupStage> = Object.fromEntries([
  stage('forest', 'forest', [335, 573]),
  ['mushroom_forest', mushroom],
  stage('flower_field', 'flower', [420, 573]),
  stage('grandma_house', 'house', [430, 573], DOOR),
  stage('grandma_house_open', 'house', [430, 573], ['house', 'sh4']),
  stage('grandma_room', 'room', [300, 573], OPENED),
  stage('grandma_room_open', 'room', [300, 573], CLOSED),
  stage('grandma_room_dark', 'room', [300, 573], OPENED, DARK),
  stage('pig_field', 'pig-field', [1092, 567], ['straw', 'leaf', 'next']),
  stage('pig_field_straw', 'pig-field', [1092, 567], ['leaf', ...LOT]),
  stage('pig_field_leaf', 'pig-field', [1092, 567], ['straw', ...LOT]),
  stage('pig_field_blown', 'pig-field', [1092, 567], ['straw', 'leaf']),
  stage('pig_forest', 'pig-forest', [822, 567]),
  stage('pig_forest_empty', 'pig-forest', [822, 567], ['wood', 'sh4']),
  stage('pig_flower', 'flower', [420, 567], ['cottage']),
  stage('pig_hill', 'pig-hill', [818, 567], ['building', 'pile']),
  stage('pig_hill_building', 'pig-hill', [818, 567], ['brick', 'sh4']),
  stage('race_start', 'race-start', [124, 577]),
  stage('race_road', 'race-road', [700, 577]),
  stage('race_forest', 'race-forest', [500, 577]),
  stage('race_path', 'race-path', [430, 577]),
  stage('race_finish', 'race-finish', [440, 577]),
  // 자유 동화의 장소 (features/places/arrival.ts)
  stage('place_beach', 'beach', [395, 579]),
  stage('place_snow', 'snow', [395, 579]),
  stage('place_space', 'space', [395, 579]),
  // 첫 장면의 마을과 같은 조각이다
  ['place_village', { base: 'story-v-sky', pieces: VILLAGE.slice(1), hero: [149, 591] }],
])

export type Place = { stage: string; cast: string[] }
/** 지금 글의 배경과 인물. 장면 안에서 바뀌면 몇째 줄부터인지 서버가 함께 준다(예전 서버는 주지 않는다). 묻고 만드는 동안에는 바꾸지 않는다 */
export const placeOf = ({ status, background }: Scene, page: number): Place => {
  const turns = status === 'ready' ? (background.turns ?? []) : []
  const now = turns.filter(({ line }) => line <= page + 1).at(-1) ?? background
  return { stage: now.prefab_key ?? '', cast: now.cast ?? [] }
}

/** 주인공의 모습. 인물을 적어 둔 장면에 주인공이 없으면 null */
export const heroIn = ({ cast }: Place) => {
  const name = cast.find((one) => one in HERO_POSES)
  return name ? HERO_POSES[name] : cast.length ? null : HERO_POSES.hero
}

/** 아이가 그린 그림의 자리. 인물을 적어 둔 장면에 그림이 없으면 null */
export const drawnIn = ({ cast }: Place) => {
  const name = cast.find((one) => one in DRAWN)
  return name ? DRAWN[name] : cast.length ? null : DRAWN.drawn
}

/** '무대 배경' 층의 그림 이름. ~ 뒤에 무대와 인물을 적어, 하나라도 달라지면 화면을 새로 띄운다 */
export const stageKey = (fallback: string | undefined, { stage, cast }: Place) => {
  const others = cast.filter((one) => one in CAST)
  const base = STAGES[stage]?.base ?? fallback
  return STAGES[stage] || others.length ? `${base}~${[stage, ...others].join('+')}` : base
}
/** 그림 이름에 적힌 무대와 인물 */
export const stageOf = (key = '') => {
  const [stage, ...cast] = key.split('~')[1]?.split('+') ?? []
  const one = STAGES[stage] as PopupStage | undefined
  return one || cast.length ? { one, cast: cast.map((name) => ({ name, ...CAST[name] })) } : null
}

/** 무대가 층 말고 더 쓰는 그림 */
export const popupImages = (layers: { n?: string; k?: string }[]) => layers.flatMap(({ n, k }) => {
  const now = n === '무대 배경' ? stageOf(k) : null
  return now ? [...(now.one?.pieces ?? []).map((p) => p.key), ...(now.one?.dark ? [now.one.dark] : []), ...now.cast.map((one) => one.key)] : []
})

/** 새로 띄운 화면의 배경 위에 무대를 세우고 인물을 올린다. up은 앞 무대에 있던 것이고, 지금 있는 것을 돌려준다. later(ms)만큼 더 기다렸다가 세운다 */
export function raisePopup(view: View, up: ReadonlySet<string>, later = 0): ReadonlySet<string> {
  const back = view.named('무대 배경')
  const now = stageOf(back?.L.k)
  if (!back || !now) return up
  const { one, cast } = now
  const lead = LEAD + later
  const stage = one?.pieces ?? []
  const rising = stage.some((p) => !up.has(p.key))
  const names = new Set([...stage.map((p) => p.key), ...(one?.dark ? [one.dark] : []), ...cast.map(({ name }) => name)])
  const village = buildVillage(view.pic, stage, (p) => p.wave < 0 || up.has(p.key))
  back.g.after(village.root)
  const at = (key: string) => village.root.children[stage.findIndex((p) => p.key === key)] ?? null
  const dark = one?.dark && village.root.appendChild(view.pic(one.dark))
  if (dark) dark.className = 'kid-story-dusk'
  const show = (el: Element, frames: Keyframe[], duration: number, delay: number, easing = 'ease-out') => {
    if (!calm) el.animate(frames, { duration, delay, easing, fill: 'backwards' })
  }
  if (dark && !up.has(one.dark!)) show(dark, [{ opacity: 0 }, { opacity: 1 }], DUSK, rising ? lead + VILLAGE_MS * 0.6 : later, 'ease-in-out')
  for (const { name, ...actor } of cast) {
    const el = village.root.insertBefore(stand(view, actor), actor.under ? at(actor.under) : null)
    if (up.has(name)) continue
    // 무대가 다 선 뒤에 나온다
    const wait = lead + (rising ? VILLAGE_MS * 0.75 : 0)
    if (actor.enter === 'fade') show(el, [{ opacity: 0 }, { opacity: 1 }], 500, wait)
    else if (actor.enter) show(el, [{ opacity: 0, translate: `${actor.enter}px 0` }, { opacity: 1, offset: 0.2 }, { opacity: 1, translate: '0 0' }], 620, wait, 'cubic-bezier(.2,.7,.3,1)')
    else show(el, STAND, 600, wait)
  }
  if (calm || !rising) {
    village.stand(VILLAGE_MS)
    return names
  }
  let t = -lead
  let last = performance.now()
  let frame = 0
  const tick = (time: number) => {
    // 가려졌다 돌아온 창에서 한꺼번에 지나가지 않게 한다
    t += Math.min(time - last, 100)
    last = time
    village.stand(t)
    if (t < VILLAGE_MS) frame = requestAnimationFrame(tick)
  }
  village.stand(t)
  frame = requestAnimationFrame(tick)
  view.onDestroy.push(() => cancelAnimationFrame(frame))
  return names
}

function stand(view: View, { key, x, y, w, h, flip }: Actor) {
  const g = document.createElement('div')
  g.className = 'kid-item'
  Object.assign(g.style, { left: `${x}px`, top: `${y}px`, width: `${w}px`, height: `${h}px`, transformOrigin: '50% 100%' })
  const image = view.pic(key)
  if (flip) image.style.scale = '-1 1'
  g.append(image)
  return g
}
