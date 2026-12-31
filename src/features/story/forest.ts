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

/** 이름을 못 알아들은 친구 */
const NEW = '새 친구'
/** 아이의 답. drawn은 그려서 답했는지 */
type Answer = { word: string; drawn: boolean }
/** 묻는 장면 → 답 */
type Said = Partial<Record<string, Answer>>
const friendIn = (said: Said): Answer => said[FOREST.meet] ?? { word: NEW, drawn: false }

/** 답이 없으면 이만큼(ms) 기다렸다가 말로 돕고, 또 이만큼 기다렸다가 사진을 건다 */
const HELP_MS = 15000
/** 묻는 장면: 물음, 그림의 이름을 묻는 말, 이미 찬 별, 답한 뒤에 갈 곳, 보기(앞의 둘로 돕고, 사진도 그 둘부터 건다) */
const ASKS: Record<string, { lines: string[]; drew: string; stars: number; next: string; hints: Question['hints'] }> = {
  [FOREST.meet]: { lines: ['덤불 뒤에', '누가 있을까요?'], drew: '누구를 그렸나요?', stars: 0, next: FOREST.met, hints: [{ key: 'rabbit', keyword: '토끼' }, { key: 'bird', keyword: '새' }, { key: 'squirrel', keyword: '다람쥐' }, { key: 'dog', keyword: '강아지' }] },
}
/** 이야기 속 질문의 수. 갈 곳을 고른 것은 세지 않는다 */
const QUESTIONS = 3
/** 들려주는 장면: 말과, 지금까지 찬 별과, 다 말하면 갈 곳 */
const TELLS: Record<string, { lines: (said: Said) => string[]; stars: number; next?: string }> = {
  [FOREST.met]: { lines: (said) => ['덤불 뒤에서', `${josa(friendIn(said).word, '이', '가')} 나왔어요!`], stars: 1, next: FOREST.metMore },
  [FOREST.metMore]: { lines: () => ['두리번두리번,', '무언가 찾고 있어요!'], stars: 1 },
}
/** 그 화면이 든 묻는 장면. 내 차례, 팻말, 사진처럼 뒤에 이름이 더 붙은 화면도 찾는다 */
const askIn = (id: string) => Object.keys(ASKS).find((ask) => id.startsWith(ask))

/** 앱에 그림이 있는 친구 */
const FRIENDS: Record<string, string> = { 토끼: 'rabbit_home', 새: 'helper_bird', 강아지: 'helper_dog', 다람쥐: 'squirrel', 거북이: 'tortoise_left' }
/** 그림을 세우는 자리: 발끝 가운데와 가장 큰 크기 */
type Spot = { x: number; y: number; w: number; h: number }
const FRIEND_AT: Spot = { x: 822, y: 572, w: 220, h: 200 }
/** 이름을 묻는 동안 아이의 그림을 보여 주는 자리 */
const DRAWN_AT: Spot = { x: 1048, y: 518, w: 224, h: 212 }
const stand = (spot: Spot, k: string, w: number, h: number): Partial<Layer> => {
  const size = Math.min(spot.w / w, spot.h / h)
  return { k, x: spot.x - (w * size) / 2, y: spot.y - h * size, w: w * size, h: h * size }
}
const drawing = (spot: Spot, art: GuestArt) => stand(spot, `${ART_KEY}~${art.n}`, art.box[2], art.box[3])
/** 친구의 그림: 아이가 그린 그림, 앱에 있는 그림, 둘 다 없으면 종이 글자 */
const friendArt = ({ word, drawn }: Answer, art?: GuestArt): Partial<Layer> => {
  if (drawn && art) return drawing(FRIEND_AT, art)
  const cast = CAST[FRIENDS[word.split(' ').at(-1)!]]
  // shortcut: 앱에 없는 친구를 AI가 그리게 하려면 서버에 부를 곳이 있어야 한다. 생기면 guestArt의 paint로 받아 세운다
  return cast ? stand(FRIEND_AT, cast.key, cast.w, cast.h) : { x: FRIEND_AT.x - 150, y: FRIEND_AT.y - FRIEND_AT.h, w: 300, h: FRIEND_AT.h, say: word }
}

const piece = (n: string, name: string): Layer => {
  const [, x, y, w, h] = ROWS.forest.find(([one]) => one === name)!
  return { n, id: `forest-${name}`, p: '화면 요소', k: `stage-forest-${name}`, x, y, w, h }
}
/** 누가 숨은 덤불. 앞의 버섯도 함께 밝게 남는다 */
const BUSH = piece('숨은 덤불', 'bush2')
const DARK = '어두운 층'

