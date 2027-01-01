// 서버와 함께 만드는 이야기의 화면. Figma에는 강을 건너는 장면뿐이라, 나머지 질문과 장면은 종이 무대(popup.ts)나 첫 장면의 마을에서 보여 준다.
import { go } from '../../screen-player/actions'
import type { BookPage } from '../../api/booksClient'
import type { ClassicKey, Scene } from '../../api/storyClient'
import { cloudOf, cloudStepOf } from './cloudScreens'
import { ART_KEY, DECK, type GuestArt } from './guest'
import { drawnIn, heroIn, placeOf, stageKey, STAGES } from './popup'
import { SCREEN, TALE_SCREEN } from '../../figma/ids'
import { pageOf, READ } from '../../figma/pages'
import { partOf } from '../../screen-player/kind'
import type { Flow, Layer, ScreenDef } from '../../screen-player/types'

/** 동화마다: 첫 장면(SCR-45), 무슨 일이 생겼어요(SCR-47), 질문(SCR-46) */
export type Tale = { classic: ClassicKey; start: string; event: string; question: string }
export const TALES: Tale[] = [
  { classic: 'red_hood', ...TALE_SCREEN.hood },
  { classic: 'three_pigs', ...TALE_SCREEN.pigs },
  { classic: 'tortoise_hare', ...TALE_SCREEN.turtle },
]
/** 마을에서 묻는 화면과 들려주는 화면 */
export const askOf = (question: string) => `${question}-ask`
export const tellOf = (question: string) => `${question}-tell`
export const isLive = (id: string) => /-(ask|tell)(-|$)/.test(id)

/** 지금 화면에 보이는 장면. again은 다시 물어보는 중, stars는 답한 질문 수, asks는 이야기의 질문 수, book은 다 만들었을 때 완성 책의 장들 */
export type Telling = { defaultFriend?: boolean; scene: Scene; page: number; again: boolean; stars: number; asks: number; book: BookPage[] }
export const isRiver = (scene: Scene) => scene.background.prefab_key === 'river'

/** 그림이나 말을 쓸 수 없을 때 다시 묻는 말 (docs의 W-26) */
const AGAIN = '우리 더 신나고 멋진 마법 친구를 그려 볼까?'
export const BUBBLE = '안내 친구 내레이션'
export const STAR = '진행 별'
/** 별 한 칸의 폭과 띠의 높이. 띠의 양 끝은 반 칸씩이다 */
const SLOT = 88
const BAND = 116
/** 질문 수만큼 칸이 있고 답한 만큼 별이 찬 띠. 층의 자리 가운데에 놓고, 칸이 많아 넘치면 줄인다 */
export const starBand = (L: Layer, stars: number, asks: number): Layer => {
  const full = (asks + 1) * SLOT
  const size = Math.min(L.h / BAND, L.w / full)
  const [w, h] = [full * size, BAND * size]
  const part = (k: string, x: number, wide: number) => partOf(k, k, [x, 0, wide, BAND], size)
  // 이은 곳에 틈이 보이지 않게 가운데를 양 끝과 2px씩 겹친다. 그림판에서는 띠가 줄어 1px로는 모자란다
  const band = [part('star-band', SLOT / 2 - 2, full - SLOT + 4), part('star-band-left', 0, SLOT / 2), part('star-band-right', full - SLOT / 2, SLOT / 2)]
  const slots = Array.from({ length: asks }, (_, i) => part(i < stars ? 'star-on' : 'star-off', (i + 0.5) * SLOT, SLOT))
  return { ...L, k: undefined, b: undefined, x: L.x + (L.w - w) / 2, y: L.y + (L.h - h) / 2, w, h, parts: [...band, ...slots] }
}
/** 새 친구가 서는 층. '아이 그림 / '으로 시작하면 강을 건너는 장면으로 본다 (guest.ts) */
export const MATE = '같이 온 친구'
/** 장면이 바뀔 때마다 주인공이 오른쪽으로 걷는 거리(px)와, 강 앞에서 멈추는 걸음 수 */
const STEP = 45
const STEPS = 9
/** 주인공 그림의 왼쪽에서 친구 가운데까지, 땅의 높이, 친구를 줄이는 비율 */
const BESIDE = 345
const GROUND = 591
/** 첫 장면의 주인공 그림 안의 발끝 자리. 셋 다 같다 */
const FOOT = [132, 199]
const SMALL = 0.75
/** 종이 무대에서 주인공의 크기. 마을에 섰을 때가 1이다 */
const ON_POPUP: Record<string, number> = { 'story-hood': 1.174, 'story-pig': 0.968, 'story-turtle': 0.984 }
/** 묻는 동안에는 서버가 주인공을 아직 안 준다. 그때 쓸 그림 */
const HERO_ART: Record<string, string> = { '주인공 / 빨간 모자': 'story-hood', '주인공 / 막내 돼지': 'story-pig', '주인공 / 거북이': 'story-turtle' }
/** 배경마다 그리기 쪽지 */
export const NOTES: Record<string, Record<string, string>> = {
  'draw-note-hood': { flower_field: '6', grandma_room_dark: '9', grandma_room: '11' },
  'draw-note-pig': { pig_field: '2', pig_forest: '5', pig_flower: '7', pig_hill: '10' },
  'draw-note-turtle': { race_start: '2', race_road: '4', race_forest: '6' },
}

