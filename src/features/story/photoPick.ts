// 사진으로 고르기: 거듭 못 알아들었거나 아이가 아니라고 하면 빨랫줄에 건 사진 두 장에서 고르게 한다. 그래도 답이 없으면 정한 친구가 한 장을 고른다. Figma에는 아직 없다.
import { click, go } from '../../screen-player/actions'
import type { Flow, Layer, ScreenDef } from '../../screen-player/types'
import type { Question } from './askBack'
import { micless } from './heardSign'
import { BUBBLE } from './live'
import { turnOf } from './talk'

/** 장면 id → 사진 두 장을 건 화면과, 친구가 한 장을 고른 화면의 id */
export const photosOf = (scene: string) => `${scene}-photos`
export const pickedOf = (scene: string) => `${scene}-picked`
/** 사진이 걸린 화면이면 그 장면의 id */
export const photosAt = (id: string | null) => id?.match(/^(.+)-(photos|picked)$/)?.[1]

/** 사진 한 장. key는 그림(public/assets/kid/layers/hint-<key>.webp)이고, 서버의 힌트와 같은 이름을 쓴다 */
export type Photo = { key: string; keyword: string }
/** 앱에 그림이 있는 힌트 */
const DRAWN = 'bicycle turtle candy_tree rainbow umbrella shield key wand straw leaf dog bird sled pony drum feather squirrel butterfly bridge whale carrot spaceship balloon branch rabbit star gift ladder hot_air_balloon'.split(' ')
/** 아이가 아니라고 한 말의 자리를 채울 사진 두 장. 질문은 첫 힌트로 알아본다 */
const SPARE: Record<string, [Photo, Photo]> = {
  bicycle: [{ key: 'bus', keyword: '버스' }, { key: 'hot_air_balloon', keyword: '열기구' }],
  candy_tree: [{ key: 'mushroom', keyword: '버섯' }, { key: 'gift', keyword: '선물 상자' }],
  umbrella: [{ key: 'pot_lid', keyword: '냄비 뚜껑' }, { key: 'pillow', keyword: '베개' }],
  key: [{ key: 'feather', keyword: '깃털' }, { key: 'string', keyword: '끈' }],
  straw: [{ key: 'feather', keyword: '깃털' }, { key: 'flower', keyword: '꽃' }],
  dog: [{ key: 'squirrel', keyword: '다람쥐' }, { key: 'rabbit', keyword: '토끼' }],
  sled: [{ key: 'car', keyword: '자동차' }, { key: 'hot_air_balloon', keyword: '열기구' }],
  drum: [{ key: 'pot_lid', keyword: '냄비 뚜껑' }, { key: 'balloon', keyword: '풍선' }],
  squirrel: [{ key: 'dog', keyword: '강아지' }, { key: 'bird', keyword: '새' }],
  bridge: [{ key: 'sailboat', keyword: '돛단배' }, { key: 'hot_air_balloon', keyword: '열기구' }],
  carrot: [{ key: 'star', keyword: '별' }, { key: 'gift', keyword: '선물 상자' }],
  balloon: [{ key: 'string', keyword: '끈' }, { key: 'ladder', keyword: '사다리' }],
}
/** 띄어쓰기만 다르면 같은 말이다 */
export const sameWord = (a: string, b: string) => a.replaceAll(' ', '') === b.replaceAll(' ', '')
/** 질문에 맞는 사진 두 장. 아이가 아니라고 한 말(refused)은 뺀다. 두 장이 안 되면 비어 있다 */
export function photosFor(question: Question | null | undefined, refused: readonly string[] = []): Photo[] {
  const hints = question?.hints ?? []
  const all = [...hints.filter(({ key }) => DRAWN.includes(key)), ...(SPARE[hints[0]?.key] ?? [])]
  const left = all.filter(({ keyword }) => !refused.some((word) => sameWord(word, keyword)))
  return left.length > 1 ? left.slice(0, 2) : []
}

/** 낱말 끝에 받침이 있으면 some, 없으면 none을 붙인다. 숫자와 영어 글자는 읽는 소리로 본다 */
export const josa = (word: string, some: string, none: string) => word + ((/[가-힣]$/.test(word) ? (word.charCodeAt(word.length - 1) - 0xac00) % 28 : /[013678lmnr]$/i.test(word)) ? some : none)
/** 사진 앞에서 친구가 하는 말. 사진이 없으면 할 말도 없다 */
export const photoLines = (id: string, [first, second]: Photo[]): string[] | undefined => {
  const scene = photosAt(id)
  if (!scene || !second) return
  return id === pickedOf(scene) ? ['이번에는 내가', '골라 볼게요!'] : [`${josa(first.keyword, '이랑', '랑')} ${second.keyword}도 있어요!`, '눌러 봐요!']
}

