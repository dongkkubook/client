// 자유 동화의 숲 이야기: 도착한 숲에서 이어지는 장면들. 서버의 장면 없이, 정해 둔 말에 아이의 답을 끼운다. Figma에는 아직 없다.
import { boxOf, click, go } from '../../screen-player/actions'
import { calm } from '../../screen-player/calm'
import { FOREST, PLACE_ARRIVE, PLACE_ASK, SCREEN, TALE_SCREEN } from '../../figma/ids'
import type { Action, Flow, Hot, Layer, ScreenDef } from '../../screen-player/types'
import { STAND } from '../../screen-player/motion'
import type { View } from '../../screen-player/view'
import { cloudStepOf } from './cloudScreens'
import { DRAW, DRAW_IDS } from '../drawing'
import { ART_KEY, type GuestArt } from './guest'
import type { Question } from './askBack'
import { CAST } from './cast'
import { crossLayers, crossLines, moveCrossing, wayOf, type Body } from './crossing'
import { BUBBLE, MATE, STAR, starBand } from './live'
import { josa, photosOf } from './photoPick'
import { ROWS } from './popupStages'
import { talkingOf, talkScene, turnOf } from './talk'

/** 아이의 답. art는 그려서 답했을 때의 그림 */
type Answer = { word: string; /** 줄이지 않은 말 */ heard?: string | null; art?: GuestArt }
/** 묻는 장면 → 답 */
type Said = Partial<Record<string, Answer>>
/** 묻는 장면의 답. 아직 없거나 못 알아들었으면 부를 말만 있다 */
const saidAt = (said: Said, ask: string): Answer => said[ask] ?? { word: ASKS[ask].unknown }
const friendIn = (said: Said) => saidAt(said, FOREST.meet)
const goalIn = (said: Said) => saidAt(said, FOREST.seek)
/** 언덕을 넘는 방법과, 장면마다의 말 */
const wayIn = (said: Said) => wayOf(saidAt(said, FOREST.cross).heard ?? '')
const waysIn = (said: Said) => crossLines(wayIn(said), saidAt(said, FOREST.cross).word, friendIn(said).word)

/** 답이 없으면 이만큼(ms) 기다렸다가 말로 돕고, 또 이만큼 기다렸다가 사진을 건다 */
const HELP_MS = 15000
type Ask = {
  lines: (said: Said) => string[]
  /** 그린 것이 제 이름을 묻는 말과, 그래도 모를 때 부르는 말 */
  drew: string
  unknown: string
  /** 이미 찬 별 */
  stars: number
  /** 답한 뒤에 갈 곳 */
  next: string
  /** 보기. 앞의 둘로 돕고, 사진도 그 둘부터 건다 */
  hints: Question['hints']
  /** 보기를 들려주는 말. 없으면 "~일까요?" */
  help?: (keyword: string) => string
}
const ASKS: Record<string, Ask> = {
  [FOREST.meet]: {
    lines: () => ['덤불 뒤에', '누가 있을까요?'], drew: '나는 누구일까요?', unknown: '새 친구', stars: 0, next: FOREST.met,
    hints: [{ key: 'rabbit', keyword: '토끼' }, { key: 'bird', keyword: '새' }, { key: 'squirrel', keyword: '다람쥐' }, { key: 'dog', keyword: '강아지' }],
  },
  [FOREST.seek]: {
    lines: (said) => [josa(friendIn(said).word, '이', '가'), '무엇을 찾고 있을까요?'], drew: '이것은 무엇일까요?', unknown: '이것', stars: 1, next: FOREST.sought,
    hints: [{ key: 'star', keyword: '별' }, { key: 'gift', keyword: '선물 상자' }, { key: 'carrot', keyword: '당근' }, { key: 'key', keyword: '열쇠' }],
  },
  [FOREST.cross]: {
    lines: () => ['어떻게', '언덕을 넘을까요?'], drew: '이것은 무엇일까요?', unknown: '이것', stars: 2, next: FOREST.crossed, help: (keyword) => `${keyword}로 넘을까요?`,
    hints: [{ key: 'ladder', keyword: '사다리' }, { key: 'hot_air_balloon', keyword: '열기구' }, { key: 'spaceship', keyword: '로켓' }, { key: 'balloon', keyword: '풍선' }],
  },
}
/** 이야기 속 질문의 수. 갈 곳을 고른 것은 세지 않는다 */
const QUESTIONS = 3
/** 들려주는 장면: 말과, 지금까지 찬 별과, 다 말하면 갈 곳 */
const TELLS: Record<string, { lines: (said: Said) => string[]; stars: number; next?: string }> = {
  [FOREST.met]: { lines: (said) => ['덤불 뒤에서', `${josa(friendIn(said).word, '이', '가')} 나왔어요!`], stars: 1, next: FOREST.metMore },
  [FOREST.metMore]: { lines: () => ['두리번두리번,', '무언가 찾고 있어요!'], stars: 1, next: FOREST.seek },
  [FOREST.sought]: { lines: (said) => [`${josa(friendIn(said).word, '이', '가')} ${josa(goalIn(said).word, '을', '를')}`, '찾고 있대요!'], stars: 2, next: FOREST.soughtMore },
  [FOREST.soughtMore]: { lines: () => ['우리 함께', '찾아봐요!'], stars: 2, next: FOREST.hill },
  [FOREST.hill]: { lines: () => ['커다란 언덕이', '나타났어요!'], stars: 2, next: FOREST.climb },
  [FOREST.climb]: { lines: (said) => [`${josa(friendIn(said).word, '이', '가')} 먼저`, '올라가요!'], stars: 2, next: FOREST.slip },
  [FOREST.slip]: { lines: (said) => triedBy(said).lines, stars: 2, next: FOREST.cross },
  [FOREST.crossed]: { lines: (said) => waysIn(said)[0], stars: 3, next: FOREST.crossedMore },
  [FOREST.crossedMore]: { lines: (said) => waysIn(said).at(-1)!, stars: 3, next: FOREST.walk },
  [FOREST.walk]: { lines: () => ['언덕을 넘어서', '타박타박 걸어가요!'], stars: 3, next: FOREST.hide },
  [FOREST.hide]: { lines: (said) => [`${josa(goalName(said), '이', '가')} 어디 ${Object.hasOwn(FAMILY, goalIn(said).word) ? '있을까요?' : '숨었을까요?'}`, `${josa(goalIn(said).word, '을', '를')} 찾아서 눌러 봐요!`], stars: 3, next: FOREST.found },
  [FOREST.found]: { lines: (said) => ['버섯 숲에서', `${josa(goalName(said), '을', '를')} 찾았어요!`], stars: 3, next: FOREST.dance },
  [FOREST.dance]: { lines: (said) => [josa(friendIn(said).word, '이', '가'), '빙글빙글 춤을 춰요!'], stars: 3, next: FOREST.end },
  [FOREST.end]: { lines: () => ['우리는 집에', '잘 돌아왔어요!'], stars: 3, next: FOREST.endMore },
  // shortcut: 마지막 말 뒤에 갈 곳이 아직 정해지지 않아 여기에 머문다. 정해지면 next를 적는다
  [FOREST.endMore]: { lines: () => ['다음에 또', '놀러 가요!'], stars: 3 },
}
/** 찾던 것을 누르지 않을 때 도와주는 말의 둘째 조각 */
const BEHIND = '숨어 있어요!'
/** 그 화면이 든 묻는 장면. 내 차례, 팻말, 사진처럼 뒤에 이름이 더 붙은 화면도 찾는다 */
const askIn = (id: string) => Object.keys(ASKS).find((ask) => id.startsWith(ask))

