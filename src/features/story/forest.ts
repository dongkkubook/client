// 자유 동화의 숲 이야기: 도착한 숲에서 이어지는 장면들. 서버의 장면 없이, 정해 둔 말에 아이의 답을 끼운다. Figma에는 아직 없다.
import { boxOf, click, go } from '../../screen-player/actions'
import { calm } from '../../screen-player/calm'
import { FOREST, PLACE_ARRIVE, PLACE_ASK, SCREEN, TALE_SCREEN } from '../../figma/ids'
import type { Action, Flow, Hot, Layer, ScreenDef } from '../../screen-player/types'
import type { View } from '../../screen-player/view'
import type { Question } from './askBack'
import { CAST } from './cast'
import { BUBBLE, MATE, STAR, starBand } from './live'
import { josa } from './photoPick'
import { ROWS } from './popupStages'
import { talkingOf } from './talk'

/** 묻는 장면 → 답 */
type Said = Partial<Record<string, string>>
/** 못 알아들은 친구의 이름 */
const NEW = '새 친구'
const friendIn = (said: Said) => said[FOREST.meet] ?? NEW

/** 묻는 장면: 물음, 답한 뒤에 갈 곳, 사진으로 걸 보기(앞의 둘부터 건다) */
const ASKS: Record<string, { lines: string[]; next: string; hints: Question['hints'] }> = {
  [FOREST.meet]: { lines: ['덤불 뒤에', '누가 있을까요?'], next: FOREST.met, hints: [{ key: 'rabbit', keyword: '토끼' }, { key: 'bird', keyword: '새' }, { key: 'squirrel', keyword: '다람쥐' }, { key: 'dog', keyword: '강아지' }] },
}
/** 이야기 속 질문의 수. 갈 곳을 고른 것은 세지 않는다 */
const QUESTIONS = 3
/** 들려주는 장면: 말과, 지금까지 찬 별과, 다 말하면 갈 곳 */
const TELLS: Record<string, { lines: (said: Said) => string[]; stars: number; next?: string }> = {
  [FOREST.met]: { lines: (said) => ['덤불 뒤에서', `${josa(friendIn(said), '이', '가')} 나왔어요!`], stars: 1, next: FOREST.metMore },
  [FOREST.metMore]: { lines: () => ['두리번두리번,', '무언가 찾고 있어요!'], stars: 1 },
}
/** 그 화면이 든 묻는 장면. 내 차례, 팻말, 사진처럼 뒤에 이름이 더 붙은 화면도 찾는다 */
const askIn = (id: string) => Object.keys(ASKS).find((ask) => id.startsWith(ask))

/** 앱에 그림이 있는 친구 */
const FRIENDS: Record<string, string> = { 토끼: 'rabbit_home', 새: 'helper_bird', 강아지: 'helper_dog', 다람쥐: 'squirrel', 거북이: 'tortoise_left' }
/** 친구의 발끝 가운데와 가장 큰 크기 */
const SPOT = { x: 822, y: 572, w: 220, h: 200 }
/** 친구의 그림. 그림이 없으면 종이 글자로 선다 */
const friendArt = (name: string): Partial<Layer> => {
  const art = CAST[FRIENDS[name.split(' ').at(-1)!]]
  if (!art) return { x: SPOT.x - 150, y: SPOT.y - SPOT.h, w: 300, h: SPOT.h, say: name }
  const k = Math.min(SPOT.w / art.w, SPOT.h / art.h)
  return { k: art.key, x: SPOT.x - (art.w * k) / 2, y: SPOT.y - art.h * k, w: art.w * k, h: art.h * k }
}

const piece = (n: string, name: string): Layer => {
  const [, x, y, w, h] = ROWS.forest.find(([one]) => one === name)!
  return { n, id: `forest-${name}`, p: '화면 요소', k: `stage-forest-${name}`, x, y, w, h }
}
/** 누가 숨은 덤불. 앞의 버섯도 함께 밝게 남는다 */
const BUSH = piece('숨은 덤불', 'bush2')
const DARK = '어두운 층'

