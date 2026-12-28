// 서버와 함께 만드는 이야기의 화면. Figma에는 강을 건너는 장면뿐이라, 나머지 질문과 장면은 첫 장면의 마을에서 보여 준다.
import type { ClassicKey, Scene } from '../../../api/storyClient'
import { cloudOf, cloudStepOf } from './clouds'
import { ART_KEY, DECK, type GuestArt } from './guest'
import { go } from './leaveAsk'
import { BOOK_COVER, pageOf } from './storyBook'
import type { Flow, Layer, ScreenDef } from './types'

/** 동화마다: 첫 장면(SCR-45), 무슨 일이 생겼어요(SCR-47), 질문(SCR-46) */
export type Tale = { classic: ClassicKey; start: string; event: string; question: string }
export const TALES: Tale[] = [
  { classic: 'red_hood', start: '685:19973', event: '685:19992', question: '685:20009' },
  { classic: 'three_pigs', start: '1054:17014', event: '1054:17332', question: '1054:17440' },
  { classic: 'tortoise_hare', start: '1054:17600', event: '1054:17918', question: '1054:18026' },
]
/** 마을에서 묻는 화면과 들려주는 화면 */
export const askOf = (question: string) => `${question}-ask`
export const tellOf = (question: string) => `${question}-tell`
export const isLive = (id: string) => /-(ask|tell)(-|$)/.test(id)

/** 지금 화면에 보이는 장면. again은 다시 물어보는 중, stars는 답한 질문 수, book은 완성 책의 첫 장과 둘째 장에 쓸 글 */
export type Telling = { scene: Scene; page: number; again: boolean; stars: number; book: string[] }
export const isRiver = (scene: Scene) => scene.background.prefab_key === 'river'

/** 낭독 파일이 없을 때 글 하나를 듣는 시간(초) */
const READ = 7
/** 그림이나 말을 쓸 수 없을 때 다시 묻는 말 (docs의 W-26) */
const AGAIN = '우리 더 신나고 멋진 마법 친구를 그려 볼까?'
const BUBBLE = '안내 친구 내레이션'
const STARS = ['p616e51697d', 'p66109b9866', 'stars-2', 'stars-3', 'stars-4']
/** 새 친구가 서는 층. '아이 그림 / '으로 시작하면 강을 건너는 장면으로 본다 (data/guest.ts) */
export const MATE = '같이 온 친구'
/** 장면이 바뀔 때마다 주인공이 오른쪽으로 걷는 거리(px)와, 강 앞에서 멈추는 걸음 수 */
const STEP = 45
const STEPS = 9
/** 주인공 그림의 왼쪽에서 친구 가운데까지, 땅의 높이, 친구를 줄이는 비율 */
const BESIDE = 345
const GROUND = 591
const SMALL = 0.75

const isScenery = (L: Layer) => L.p === '배경' || L.p === '장면'

/** 나가기 확인, 멈춤, 말하기 화면이 저절로 붙도록 그것들보다 먼저 부른다 */
export function addLive(screens: Record<string, ScreenDef>, flow: Flow) {
  for (const { start, question } of TALES) {
    const [ask, tell] = [askOf(question), tellOf(question)]
    const buttons = screens[question].layers.filter((L) => !isScenery(L))
    screens[ask] = { ...screens[question], id: ask, layers: [...screens[start].layers.filter(isScenery), ...buttons] }
    screens[tell] = { ...screens[start], id: tell }
    const bubble = screens[tell].layers.find((L) => L.n === BUBBLE)!
    const on = (t: { type: string; delay?: number }) => [{ t, a: go(BOOK_COVER) }]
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
      const next = { id: 'live-next', n: '다음 이야기', layer: layer.id, box: [219, 622, 756, 188], on: [{ t: { type: 'ON_CLICK' }, a: go(BOOK_COVER) }] }
      linked[id] = { hots: [...linked[id].hots, next] }
    }
  }
  return { ...flow, screens: linked }
}