const isScenery = (L: Layer) => L.p === '배경' || L.p === '장면'

/** 나가기 확인, 멈춤, 말하기 화면이 저절로 붙도록 그것들보다 먼저 부른다 */
export function addLive(screens: Record<string, ScreenDef>, flow: Flow) {
  for (const { start, question } of TALES) {
    const [ask, tell] = [askOf(question), tellOf(question)]
    const buttons = screens[question].layers.filter((L) => !isScenery(L))
    screens[ask] = { ...screens[question], id: ask, layers: [...screens[start].layers.filter(isScenery), ...buttons] }
    screens[tell] = { ...screens[start], id: tell }
    const bubble = screens[tell].layers.find((L) => L.n === BUBBLE)!
    const on = (t: { type: string; delay?: number }) => [{ t, a: go(SCREEN.bookCover) }]
    flow.screens[ask] = structuredClone(flow.screens[question])
    flow.screens[tell] = {
      hots: [
        { id: tell, n: '(화면)', self: true, on: on({ type: 'AFTER_DELAY', delay: READ }) },
        ...structuredClone(flow.screens[start].hots.filter((hot) => !hot.self)),
        { id: bubble.id, n: '다음 이야기', layer: bubble.id, box: [219, 622, 756, 188], on: on({ type: 'ON_CLICK' }) },
      ],
    }
  }
}

// 고정 이야기의 버튼 목록은 그대로 둔다. 서버 낭독을 건너뛸 때도 같은 말풍선을 쓴다.
export function liveFlow(flow: Flow, screens: Record<string, ScreenDef>): Flow {
  const linked = { ...flow.screens }
  for (const { start, question } of TALES) {
    for (const id of [start, cloudOf(question, 'play')]) {
      const layer = screens[id].layers.find(L => L.n === BUBBLE)!
      const next = { id: 'live-next', n: '다음 이야기', layer: layer.id, box: [219, 622, 756, 188], on: [{ t: { type: 'ON_CLICK' }, a: go(SCREEN.bookCover) }] }
      linked[id] = { hots: [...linked[id].hots, next] }
    }
  }
  return { ...flow, screens: linked }
}

/** 그 화면에 쓸 서버의 글. 없으면 그림에 든 글을 그대로 둔다 */
const textOf = (id: string, { scene, page, again }: Telling) => {
  if (pageOf(id) >= 0) return
  const step = cloudStepOf(id)
  if (step === 'play' || TALES.some(({ start, question }) => id === start || id === tellOf(question))) return scene.lines[page]
  // 구름 놀이는 제 글이 있다
  if (step) return
  return again ? AGAIN : scene.question?.text
}

// 이미지 캐시가 ~ 앞의 Figma 그림을 대체 이미지로 보존한다.
const sceneImage = (fallback: string | undefined, url?: string | null) =>
  fallback && url && /^https?:\/\//i.test(url) ? `${fallback}~scene:${url}` : fallback