/** addPlaces 다음, 나가기 확인과 멈춤과 말하기를 붙이기 전에 부른다 */
export function addForest(screens: Record<string, ScreenDef>, flow: Flow) {
  const { start, question } = TALE_SCREEN.hood
  const scene = screens[PLACE_ARRIVE].layers.filter((L) => L.p === '배경' || L.p === '장면')
  const from = (id: string, name: string) => screens[id].layers.find((L) => L.n === name)!
  const [frame, dim, home, music, talk, draw, line, pause] = [...['종이 틀', DARK, '홈', '음악'].map((n) => from(question, n)), ...['말할래!', '그릴래!', BUBBLE].map((n) => from(PLACE_ASK, n)), from(start, '멈춤')]
  const hot = (L: Layer, a: Action[]): Hot => ({ id: L.id, n: L.n, layer: L.id, box: boxOf(L), on: click(a) })
  const add = (id: string, layers: Layer[], hots: Hot[]) => {
    // 아직 화면 번호가 없다
    screens[id] = { id, code: '', name: '숲 이야기', bg: screens[question].bg, layers: [...scene, ...layers] }
    flow.screens[id] = { hots: [hot(home, go(SCREEN.leaveAsk)), hot(music, [{ toggle: 'music' }]), ...hots] }
  }
  add(FOREST.meet, [frame, dim, BUSH, piece('덤불 앞 버섯', 'mushroom'), home, music, talk, draw, line], [hot(talk, go(SCREEN.turn)), hot(draw, go(DRAW.blank))])
  const friend: Layer = { n: MATE, id: 'forest-friend', p: '장면', x: 0, y: 0, w: 0, h: 0 }
  for (const [id, { next, stars }] of Object.entries(TELLS)) {
    // 말풍선을 누르면 기다리지 않고 넘어간다
    const skip: Hot[] = next ? [{ id: line.id, n: '다음 이야기', layer: line.id, box: [219, 622, 756, 188], on: click(go(next)) }] : []
    add(id, [friend, frame, home, starBand(from(start, STAR), stars, QUESTIONS), pause, music, line], [hot(pause, go(SCREEN.rest)), ...skip])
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

/** 아이의 답을 기억해 장면의 말과 그림에 담는다. heard는 지금까지 알아들은 말이다 */
export function createForest(heard: () => string | null | undefined) {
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
    return answered ? { ...said, [asking!]: { word: heard() || NEW, drawn: naming || isDraw(at) } } : said
  }
  const isDraw = (id: string | null) => !!id && DRAW_IDS.includes(id)
  return {
    asking: () => !!asking,
    naming: () => naming,
    /** 그 화면에서 묻는 것 */
    asked(id: string | null) {
      const ask = isDraw(id) ? asking : askIn(id ?? '')
      if (!ask) return
      if (asked?.ask !== ask) asked = { ask, question: { text: ASKS[ask].lines.join(' '), hints: ASKS[ask].hints } }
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
      if (ASKS[id]) return { text: (helping ? helpOf(id) : ASKS[id].lines).join(' '), next: helping ? photosOf(id) : id, wait: HELP_MS }
      return TELLS[id] && { text: TELLS[id].lines(said).join(' '), next: TELLS[id].next }
    },
    dress(def: ScreenDef, art?: GuestArt): ScreenDef {
      const ask = askIn(def.id)
      if (ask) {
        const lines = naming ? [ASKS[ask].drew, '말해 봐요!'] : helping && def.id === ask ? helpOf(ask) : ASKS[ask].lines
        const layers = def.layers.map((L) => (L.n === BUBBLE ? { ...L, txt: lines.join(' / ') } : L))
        return { ...def, layers: naming && art && talkScene(def.id) !== def.id ? [...layers, { n: '그린 그림', id: 'forest-drawn', p: '화면 요소', x: 0, y: 0, w: 0, h: 0, ...drawing(DRAWN_AT, art) }] : layers }
      }
      if (asking && isDraw(def.id)) {
        const { lines, stars } = ASKS[asking]
        // 쪽지는 옛날 동화의 장면이라 뺀다
        return { ...def, layers: def.layers.filter((L) => L.n !== '이야기 장면 쪽지').map((L) => (L.n === STAR ? starBand(L, stars, QUESTIONS) : L.n === '안내 띠' ? { ...L, k: 'say-strip', say: lines.join(' '), txt: lines.join(' ') } : L)) }
      }
      const now = answersAt(def.id)
      const lines = TELLS[def.id.replace(/-(leave|rest)$/, '')]?.lines(now)
      return lines ? { ...def, layers: def.layers.map((L) => (L.n === BUBBLE ? { ...L, txt: lines.join(' / ') } : L.n === MATE ? { ...L, ...friendArt(friendIn(now), art) } : L)) } : def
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

/** 숲 이야기의 화면에 움직임을 건다. 새로 띄웠거나 이어 그린 뒤에 부른다 */
export function moveForest(view: View, id: string) {
  const bush = id === FOREST.meet && view.find(BUSH.id)
  if (bush) {
    // 말로 도울 때는 더 크게 흔들린다
    const lean = view.named(BUBBLE)?.L.txt === ASKS[id].lines.join(' / ') ? 4 : 9
    if (!bush.g.querySelector('svg')) bush.g.insertAdjacentHTML('beforeend', SHAKE)
    bush.g.classList.add('kid-hiding')
    for (const el of calm ? [] : bush.g.children) for (const one of el.getAnimations()) one.cancel()
    for (const el of calm ? [] : bush.g.children) el.animate(el === bush.i ? rustle(lean) : [{ opacity: 1 }, { opacity: 1, offset: 0.42 }, { opacity: 0, offset: 0.5 }, { opacity: 0 }], { duration: 2000, iterations: Infinity, easing: 'ease-in-out' })
  }
  const friend = view.named(MATE)
  if (!friend || calm) return
  if (id === FOREST.met) friend.g.animate(OUT_OF_BUSH, { duration: 700, easing: 'ease-out' })
  if (id === FOREST.metMore) friend.i.animate(LOOK, { duration: 2200, easing: 'ease-in-out' })
}