/** 앱에 그림이 있는 친구와 물건. 물건은 사진으로 걸던 그림(hint-)을 쓴다 */
const FRIENDS: Record<string, string> = { 토끼: 'rabbit_home', 새: 'helper_bird', 강아지: 'helper_dog', 다람쥐: 'squirrel', 거북이: 'tortoise_left' }
const THINGS: Record<string, string> = {
  별: 'star', 선물: 'gift', 상자: 'gift', 당근: 'carrot', 열쇠: 'key', 꽃: 'flower', 버섯: 'mushroom', 우산: 'umbrella', 풍선: 'balloon', 자전거: 'bicycle', 자동차: 'car', 버스: 'bus',
  깃털: 'feather', 무지개: 'rainbow', 나비: 'butterfly', 고래: 'whale', 북: 'drum', 베개: 'pillow', 방패: 'shield', 지팡이: 'wand', 썰매: 'sled', 돛단배: 'sailboat', 조랑말: 'pony',
  나뭇잎: 'leaf', 나뭇가지: 'branch', 로켓: 'spaceship', 우주선: 'spaceship', 열기구: 'hot_air_balloon', 사다리: 'ladder',
}
/** 만난 친구의 가족은 친구의 그림으로 보여 준다. 수는 찾았을 때 친구보다 큰 정도 */
const FAMILY: Record<string, number> = { 엄마: 1.6, 아빠: 1.6, 동생: 0.6 }
const lastWord = (word: string) => word.split(' ').at(-1)!
/** 찾은 것을 부르는 말. 가족은 누구의 가족인지 붙인다. "새 엄마"는 다른 뜻이 되므로 새만 붙이지 않는다 */
const goalName = (said: Said) => {
  const [{ word: friend }, { word }] = [friendIn(said), goalIn(said)]
  return Object.hasOwn(FAMILY, word) && lastWord(friend) !== '새' ? `${friend} ${word}` : word
}