/** 그 화면에 쓸 서버의 글. 없으면 그림에 든 글을 그대로 둔다 */
const textOf = (id: string, { scene, page, again, book }: Telling) => {
  if (pageOf(id) >= 0) return book[pageOf(id)]
  const step = cloudStepOf(id)
  if (step === 'play' || TALES.some(({ start, question }) => id === start || id === tellOf(question))) return scene.lines[page]
  // 구름 놀이는 제 글이 있다
  if (step) return
  return again ? AGAIN : scene.question?.text
}

// 이미지 캐시가 ~ 앞의 Figma 그림을 대체 이미지로 보존한다.
const sceneImage = (fallback: string | undefined, url?: string | null) =>
  fallback && url && /^https?:\/\//i.test(url) ? `${fallback}~scene:${url}` : fallback

/** 화면에 서버의 글과 지금까지의 진행을 담는다. key는 말하는 친구 */
export function withLive(def: ScreenDef, now: Telling | null, art?: GuestArt, key?: string): ScreenDef {
  if (!now) return def
  const { scene } = now
  const actor = scene.actors?.find(a => a.role === 'hero')
  const heroKey = actor?.bundled_key
  const heroImage = heroKey === 'red_hood' ? 'story-hood' : heroKey === 'pig' ? 'story-pig' : heroKey === 'tortoise' ? 'story-turtle' : undefined
  const cutout = actor?.asset
  const portrait = cutout?.status === 'done' || cutout?.status === 'cutout_ready' ? cutout.cutout_url : null
  const text = textOf(def.id, now)
  // 그린 친구의 이름은 이름표에 텍스트로 남긴다
  const write = (L: Layer, k: string): Layer => (text ? { ...L, k, say: typeof L.say === 'object' ? { ...L.say, lines: [text] } : text, txt: text } : L)
  const walk = isLive(def.id) ? Math.min(now.scene.scene_no - 1, STEPS) * STEP : 0
  const mate = (hero: Layer): Layer[] => {
    if (!art || !isLive(def.id)) return []
    if (scene.actors?.length && !scene.actors.some(a => a.role === 'drawn')) return []
    // 배 위의 자리(DECK)에 맞춘 그림을 주인공 옆의 땅으로 옮긴다
    const [x, y, w, h] = art.box
    const [cx, cy, , deck] = DECK
    return [{ n: MATE, id: 'live-mate', p: '장면', k: `${ART_KEY}~${art.n}`, x: hero.x + BESIDE + (x - cx) * SMALL, y: GROUND + (y - cy - deck / 2) * SMALL, w: w * SMALL, h: h * SMALL }]
  }
  return {
    ...def,
    layers: def.layers.flatMap((L) => {
      if (L.k && STARS.includes(L.k)) return [{ ...L, k: STARS[Math.min(now.stars, 4)] }]
      if (L.n === BUBBLE) return [write(L, key ? `say-bubble-${key}` : 'say-bubble')]
      if (L.n === '내레이션 말풍선') return [write(L, 'say-book')]
      // 그리기 화면의 띠와 쪽지
      if (L.n === '안내 띠') return [write(L, 'say-strip')]
      if (L.n === '이야기 장면 쪽지') return [isRiver(now.scene) ? L : { ...L, k: `${L.k}-town` }]
      // 강을 건넌 뒤의 다음 줄은 강가 원화를 쓴다. ~ 뒤는 캐시 구분용으로 다리 무대를 다시 열지 않는다.
      if (isLive(def.id) && L.n === '무대 배경') {
        const fallback = isRiver(scene) ? 'p8c63801ab7~still' : L.k
        return [{ ...L, k: sceneImage(fallback, scene.background.url) }]
      }
      if (L.n.startsWith('주인공 / ')) {
        const k = sceneImage(heroImage ?? L.k, isLive(def.id) ? portrait : null)
        if (k !== L.k) L = { ...L, k }
      }
      if (!walk && !art) return [L]
      if (L.n === '그림자') return [{ ...L, x: L.x + walk }]
      if (!L.n.startsWith('주인공 / ')) return [L]
      const hero = { ...L, x: L.x + walk }
      return [hero, ...mate(hero)]
    }),
  }
}
