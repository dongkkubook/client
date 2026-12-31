// 자유 동화의 숲 이야기: 도착한 숲에서 이어지는 장면들. 서버의 장면 없이, 정해 둔 말에 아이의 답을 끼운다. Figma에는 아직 없다.
import { boxOf, click, go } from '../../screen-player/actions'
import { calm } from '../../screen-player/calm'
import { FOREST, PLACE_ARRIVE, PLACE_ASK, SCREEN, TALE_SCREEN } from '../../figma/ids'
import type { Action, Flow, Hot, Layer, ScreenDef } from '../../screen-player/types'
import type { View } from '../../screen-player/view'
import { cloudStepOf } from './cloudScreens'
import { DRAW, DRAW_IDS } from '../drawing'
import { ART_KEY, type GuestArt } from './guest'
import type { Question } from './askBack'
import { CAST } from './cast'
import { BUBBLE, MATE, STAR, starBand } from './live'
import { josa, photosOf } from './photoPick'
import { ROWS } from './popupStages'
import { talkingOf, talkScene, turnOf } from './talk'

/** 아이의 답. art는 그려서 답했을 때의 그림 */
type Answer = { word: string; art?: GuestArt }
/** 묻는 장면 → 답 */
type Said = Partial<Record<string, Answer>>
/** 묻는 장면의 답. 아직 없거나 못 알아들었으면 부를 말만 있다 */
const saidAt = (said: Said, ask: string): Answer => said[ask] ?? { word: ASKS[ask].unknown }
const friendIn = (said: Said) => saidAt(said, FOREST.meet)
const goalIn = (said: Said) => saidAt(said, FOREST.seek)

/** 답이 없으면 이만큼(ms) 기다렸다가 말로 돕고, 또 이만큼 기다렸다가 사진을 건다 */
const HELP_MS = 15000
type Ask = {
  lines: (said: Said) => string[]
  /** 그린 것의 이름을 묻는 말과, 그래도 모를 때 부르는 말 */
  drew: string
  unknown: string
  /** 이미 찬 별 */
  stars: number
  /** 답한 뒤에 갈 곳 */
  next: string
  /** 보기. 앞의 둘로 돕고, 사진도 그 둘부터 건다 */
  hints: Question['hints']
}
const ASKS: Record<string, Ask> = {
  [FOREST.meet]: {
    lines: () => ['덤불 뒤에', '누가 있을까요?'], drew: '누구를 그렸나요?', unknown: '새 친구', stars: 0, next: FOREST.met,
    hints: [{ key: 'rabbit', keyword: '토끼' }, { key: 'bird', keyword: '새' }, { key: 'squirrel', keyword: '다람쥐' }, { key: 'dog', keyword: '강아지' }],
  },
  [FOREST.seek]: {
    lines: (said) => [josa(friendIn(said).word, '이', '가'), '무엇을 찾고 있을까요?'], drew: '무엇을 그렸나요?', unknown: '이것', stars: 1, next: FOREST.sought,
    hints: [{ key: 'star', keyword: '별' }, { key: 'gift', keyword: '선물 상자' }, { key: 'carrot', keyword: '당근' }, { key: 'key', keyword: '열쇠' }],
  },
}
/** 이야기 속 질문의 수. 갈 곳을 고른 것은 세지 않는다 */
const QUESTIONS = 3
/** 들려주는 장면: 말과, 지금까지 찬 별과, 다 말하면 갈 곳 */
const TELLS: Record<string, { lines: (said: Said) => string[]; stars: number; next?: string }> = {
  [FOREST.met]: { lines: (said) => ['덤불 뒤에서', `${josa(friendIn(said).word, '이', '가')} 나왔어요!`], stars: 1, next: FOREST.metMore },
  [FOREST.metMore]: { lines: () => ['두리번두리번,', '무언가 찾고 있어요!'], stars: 1, next: FOREST.seek },
  [FOREST.sought]: { lines: (said) => [`${josa(friendIn(said).word, '이', '가')} ${josa(goalIn(said).word, '을', '를')}`, '찾고 있대요!'], stars: 2, next: FOREST.soughtMore },
  [FOREST.soughtMore]: { lines: () => ['우리 함께', '찾아봐요!'], stars: 2 },
}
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

/** 답을 보여 주는 그림과 그 크기: 아이가 그린 그림, 앱에 있는 그림, 둘 다 없으면 종이 글자 */
type Body = Pick<Layer, 'k' | 'w' | 'h' | 'say'>
const bodyOf = ({ word, art }: Answer): Body => {
  if (art) return { k: `${ART_KEY}~${art.n}`, w: art.box[2], h: art.box[3] }
  const cast = CAST[FRIENDS[lastWord(word)]]
  if (cast) return { k: cast.key, w: cast.w, h: cast.h }
  const thing = THINGS[lastWord(word)]
  // shortcut: 앱에 없는 것을 AI가 그리게 하려면 서버에 부를 곳이 있어야 한다. 생기면 guestArt의 paint로 받아 세운다
  return thing ? { k: `hint-${thing}`, w: 400, h: 380 } : { say: word, w: 300, h: 200 }
}
const goalOf = (said: Said) => {
  const goal = goalIn(said)
  return bodyOf(!goal.art && FAMILY[lastWord(goal.word)] ? friendIn(said) : goal)
}
/** 층의 자리 안에 그림을 비율대로 세운다. 바닥과 가운데를 맞추고, grow만큼 키운다 */
const fit = (L: Layer, { k, w, h, say }: Body, grow = 1): Layer => {
  const size = Math.min(L.w / w, L.h / h) * grow
  return { ...L, k, say, x: L.x + (L.w - w * size) / 2, y: L.y + L.h - h * size, w: w * size, h: h * size }
}