/** 친구가 먼저 언덕을 넘어 보는 모습: 발끝, 키, 기운 정도(도), 말, 둘레에 그리는 줄(무대 좌표) */
type Tried = { x: number; y: number; h: number; turn: number; lines: string[]; marks: string }
const SLIP: Tried = { x: 872, y: 485, h: 200, turn: -14, lines: ['아이쿠,', '자꾸 미끄러져요!'], marks: 'M985 250l20-26M1010 292l28-18M1000 338l32-8' }
const WIND: Tried = { x: 755, y: 312, h: 165, turn: -16, lines: ['바람이 너무 세요!', '아이쿠, 자꾸 밀려나요!'], marks: 'M1010 210H880q-32 0-32-24t24-22q18 2 18 18M1040 250H850M1000 292H880q-26 0-26 22t20 20q15-2 15-16' }
const HOP: Tried = { x: 770, y: 360, h: 200, turn: -8, lines: ['언덕이 너무 높아요!', '폴짝 뛰어도 안 닿아요!'], marks: 'M735 520Q738 350 775 385' }
/** 나는 친구와 뛰는 친구. 나머지는 걷는 친구로 본다 */
const TRIED: Record<string, Tried> = { 새: WIND, 나비: WIND, 벌: WIND, 독수리: WIND, 부엉이: WIND, 토끼: HOP, 개구리: HOP, 캥거루: HOP }
// shortcut: 처음 보는 친구는 모두 미끄러진다. 친구가 걷는지 나는지를 AI가 알려 주면 여기서 고른다
const triedBy = (said: Said) => TRIED[lastWord(friendIn(said).word)] ?? SLIP

/** 답을 보여 주는 그림과 그 크기: 아이가 그린 그림, 앱에 있는 그림, 둘 다 없으면 종이 글자(paperLetters가 쓰는 높이) */
const bodyOf = ({ word, art }: Answer): Body => {
  if (art) return { k: `${ART_KEY}~${art.n}`, w: art.box[2], h: art.box[3] }
  const cast = CAST[FRIENDS[lastWord(word)]]
  // 다람쥐만 왼쪽을 보고 있어 가는 쪽을 보게 뒤집는다
  if (cast) return { k: cast.key, w: cast.w, h: cast.h, flip: cast.key === 'cast-squirrel' }
  const thing = THINGS[lastWord(word)]
  // shortcut: 앱에 없는 것을 AI가 그리게 하려면 서버에 부를 곳이 있어야 한다. 생기면 guestArt의 paint로 받아 세운다
  return thing ? { k: `hint-${thing}`, w: 400, h: 380 } : { say: word, w: 300, h: Math.min(200, 330 / word.length) }
}
/** 찾는 것의 그림과, 버섯 숲부터 커지는 정도 */
const goalOf = (said: Said): [Body, number?] => {
  const goal = goalIn(said)
  const friend = bodyOf(friendIn(said))
  // 종이 글자인 친구는 이름이 두 번 나오므로 찾는 것을 그대로 적는다
  const family = goal.art || !friend.k ? undefined : FAMILY[lastWord(goal.word)]
  return [family ? friend : bodyOf(goal), family]
}
/** 층의 자리 안에 그림을 비율대로 세운다. 바닥과 가운데를 맞추고, grow만큼 키운다 */
const fit = (L: Layer, { w, h, k, say, flip }: Body, grow = 1): Layer => {
  const size = Math.min(L.w / w, L.h / h) * grow
  return { ...L, k, say, flip, x: L.x + (L.w - w * size) / 2, y: L.y + L.h - h * size, w: w * size, h: h * size }
}

/** 발끝 가운데(x, y)에서 이 크기까지 서는 자리 */
const spot = (n: string, id: string, x: number, y: number, w: number, h: number): Layer => ({ n, id, p: '장면', x: x - w / 2, y: y - h, w, h })
const GOAL = '찾는 것'
/** 집에서 가족이 서는 자리. 버섯 숲에서 찾았을 때와 같은 크기다 */
const FAMILY_HOME = { x: 852, y: 402, w: 200, h: 170 }
const mate = (x: number, y = 572) => spot(MATE, 'forest-friend', x, y, 220, 200)
/** 아이의 그림을 보여 주는 자리. 이름을 물을 때는 말풍선 안(friends/draw.ts의 대화창과 같은 자리)이고, 말풍선이 없는 말하는 중에는 오른쪽이다 */
const DRAWN: Layer = { ...spot('그린 그림', 'forest-drawn', 1048, 518, 224, 212), p: '화면 요소' }
// 이름이 "내레이션"으로 끝나면 말풍선과 함께 올라온다 (screen-player/kind.ts)
const ASKER: Layer = { ...spot('그린 그림 내레이션', 'forest-asker', 832, 791, 205, 208), p: '화면 요소' }

const piece = (n: string, name: string, stage: 'forest' | 'mushroom' = 'forest'): Layer => {
  const [, x, y, w, h] = ROWS[stage].find(([one]) => one === name)!
  return { n, id: `forest-${name}`, p: '화면 요소', k: `stage-${stage}-${name}`, x, y, w, h }
}
/** 누가 숨은 덤불. 앞의 버섯도 함께 밝게 남는다 */
const BUSH = piece('숨은 덤불', 'bush2')
const DARK = '어두운 층'
/** 친구가 찾는 것을 떠올리는 구름 */
const WISH = 'forest-wish'
const CLOUD: Layer[] = [{ n: '생각 구름', id: 'forest-cloud', p: '장면', k: 'forest-cloud', x: 720, y: 165, w: 340, h: 184.7 }, spot(GOAL, WISH, 901, 308, 170, 112)]