/** 정한 친구가 말하는 화면(withFriend)에 서버의 글과 지금까지의 진행을 담는다 */
export function withLive(def: ScreenDef, now: Telling | null, art?: GuestArt): ScreenDef {
  // 서버 없이 보는 이야기는 질문이 하나이고, 답한 뒤의 장면(SCR-07A)에서 찬다. 숲 이야기의 띠는 미리 만들어 둔다(forest.ts)
  if (!now) return { ...def, layers: def.layers.map((L) => (L.n === STAR && !L.parts ? starBand(L, cloudStepOf(def.id) === 'play' ? 1 : 0, 1) : L)) }
  const { scene } = now
  const actor = scene.actors?.find(a => a.role === 'hero')
  const heroKey = actor?.bundled_key
  const heroImage = heroKey === 'red_hood' ? 'story-hood' : heroKey === 'pig' ? 'story-pig' : heroKey === 'tortoise' ? 'story-turtle' : undefined
  const cutout = actor?.asset
  const portrait = cutout?.status === 'done' || cutout?.status === 'cutout_ready' ? cutout.cutout_url : null
  const text = textOf(def.id, now)
  // 대화창의 이름표는 남긴다
  const write = (L: Layer, k: string): Layer => (text ? { ...L, k, say: typeof L.say === 'object' ? { ...L.say, lines: [text] } : text, txt: text } : L)
  const place = isLive(def.id) && !isRiver(scene) ? placeOf(scene, now.page) : undefined
  const pose = place && heroIn(place)
  const drawn = place ? drawnIn(place) : {}
  const stood = place && def.layers.find((L) => L.n.startsWith('주인공 / '))
  const popup = place && STAGES[place.stage]
  // 종이 무대에서는 무대마다 정한 자리에, 무대에 맞는 크기로 선다
  const from = stood ? [stood.x + FOOT[0], stood.y + FOOT[1]] : [0, 0]
  const to = popup ? [pose?.x ?? popup.hero[0], popup.hero[1]] : [from[0] + (isLive(def.id) ? Math.min(scene.scene_no - 1, STEPS) * STEP : 0), from[1]]
  const size = (popup && ON_POPUP[heroImage ?? HERO_ART[stood?.n ?? '']]) || 1
  const moved = (L: Layer): Layer => ({ ...L, x: to[0] + (L.x - from[0]) * size, y: to[1] + (L.y - from[1]) * size, w: L.w * size, h: L.h * size })
  const mate = (): Layer[] => {
    if (!drawn || !isLive(def.id)) return []
    const { x: middle = pose?.friend ?? to[0] - FOOT[0] + BESIDE, y: floor = GROUND + to[1] - from[1], size: s = SMALL } = drawn
    // 강과 완성 책에서 쓰는 기본 친구인 파란 고래. 종이 무대에서는 그림 자리의 발밑에 맞춘다.
    if (now.defaultFriend && place) {
      const w = DECK[2] * s
      const h = w * 271 / 494
      return [{ n: MATE, id: 'live-mate', p: '장면', k: 'p64a030d5a8', x: middle - w / 2, y: floor - h, w, h }]
    }
    if (!art) return []
    if (scene.actors?.length && !scene.actors.some(a => a.role === 'drawn')) return []
    // 배 위의 자리(DECK)에 맞춘 그림을 주인공 옆의 땅으로 옮긴다
    const [x, y, w, h] = art.box
    const [cx, cy, , deck] = DECK
    return [{ n: MATE, id: 'live-mate', p: '장면', k: `${ART_KEY}~${art.n}`, x: middle + (x - cx) * s, y: floor + (y - cy - deck / 2) * s, w: w * s, h: h * s }]
  }
  return {
    ...def,
    layers: def.layers.flatMap((L) => {
      if (L.n === STAR) return now.asks ? [starBand(L, now.stars, now.asks)] : []
      if (L.n === BUBBLE) return [write(L, L.k!)]
      if (L.n === '내레이션 말풍선') return [write(L, 'say-book')]
      // 쪽 표시 그림은 세 쪽까지만 있다
      if (L.n === '쪽 표시' && now.book.length) return []
      // 그리기 화면의 띠와 쪽지
      if (L.n === '안내 띠') return [write(L, 'say-strip')]
      if (L.n === '이야기 장면 쪽지') return [isRiver(now.scene) ? L : { ...L, k: `${L.k}-${NOTES[L.k ?? '']?.[placeOf(scene, 0).stage] ?? 'town'}` }]
      // 강을 건넌 뒤의 다음 줄은 강가 원화를 쓴다. ~ 뒤는 캐시 구분용으로 다리 무대를 다시 열지 않는다.
      if (isLive(def.id) && L.n === '무대 배경') {
        const fallback = isRiver(scene) ? 'p8c63801ab7~still' : (place ? stageKey(L.k, place) : L.k)
        return [{ ...L, k: sceneImage(fallback, scene.background.url) }]
      }
      if (L.n.startsWith('주인공 / ')) {
        const own = heroImage ?? HERO_ART[L.n] ?? L.k
        const k = sceneImage(own === 'story-hood' && pose?.art ? `${own}-${pose.art}` : own, isLive(def.id) ? portrait : null)
        if (k !== L.k) L = { ...L, k }
      }
      const isHero = L.n.startsWith('주인공 / ')
      if (!isLive(def.id) || !(isHero || L.n === '그림자')) return [L]
      // 주인공이 안 나오는 장면이다
      if (pose === null) return isHero ? mate() : []
      return [moved(L), ...(isHero ? mate() : [])]
    }),
  }
}