/** 발끝 가운데(x, y)에서 이 크기까지 서는 자리 */
const spot = (n: string, id: string, x: number, y: number, w: number, h: number): Layer => ({ n, id, p: '장면', x: x - w / 2, y: y - h, w, h })
const GOAL = '찾는 것'
const mate = (x: number, y = 572) => spot(MATE, 'forest-friend', x, y, 220, 200)
/** 이름을 묻는 동안 아이의 그림을 보여 주는 자리 */
const DRAWN: Layer = { ...spot('그린 그림', 'forest-drawn', 1048, 518, 224, 212), p: '화면 요소' }

const piece = (n: string, name: string): Layer => {
  const [, x, y, w, h] = ROWS.forest.find(([one]) => one === name)!
  return { n, id: `forest-${name}`, p: '화면 요소', k: `stage-forest-${name}`, x, y, w, h }
}
/** 누가 숨은 덤불. 앞의 버섯도 함께 밝게 남는다 */
const BUSH = piece('숨은 덤불', 'bush2')
const DARK = '어두운 층'
/** 친구가 찾는 것을 떠올리는 구름 */
const CLOUD: Layer[] = [{ n: '생각 구름', id: 'forest-cloud', p: '장면', k: 'forest-cloud', x: 720, y: 165, w: 340, h: 184.7 }, spot(GOAL, 'forest-wish', 901, 308, 170, 112)]