/** 길을 막은 언덕. 넘고 나면 왼쪽으로 지나간다. 주인공의 뒤에 선다 */
const hill = (x: number): Layer => ({ n: '언덕', id: 'forest-hill', p: '장면', k: 'forest-hill', x, y: 112, w: 600, h: 488 })
const BRIGHT_HILL: Layer = { ...hill(685), n: '넘을 언덕', id: 'forest-hill-bright', p: '화면 요소' }
/** 언덕을 넘는 모습이 들어갈 자리. 주인공의 그림을 쥐고 있다가 답에 맞는 층들로 바뀐다 */
const CROSSING = '언덕 넘기'

/** 숲길. 무대는 "바탕 그림~무대 이름"이고 조각은 종이 무대가 세운다 (popup.ts) */
const ROAD = 'stage-race-path~race_path'
const MUSHROOMS = 'stage-forest~mushroom_forest'
const VILLAGE = 'story-v-sky~place_village'
const FOUND = 'forest-goal'
/** 버섯 뒤에 숨은 것과, 무대의 버섯을 그 앞에 다시 세운 것. 아래에서 위 순서다 */
const HIDDEN = spot('숨은 것', 'forest-hidden', 0, 0, 0, 0)
const COVERS = ['mid-cream', 'big-purple', 'baby-cream', 'baby-red'].map((name): Layer => ({ ...piece(`가린 버섯 ${name}`, name, 'mushroom'), p: '장면' }))
/** 버섯의 왼쪽 끝이 숨은 것을 가리기 시작하는 x */
const EDGE = 880
/** 왼쪽 반이 넘게 보이도록 숨긴다. 작은 것은 중간 버섯 뒤, 가족처럼 커진 것은 큰 버섯 뒤다 */
const tuck = (body: Body, big: boolean): Layer => {
  const [w, h, foot] = big ? [300, 330, 566] : [200, 130, 505]
  const L = fit({ ...HIDDEN, y: foot - h, w, h, turn: big ? undefined : -16 }, body)
  return { ...L, x: EDGE - L.w * 0.45 }
}
/** 누르는 자리: 숨은 것과 그 앞의 버섯들. 어느 버섯을 눌러도 찾은 것이다 */
const SEEK_BOX = [735, 150, 445, 440]
/** 장면마다의 무대(없으면 도착한 숲), 주인공의 발끝, 주인공의 뒤와 앞에 서는 것. crosses면 언덕을 넘는 모습이 대신 선다. glow는 어두운 층 위에 밝게 남는 것 */
const SCENES: Record<string, { stage?: string; hero?: number; back?: Layer[]; things?: Layer[]; glow?: Layer[]; crosses?: boolean }> = {
  [FOREST.meet]: { glow: [BUSH, piece('덤불 앞 버섯', 'mushroom')] },
  [FOREST.met]: { things: [mate(822)] },
  [FOREST.metMore]: { things: [mate(822)] },
  // 버튼에 가리지 않는 오른쪽 자리
  [FOREST.seek]: { stage: ROAD, hero: 480, glow: [spot(MATE, 'forest-friend', 1068, 545, 196, 190)] },
  [FOREST.sought]: { stage: ROAD, hero: 480, things: [mate(672), ...CLOUD] },
  [FOREST.soughtMore]: { stage: ROAD, hero: 480, things: [mate(672), ...CLOUD] },
  [FOREST.hill]: { stage: ROAD, hero: 400, back: [hill(685)], things: [mate(590)] },
  [FOREST.climb]: { stage: ROAD, hero: 480, back: [hill(685)], things: [mate(760, 545)] },
  [FOREST.slip]: { stage: ROAD, hero: 600, back: [hill(685)], things: [mate(SLIP.x, SLIP.y)] },
  [FOREST.cross]: { stage: ROAD, hero: 480, back: [hill(685)], things: [mate(672)], glow: [BRIGHT_HILL] },
  [FOREST.crossed]: { stage: ROAD, back: [hill(685)], crosses: true },
  [FOREST.crossedMore]: { stage: ROAD, back: [hill(685)], crosses: true },
  [FOREST.walk]: { stage: ROAD, hero: 640, back: [hill(-85)], things: [mate(837)] },
  [FOREST.hide]: { stage: MUSHROOMS, hero: 430, things: [mate(617, 580), HIDDEN, ...COVERS] },
  [FOREST.found]: { stage: MUSHROOMS, hero: 430, things: [mate(617, 580), spot(GOAL, FOUND, 830, 572, 200, 170)] },
  [FOREST.dance]: { stage: MUSHROOMS, hero: 430, things: [mate(617, 580), spot(GOAL, FOUND, 830, 572, 200, 170)] },
  [FOREST.end]: { stage: VILLAGE, hero: 510, things: [mate(702), spot(GOAL, FOUND, 850, 558, 130, 110)] },
  [FOREST.endMore]: { stage: VILLAGE, hero: 510, things: [mate(702), spot(GOAL, FOUND, 850, 558, 130, 110)] },
}