/** 대화창의 둘째 줄에 들어가는 글자 수 */
const LINE = 19
/** 못 알아들었을 때 한 번 더 듣는 말. 질문의 마지막 문장을 높임말로 되풀이하고, 한 줄에 넘치면 짧게 말한다 */
export const againLines = (question = '') => {
  const last = (question.trim().split(/(?<=[.!?])\s+/).at(-1) ?? '').replace(/까\?$/, '까요?')
  return ['또 듣고 싶어요!', last && last.length <= LINE ? last : '말해 봐요!']
}
/** 대화창의 말을 바꾼다. 이름표는 남긴다 */
export const withLines = (def: ScreenDef, lines: string[]): ScreenDef => ({
  ...def,
  layers: def.layers.map((L) => (L.n === BUBBLE ? { ...L, txt: lines.join(' '), say: { ...(typeof L.say === 'object' && L.say), lines } } : L)),
})

const ROPE: Layer = { n: '빨랫줄', id: 'photo-rope', p: '화면 요소', k: 'hint-rope', x: 27, y: 141, w: 1140, h: 70 }
const PICTURE = '낱말 그림'
/** 사진 한 장: 카드 위에 그림이 있고, 집게로 집었다. 그림도 카드의 가운데를 축으로 함께 기운다 */
const card = (n: string, x: number, turn: number, clip: string): Layer => {
  const lean = (turn * Math.PI) / 180
  return {
    n: `장면 카드 ${n}`, id: `photo-${clip}`, p: '화면 요소', k: 'hint-photo', turn,
    x: x - 12, y: 193, w: 348, h: 388, b: [x, 197, 324, 348],
    parts: [
      { n: PICTURE, id: `photo-${clip}-art`, turn, x: 74 + 31 * Math.sin(lean), y: 87 - 31 * Math.cos(lean), w: 200, h: 190 },
      { n: '집게', id: `photo-${clip}-clip`, k: `hint-clip-${clip}`, turn, x: 150 - turn * 2, y: -50, w: 48, h: 102 },
    ],
  }
}
/** 왼쪽 사진과 오른쪽 사진. 순서는 photosFor와 같다 */
const [LEFT, RIGHT] = [card('왼쪽', 246, -2.5, 'red'), card('오른쪽', 628, 2.5, 'yellow')]
const PICKED = card('왼쪽', 435, -2, 'red')
/** 누른 곳이 몇째 사진인지. 사진이 아니면 -1 */
export const photoIndex = (hot: string) => [LEFT.id, RIGHT.id].indexOf(hot)
export const isPhoto = (L: Layer) => photoIndex(L.id) >= 0

/** 사진을 누르면 "다 했어요!"가 가던 곳으로 간다. 친구가 고른 사진은 오른쪽 사진을 누르려던 손가락에 닿을 수 있어 누르지 않는다. 그 연결을 고치는 linkClouds 다음에 부른다 */
export function addPhotos(screens: Record<string, ScreenDef>, flow: Flow, scenes: readonly string[]) {
  for (const scene of scenes) {
    const bubble = screens[turnOf(scene)].layers.find((L) => L.n === BUBBLE)!
    const again = click(go(turnOf(scene)))
    micless(screens, flow, scene, { id: photosOf(scene), name: '사진으로 고르기', layers: [ROPE, LEFT, RIGHT, bubble], back: again, sure: [LEFT, RIGHT] })
    micless(screens, flow, scene, { id: pickedOf(scene), name: '친구가 고른 사진', layers: [ROPE, PICKED, bubble], back: again, sure: [] })
  }
}

/** 카드에 그림과 낱말을, 대화창에 친구의 말을 담는다 */
export function withPhotos(def: ScreenDef, photos: Photo[]): ScreenDef {
  const lines = photoLines(def.id, photos)
  if (!lines) return def
  const { layers } = withLines(def, lines)
  return {
    ...def,
    layers: layers.map((L) => {
      const photo = photos[photoIndex(L.id)]
      return photo ? { ...L, txt: photo.keyword, say: photo.keyword, parts: L.parts!.map((part) => (part.n === PICTURE ? { ...part, k: `hint-${photo.key}` } : part)) } : L
    }),
  }
}