/** addPlaces 다음, 나가기 확인과 멈춤과 말하기를 붙이기 전에 부른다 */
export function addForest(screens: Record<string, ScreenDef>, flow: Flow, notYet: Action[]) {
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
  add(FOREST.meet, [frame, dim, BUSH, piece('덤불 앞 버섯', 'mushroom'), home, music, talk, draw, line], [hot(talk, go(SCREEN.turn)), hot(draw, notYet)])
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

/** 아이의 답을 기억해 장면의 말과 그림에 담는다 */
export function createForest() {
  let said: Said = {}
  /** 지금 묻는 장면. 같은 물음인 동안에는 같은 것을 돌려준다 (askBack.ts) */
  let asked: { ask: string; question: Question } | undefined
  return {
    /** 그 화면에서 묻는 것 */
    asked(id: string) {
      const ask = askIn(id)
      if (!ask) return
      if (asked?.ask !== ask) asked = { ask, question: { text: ASKS[ask].lines.join(' '), hints: ASKS[ask].hints } }
      return asked
    },
    /** 물음에 답하면 갈 곳 */
    next: (scene: string): string | undefined => ASKS[scene]?.next,
    /** 답을 마치고 가는 곳인지 */
    answers: (to: string) => Object.values(ASKS).some(({ next }) => next === to),
    /** 화면이 바뀐다. word는 묻는 장면에서 정해진 답이고, 못 알아들었으면 빈 글이다 */
    entered(id: string, word?: string) {
      if (id === PLACE_ARRIVE) said = {}
      const ask = Object.keys(ASKS).find((one) => ASKS[one].next === id)
      if (ask && word !== undefined) said = { ...said, [ask]: word || NEW }
    },
    /** 소리 내어 할 말과, 다 말하면 갈 곳 */
    line(id: string) {
      const lines = ASKS[id]?.lines ?? TELLS[id]?.lines(said)
      return lines && { text: lines.join(' '), next: TELLS[id]?.next }
    },
    dress(def: ScreenDef): ScreenDef {
      const ask = askIn(def.id)
      const lines = ask ? ASKS[ask].lines : TELLS[def.id.replace(/-(leave|rest)$/, '')]?.lines(said)
      if (!lines) return def
      const write = (L: Layer): Layer => (L.n === BUBBLE ? { ...L, txt: lines.join(' / ') } : L.n === MATE ? { ...L, ...friendArt(friendIn(said)) } : L)
      return { ...def, layers: def.layers.map(write) }
    },
  }
}

/** 덤불이 흔들릴 때 둘레에 그리는 떨림 줄 */
const SHAKE = '<svg viewBox="0 0 262 160" fill="none" stroke="#fff6e2" stroke-width="8" stroke-linecap="round"><path d="M14 92q-12 18-2 38M32 50q-18 10-22 26M108 24q4-12 0-22M184 30q12-8 16-20M224 62q12-4 20-12"/></svg>'
/** 바스락바스락 흔들리고 잠깐 쉰다 */
const RUSTLE: Keyframe[] = [0, -4, 4, -4, 4, 0, 0].map((turn, i) => ({ rotate: `${turn}deg`, offset: [0, 0.08, 0.18, 0.28, 0.38, 0.46, 1][i] }))
/** 덤불 뒤에서 통 뛰어나온다 */
const OUT_OF_BUSH: Keyframe[] = [{ translate: '230px -10px', scale: 0.5 }, { translate: '110px -150px', scale: 0.85, offset: 0.5 }, { translate: '0 0', scale: 1 }]
/** 두리번두리번 돌아본다 */
const LOOK: Keyframe[] = [1, 1, -1, -1, 1, 1].map((x, i) => ({ scale: `${x} 1`, offset: [0, 0.2, 0.26, 0.6, 0.66, 1][i] }))

/** 숲 이야기의 화면에 움직임을 건다. 새로 띄웠거나 이어 그린 뒤에 부른다 */
export function moveForest(view: View, id: string) {
  const bush = id === FOREST.meet && view.find(BUSH.id)
  if (bush && !bush.g.querySelector('svg')) {
    bush.g.classList.add('kid-hiding')
    bush.g.insertAdjacentHTML('beforeend', SHAKE)
    if (!calm) for (const el of bush.g.children) el.animate(el === bush.i ? RUSTLE : [{ opacity: 1 }, { opacity: 1, offset: 0.42 }, { opacity: 0, offset: 0.5 }, { opacity: 0 }], { duration: 2000, iterations: Infinity, easing: 'ease-in-out' })
  }
  const friend = view.named(MATE)
  if (!friend || calm) return
  if (id === FOREST.met) friend.g.animate(OUT_OF_BUSH, { duration: 700, easing: 'ease-out' })
  if (id === FOREST.metMore) friend.i.animate(LOOK, { duration: 2200, easing: 'ease-in-out' })
}