/** addPlaces 다음, 나가기 확인과 멈춤과 말하기를 붙이기 전에 부른다 */
export function addForest(screens: Record<string, ScreenDef>, flow: Flow) {
  const { start, question } = TALE_SCREEN.hood
  const [ground, ...hero] = screens[PLACE_ARRIVE].layers.filter((L) => L.p === '배경' || L.p === '장면')
  const from = (id: string, name: string) => screens[id].layers.find((L) => L.n === name)!
  const [frame, dim, home, music, talk, draw, line, pause] = [...['종이 틀', DARK, '홈', '음악'].map((n) => from(question, n)), ...['말할래!', '그릴래!', BUBBLE].map((n) => from(PLACE_ASK, n)), from(start, '멈춤')]
  const hot = (L: Layer, a: Action[]): Hot => ({ id: L.id, n: L.n, layer: L.id, box: boxOf(L), on: click(a) })
  /** 도착한 주인공의 발끝. 그늘도 함께 옮긴다 */
  const foot = hero.at(-1)!.x + hero.at(-1)!.w / 2
  const crossing: Layer = { ...hero.at(-1)!, n: CROSSING, id: 'forest-crossing' }
  for (const [id, { stage, hero: x = foot, back = [], things = [], glow = [], crosses }] of Object.entries(SCENES)) {
    const tell = TELLS[id]
    const top = tell ? [frame, home, starBand(from(start, STAR), tell.stars, QUESTIONS), pause, music, line] : [frame, dim, ...glow, home, music, talk, draw, line]
    // 말풍선을 누르면 기다리지 않고 넘어간다. 숨은 것은 찾아서 눌러야 한다
    const skip: Hot[] = id === FOREST.hide ? [{ id: HIDDEN.id, n: HIDDEN.n, layer: HIDDEN.id, box: SEEK_BOX, on: click(go(FOREST.found)) }] : tell?.next ? [{ id: line.id, n: '다음 이야기', layer: line.id, box: [219, 622, 756, 188], on: click(go(tell.next)) }] : []
    // 아직 화면 번호가 없다
    screens[id] = { id, code: '', name: '숲 이야기', bg: screens[question].bg, layers: [{ ...ground, k: stage ?? ground.k }, ...back, ...(crosses ? [crossing] : hero.map((L) => ({ ...L, x: L.x + x - foot }))), ...things, ...top] }
    flow.screens[id] = { hots: [hot(home, go(SCREEN.leaveAsk)), hot(music, [{ toggle: 'music' }]), ...(tell ? [hot(pause, go(SCREEN.rest)), ...skip] : [hot(talk, go(SCREEN.turn)), hot(draw, go(DRAW.blank))])] }
  }
}

/** 말하기 화면을 만든(addTalks) 다음, 그 버튼을 베끼는 팻말과 사진을 만들기 전에 부른다 */
export function linkForest(flow: Flow) {
  for (const [ask, { next }] of Object.entries(ASKS)) {
    // 말하기 화면들은 누를 곳 하나를 함께 쓰므로 고치지 않고 새로 만든다
    const screen = flow.screens[talkingOf(ask)]
    screen.hots = screen.hots.map((hot) => (hot.n === '다 했어요!' ? { ...hot, on: click(go(next)) } : hot))
  }
}

/** 도와줄 때 하는 말 */
const helpOf = (ask: string) => ASKS[ask].hints.slice(0, 2).map(({ keyword }) => ASKS[ask].help?.(keyword) ?? `${keyword}일까요?`)