/** 숲길. 무대는 "바탕 그림~무대 이름"이고 조각은 종이 무대가 세운다 (popup.ts) */
const ROAD = 'stage-race-path~race_path'
/** 장면마다의 무대(없으면 도착한 숲), 주인공의 발끝, 함께 서는 것. glow는 어두운 층 위에 밝게 남는 것 */
const SCENES: Record<string, { stage?: string; hero?: number; things?: Layer[]; glow?: Layer[] }> = {
  [FOREST.meet]: { glow: [BUSH, piece('덤불 앞 버섯', 'mushroom')] },
  [FOREST.met]: { things: [mate(822)] },
  [FOREST.metMore]: { things: [mate(822)] },
  [FOREST.seek]: { stage: ROAD, hero: 480, things: [mate(672)] },
  [FOREST.sought]: { stage: ROAD, hero: 480, things: [mate(672), ...CLOUD] },
  [FOREST.soughtMore]: { stage: ROAD, hero: 480, things: [mate(672), ...CLOUD] },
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
  for (const [id, { stage, hero: x = foot, things = [], glow = [] }] of Object.entries(SCENES)) {
    const tell = TELLS[id]
    const top = tell ? [frame, home, starBand(from(start, STAR), tell.stars, QUESTIONS), pause, music, line] : [frame, dim, ...glow, home, music, talk, draw, line]
    // 말풍선을 누르면 기다리지 않고 넘어간다
    const skip: Hot[] = tell?.next ? [{ id: line.id, n: '다음 이야기', layer: line.id, box: [219, 622, 756, 188], on: click(go(tell.next)) }] : []
    // 아직 화면 번호가 없다
    screens[id] = { id, code: '', name: '숲 이야기', bg: screens[question].bg, layers: [{ ...ground, k: stage ?? ground.k }, ...hero.map((L) => ({ ...L, x: L.x + x - foot })), ...things, ...top] }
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
const helpOf = (ask: string) => ASKS[ask].hints.slice(0, 2).map(({ keyword }) => `${keyword}일까요?`)

/** 아이의 답을 기억해 장면의 말과 그림에 담는다. heard는 지금까지 알아들은 말, art는 마지막에 그린 그림이다 */
export function createForest(heard: () => string | null | undefined, art: () => GuestArt | undefined) {
  let said: Said = {}
  /** 지금 묻는 것. 같은 물음인 동안에는 같은 것을 돌려준다 (askBack.ts) */
  let asked: { ask: string; question: Question } | undefined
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
    return answered ? { ...said, [asking!]: { word: heard() || ASKS[asking!].unknown, art: naming || isDraw(at) ? art() : undefined } } : said
  }
  const isDraw = (id: string | null) => !!id && DRAW_IDS.includes(id)
  return {
    asking: () => !!asking,
    naming: () => naming,
    /** 그 화면에서 묻는 것 */
    asked(id: string | null) {
      const ask = isDraw(id) ? asking : askIn(id ?? '')
      if (!ask) return
      if (asked?.ask !== ask) asked = { ask, question: { text: ASKS[ask].lines(said).join(' '), hints: ASKS[ask].hints } }
      return asked
    },
    /** 물음에 답하면 갈 곳 */
    next: (scene = asking): string | undefined => ASKS[scene ?? '']?.next,
    /** 답을 마치고 가는 곳인지 */
    answers: (to: string) => Object.values(ASKS).some(({ next }) => next === to),
    /** 그림판은 옛날 동화와 함께 쓴다. 숲에서 왔으면 숲으로 돌아가고, 다 그렸는데 이름(named)을 모르면 먼저 묻는다 */
    reroute(to: string, from: string | null, named: boolean) {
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
      helping = !!ask && id === at
      if (!ask || ask === id) naming = false
      if (!isDraw(id)) asking = ask
      at = id
    },
    /** 소리 내어 할 말과, 다 말하면(wait만큼 답이 없으면) 갈 곳 */
    line(id: string): { text: string; next?: string; wait?: number } | undefined {
      if (naming && asking && id === turnOf(asking)) return { text: `${ASKS[asking].drew} 말해 봐요!` }
      if (ASKS[id]) return { text: (helping ? helpOf(id) : ASKS[id].lines(said)).join(' '), next: helping ? photosOf(id) : id, wait: HELP_MS }
      return TELLS[id] && { text: TELLS[id].lines(said).join(' '), next: TELLS[id].next }
    },
    dress(def: ScreenDef): ScreenDef {
      const now = answersAt(def.id)
      const put = (layers: Layer[], lines: string[]) => layers.map((L) => {
        if (L.n === BUBBLE) return { ...L, txt: lines.join(' / ') }
        if (L.n === MATE) return fit(L, bodyOf(friendIn(now)))
        return L.n === GOAL ? fit(L, goalOf(now)) : L
      })
      const ask = askIn(def.id)
      if (ask) {
        const lines = naming ? [ASKS[ask].drew, '말해 봐요!'] : helping && def.id === ask ? helpOf(ask) : ASKS[ask].lines(now)
        const mine = naming && talkScene(def.id) !== def.id && art()
        return { ...def, layers: put(mine ? [...def.layers, fit(DRAWN, bodyOf({ word: '', art: mine }))] : def.layers, lines) }
      }
      if (asking && isDraw(def.id)) {
        const { lines, stars } = ASKS[asking]
        const text = lines(now).join(' ')
        // 쪽지는 옛날 동화의 장면이라 뺀다
        return { ...def, layers: def.layers.filter((L) => L.n !== '이야기 장면 쪽지').map((L) => (L.n === STAR ? starBand(L, stars, QUESTIONS) : L.n === '안내 띠' ? { ...L, k: 'say-strip', say: text, txt: text } : L)) }
      }
      const tell = TELLS[def.id.replace(/-(leave|rest)$/, '')]
      return tell ? { ...def, layers: put(def.layers, tell.lines(now)) } : def
    },
  }
}

/** 덤불이 흔들릴 때 둘레에 그리는 떨림 줄 */
const SHAKE = '<svg viewBox="0 0 262 160" fill="none" stroke="#fff6e2" stroke-width="8" stroke-linecap="round"><path d="M14 92q-12 18-2 38M32 50q-18 10-22 26M108 24q4-12 0-22M184 30q12-8 16-20M224 62q12-4 20-12"/></svg>'
/** 바스락바스락 흔들리고 잠깐 쉰다. lean은 기우는 정도(도) */
const rustle = (lean: number): Keyframe[] => [0, -lean, lean, -lean, lean, 0, 0].map((turn, i) => ({ rotate: `${turn}deg`, offset: [0, 0.08, 0.18, 0.28, 0.38, 0.46, 1][i] }))
/** 덤불 뒤에서 통 뛰어나온다 */
const OUT_OF_BUSH: Keyframe[] = [{ translate: '230px -10px', scale: 0.5 }, { translate: '110px -150px', scale: 0.85, offset: 0.5 }, { translate: '0 0', scale: 1 }]
/** 두리번두리번 돌아본다 */
const LOOK: Keyframe[] = [1, 1, -1, -1, 1, 1].map((x, i) => ({ scale: `${x} 1`, offset: [0, 0.2, 0.26, 0.6, 0.66, 1][i] }))

/** 몽글 커지며 나타난다 */
const POP: Keyframe[] = [{ opacity: 0, scale: 0.4 }, { opacity: 1, scale: 1.08, offset: 0.7 }, { opacity: 1, scale: 1 }]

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
  const friend = view.named(MATE)
  if (!friend || calm) return
  if (id === FOREST.met) friend.g.animate(OUT_OF_BUSH, { duration: 700, easing: 'ease-out' })
  if (id === FOREST.metMore) friend.i.animate(LOOK, { duration: 2200, easing: 'ease-in-out' })
  // 구름이 몽글 떠오른 뒤에 찾는 것이 나타난다
  if (id === FOREST.sought) CLOUD.forEach((L, i) => view.find(L.id)!.g.animate(POP, { duration: 480, delay: 500 + i * 380, easing: 'ease-out', fill: 'backwards' }))
}