/** 아이의 답을 기억해 장면의 말과 그림에 담는다. heard는 지금까지 알아들은 말, art는 마지막에 그린 그림, short는 말풍선에 들어가게 줄이는 일이다 */
export function createForest(heard: () => string | null | undefined, art: () => GuestArt | undefined, short: (heard: string) => string | undefined = (word) => word) {
  let said: Said = {}
  /** 지금 묻는 것. 같은 물음인 동안에는 같은 것을 돌려준다 (askBack.ts). 그린 것의 이름은 다른 물음이다 */
  let asked: { ask: string; naming: boolean; question: Question } | undefined
  /** 묻는 중인 장면. 답하러 그림판에 가 있는 동안에도 남는다 */
  let asking: string | undefined
  /** 답이 없어 말로 돕고 있다 */
  let helping = false
  /** 그린 것이 누구인지 듣는 중이다 */
  let naming = false
  /** 지금 화면 */
  let at: string | null = null
  /** 그 화면에 들어갈 때의 답. 들어가기 전에 그림을 받을 때도 같은 답을 쓴다 */
  const answersAt = (id: string): Said => {
    if (id === PLACE_ARRIVE) return {}
    const answered = asking && ASKS[asking].next === id && (isDraw(at) || askIn(at ?? ''))
    return answered ? { ...said, [asking!]: { word: short(heard() ?? '') || ASKS[asking!].unknown, heard: heard(), art: naming || isDraw(at) ? art() : undefined } } : said
  }
  /** 들려주는 말. 숨은 것을 찾지 못하면 어디인지 알려 준다 */
  const tellOf = (id: string, said: Said) => (helping && at === FOREST.hide && id === at ? [`${josa(goalName(said), '이', '가')} 버섯 뒤에`, BEHIND] : TELLS[id].lines(said))
  const isDraw = (id: string | null) => !!id && DRAW_IDS.includes(id)
  return {
    asking: () => !!asking,
    naming: () => naming,
    /** 그 화면에서 묻는 것 */
    asked(id: string | null) {
      const ask = isDraw(id) ? asking : askIn(id ?? '')
      if (!ask) return
      if (asked?.ask !== ask || asked.naming !== naming) asked = { ask, naming, question: { text: ASKS[ask].lines(said).join(' '), hints: ASKS[ask].hints } }
      return asked
    },
    /** 물음에 답하면 갈 곳 */
    next: (scene = asking): string | undefined => ASKS[scene ?? '']?.next,
    /** 답을 마치고 가는 곳인지 */
    answers: (to: string) => Object.values(ASKS).some(({ next }) => next === to),
    /** 그림판은 옛날 동화와 함께 쓴다. 숲에서 왔으면 숲으로 돌아가고, 다 그렸는데 이름(named)을 모르면 먼저 묻는다 */
    reroute(to: string, from: string | null, named: boolean) {
      // 한마디로 넘는 방법에는 둘째 장면이 없다
      if (to === FOREST.crossedMore && waysIn(said).length < 2) return FOREST.walk
      if (!asking || !isDraw(from) || isDraw(to)) return to
      const done = cloudStepOf(to) === 'cloud'
      naming = done && !named
      if (done && named) return ASKS[asking].next
      return naming || to === turnOf(talkScene(to)) ? turnOf(asking) : asking
    },
    /** 화면이 바뀐다 */
    entered(id: string) {
      said = answersAt(id)
      const ask = askIn(id)
      helping = (!!ask || id === FOREST.hide) && id === at
      if (!ask || ask === id) naming = false
      if (!isDraw(id)) asking = ask
      at = id
    },
    /** 소리 내어 할 말과, 다 말하면(wait만큼 답이 없으면) 갈 곳. times만큼 되풀이한 뒤에 간다 */
    line(id: string): { text: string; next?: string; wait?: number; times?: number } | undefined {
      // 그린 것의 이름은 한 번 더 묻고, 그래도 말이 없으면 "새 친구"로 이어 간다
      if (naming && asking && id === turnOf(asking)) return { text: `${ASKS[asking].drew} 말해 봐요!`, next: ASKS[asking].next, wait: HELP_MS, times: 2 }
      if (ASKS[id]) return { text: (helping ? helpOf(id) : ASKS[id].lines(said)).join(' '), next: helping ? photosOf(id) : id, wait: HELP_MS }
      // 도와줘도 누르지 않으면 콩이가 찾아 준다
      if (id === FOREST.hide) return { text: tellOf(id, said).join(' '), next: helping ? FOREST.found : id, wait: HELP_MS }
      return TELLS[id] && { text: TELLS[id].lines(said).join(' '), next: TELLS[id].next }
    },
    dress(def: ScreenDef): ScreenDef {
      const now = answersAt(def.id)
      const scene = def.id.replace(/-(leave|rest)$/, '')
      const put = (layers: Layer[], lines: string[]) => layers.flatMap((L) => {
        if (L.n === BUBBLE) return { ...L, ...(scene === FOREST.slip && { k: 'say-bubble-worry' }), txt: lines.join(' / ') }
        if (L.n === MATE) {
          const { x, y, h } = triedBy(now)
          return fit(scene === FOREST.slip ? { ...L, x: x - L.w / 2, y: y - h, h } : L, bodyOf(friendIn(now)))
        }
        if (L.n === GOAL) {
          const [body, grow] = goalOf(now)
          const goal = fit(grow && scene.startsWith(FOREST.end) ? { ...L, ...FAMILY_HOME } : L, body, L.id === FOUND ? grow : 1)
          // 커진 가족이 옆의 친구를 가리지 않게 한다
          return L.id === FOUND ? { ...goal, x: Math.max(goal.x, 715) } : goal
        }
        if (L.n === HIDDEN.n) {
          const [body, grow = 1] = goalOf(now)
          return tuck(body, grow > 1)
        }
        if (L.n !== CROSSING) return L
        const [way, answer] = [wayIn(now), saidAt(now, FOREST.cross)]
        return crossLayers(way, { hero: L, friend: bodyOf(friendIn(now)), thing: answer.art || way === 'grow' ? bodyOf(answer) : undefined }, scene === FOREST.crossed ? 0 : 1)
      })
      const ask = askIn(def.id)
      if (ask) {
        const lines = naming ? [ASKS[ask].drew, '말해 봐요!'] : helping && def.id === ask ? helpOf(ask) : ASKS[ask].lines(now)
        const mine = naming && talkScene(def.id) !== def.id && art()
        const layers = put(mine ? [...def.layers, fit(def.id === turnOf(ask) ? ASKER : DRAWN, bodyOf({ word: '', art: mine }))] : def.layers, lines)
        // 그린 것이 말풍선에서 직접 묻는다. 아직 이름이 없어 이름표는 "?"다
        return { ...def, layers: naming ? layers.map((L) => (L.n === BUBBLE ? { ...L, k: 'say-bubble-mine', say: { name: '?', lines } } : L)) : layers }
      }
      if (asking && isDraw(def.id)) {
        const { lines, stars } = ASKS[asking]
        const text = lines(now).join(' ')
        // 쪽지는 옛날 동화의 장면이라 뺀다
        return { ...def, layers: def.layers.filter((L) => L.n !== '이야기 장면 쪽지').map((L) => (L.n === STAR ? starBand(L, stars, QUESTIONS) : L.n === '안내 띠' ? { ...L, k: 'say-strip', say: text, txt: text } : L)) }
      }
      return TELLS[scene] ? { ...def, layers: put(def.layers, tellOf(scene, now)) } : def
    },
  }
}

/** 덤불이 흔들릴 때 둘레에 그리는 떨림 줄 */
const SHAKE = '<svg viewBox="0 0 262 160" fill="none" stroke="#fff6e2" stroke-width="8" stroke-linecap="round"><path d="M14 92q-12 18-2 38M32 50q-18 10-22 26M108 24q4-12 0-22M184 30q12-8 16-20M224 62q12-4 20-12"/></svg>'
/** 바스락바스락 흔들리고 잠깐 쉰다. lean은 기우는 정도(도) */
const rustle = (lean: number): Keyframe[] => [0, -lean, lean, -lean, lean, 0, 0].map((turn, i) => ({ rotate: `${turn}deg`, offset: [0, 0.08, 0.18, 0.28, 0.38, 0.46, 1][i] }))
/** 숨은 곳(제자리에서 x만큼 옆)에서 폴짝 뛰어나온다. size는 처음 크기 */
const jumpOut = (x: number, size: number): Keyframe[] => [{ opacity: 1, translate: `${x}px -10px`, scale: size }, { opacity: 1, translate: `${x / 2}px -150px`, scale: (size + 1.2) / 2, offset: 0.5 }, { opacity: 1, translate: '0 0', scale: 1 }]
/** 두리번두리번 돌아본다 */
const LOOK: Keyframe[] = [1, 1, -1, -1, 1, 1].map((x, i) => ({ scale: `${x} 1`, offset: [0, 0.2, 0.26, 0.6, 0.66, 1][i] }))

/** 몽글 커지며 나타난다 */
const POP: Keyframe[] = [{ opacity: 0, scale: 0.4 }, { opacity: 1, scale: 1.08, offset: 0.7 }, { opacity: 1, scale: 1 }]

/** 타박타박 걷는다 */
const STEPS: Keyframe[] = Array.from({ length: 13 }, (_, i) => ({ translate: `0 ${i % 2 ? -9 : 0}px`, rotate: `${i % 2 ? (i % 4 === 1 ? 3 : -3) : 0}deg` }))
/** 언덕을 넘으려다 되돌아온다. 기운 정도는 층에 적혀 있어 여기서는 자리만 옮긴다 */
const TRY: Record<'slip' | 'wind' | 'hop', Keyframe[]> = {
  slip: [{ translate: '0 0' }, { translate: '34px -62px', offset: 0.45 }, { translate: '36px -60px', offset: 0.55 }, { translate: '-34px 52px', offset: 0.88 }, { translate: '0 0' }],
  wind: [{ translate: '0 0' }, { translate: '58px -8px', offset: 0.35 }, { translate: '-74px 14px', offset: 0.75 }, { translate: '0 0' }],
  hop: [{ translate: '-14px 200px' }, { translate: '-14px 200px', offset: 0.12 }, { translate: '0 0', offset: 0.5 }, { translate: '-30px 60px', offset: 0.68 }, { translate: '-14px 200px', offset: 0.9 }, { translate: '0 0' }],
}
/** 빙글빙글 돌며 통통 뛴다 */
const DANCE: Keyframe[] = Array.from({ length: 9 }, (_, i) => ({ scale: `${i % 4 === 2 ? -1 : i % 2 ? 0.12 : 1} 1`, translate: `0 ${i % 2 ? -26 : 0}px` }))

const MOVING = 'forest'
/** 숲 이야기의 화면에 움직임을 건다. 새로 띄웠거나 이어 그린 뒤에 부른다 */
export function moveForest(view: View, id: string) {
  const bush = id === FOREST.meet && view.find(BUSH.id)
  if (bush) {
    // 말로 도울 때는 더 크게 흔들린다
    const lean = view.named(BUBBLE)?.L.txt === helpOf(id).join(' / ') ? 9 : 4
    if (!bush.g.querySelector('svg')) bush.g.insertAdjacentHTML('beforeend', SHAKE)
    bush.g.classList.add('kid-hiding')
    for (const el of calm ? [] : bush.g.children) for (const one of el.getAnimations()) one.cancel()
    for (const el of calm ? [] : bush.g.children) el.animate(el === bush.i ? rustle(lean) : [{ opacity: 1 }, { opacity: 1, offset: 0.42 }, { opacity: 0, offset: 0.5 }, { opacity: 0 }], { duration: 2000, iterations: Infinity, easing: 'ease-in-out' })
  }
  view.find(BRIGHT_HILL.id)?.g.classList.add('kid-hiding')
  // 숨은 것을 누르지 않으면 가린 버섯과 함께 빛난다
  const hidden = view.find(HIDDEN.id)
  const lost = !!hidden && !!view.named(BUBBLE)?.L.txt?.endsWith(BEHIND)
  for (const one of hidden ? [hidden, view.find(COVERS[hidden.L.turn ? 0 : 1].id)] : []) one?.g.classList.toggle('kid-hiding', lost)
  moveCrossing(view)
  const [friend, hero] = [view.named(MATE), view.named('주인공 / 도착한 친구')]
  friend?.g.classList.toggle('kid-hiding', id === FOREST.seek)
  // 이어 그린 화면에서는 앞 장면의 움직임도 남아 있다
  if (!calm) for (const el of [friend?.g, friend?.i, hero?.i]) for (const old of el?.getAnimations() ?? []) if (old.id === MOVING) old.cancel()
  const climbing = view.find('forest-hill')
  climbing?.g.querySelector('svg')?.remove()
  const slipping = id.startsWith(FOREST.slip) && climbing && friend
  // 이어 그린 화면에서는 앞의 기울기가 남아 있으므로 늘 새로 정한다
  const tried = Object.values({ SLIP, WIND, HOP }).find(({ lines }) => lines.join(' / ') === view.named(BUBBLE)?.L.txt) ?? SLIP
  if (friend) friend.i.style.rotate = slipping ? `${tried.turn}deg` : ''
  if (slipping) climbing.g.insertAdjacentHTML('beforeend', `<svg viewBox="0 0 1194 834" fill="none" stroke="#fff6e2" stroke-width="8" stroke-linecap="round" stroke-linejoin="round" ${tried === HOP ? 'stroke-dasharray="4 20"' : ''} style="position:absolute;left:${-climbing.L.x}px;top:${-climbing.L.y}px;width:1194px;height:834px"><path d="${tried.marks}"/></svg>`)
  if (!friend || calm) return
  const move = (el: Element | undefined, frames: Keyframe[], duration: number, more: KeyframeAnimationOptions = {}) => el?.animate(frames, { id: MOVING, duration, easing: 'ease-in-out', ...more })
  if (id === FOREST.met) move(friend.g, jumpOut(230, 0.5), 700, { easing: 'ease-out' })
  // 종이 글자는 뒤집으면 읽을 수 없다
  const flips = !friend.L.say
  if (id === FOREST.metMore) move(friend.g, flips ? LOOK : STEPS, 2200)
  // 구름이 몽글 떠오른 뒤에 찾는 것이 나타난다
  if (id === FOREST.sought) CLOUD.forEach((L, i) => move(view.find(L.id)?.g, POP, 480, { delay: 500 + i * 380, easing: 'ease-out', fill: 'backwards' }))
  if (id === FOREST.hill && climbing) {
    climbing.g.style.transformOrigin = '50% 100%'
    move(climbing.g, STAND, 700, { delay: 200, easing: 'ease-out', fill: 'backwards' })
  }
  if (id === FOREST.climb) move(friend.i, STEPS, 1500)
  if (slipping && id === FOREST.slip) {
    move(friend.i, TRY[tried === WIND ? 'wind' : tried === HOP ? 'hop' : 'slip'], 1500, { iterations: 2 })
    move(climbing.g.querySelector('svg')!, [{ opacity: 0 }, { opacity: 1 }, { opacity: 0.35 }, { opacity: 1 }], 2000)
  }
  if (id === FOREST.walk) for (const one of [hero, friend]) move(one?.i, STEPS, 2400, { delay: one === friend ? 130 : 0 })
  // 버섯이 다 선 뒤에 그 뒤에서 나타난다. 가린 버섯이 먼저 다 보여야 숨은 것이 비치지 않는다
  if (id === FOREST.hide && !lost) for (const { id: one } of [HIDDEN, ...COVERS]) move(view.find(one)?.g, [{ opacity: 0 }, { opacity: 1 }], 300, { delay: one === HIDDEN.id ? 1600 : 1300, fill: 'backwards' })
  if (id === FOREST.found) move(view.find(FOUND)?.g, jumpOut(40, 0.8), 700, { easing: 'ease-out' })
  if (id === FOREST.dance) {
    move(friend.g, flips ? DANCE : STEPS, 2600)
    move(hero?.i, STEPS, 2600)
  }
}
