// 종이 인형극(PoC): 줄거리를 정하지 않은 자유 동화. 아이가 그린 주인공으로 시작해, AI가 장면을 하나씩 쓰고 아이의 말과 그림으로 이어 간다.
// 그리기, 말하기, 무대, 대화창은 숲 이야기(forest.ts)와 같은 것을 쓰고, 무엇을 말하고 누가 움직일지만 서버의 장면에서 읽는다.
import { boxOf, click, go } from '../../screen-player/actions'
import type { BookPage } from '../../api/booksClient'
import type { Scene } from '../../api/storyClient'
import { isPlay, PLACE_ARRIVE, PLACE_ASK, PLAY, PLAY_LINES, PLAY_SCENES, SCREEN, TALE_SCREEN } from '../../figma/ids'
import type { PlayPast, PlayScene, PlayTurn } from '../../api/playClient'
import type { Action, Flow, Hot, Layer, ScreenDef } from '../../screen-player/types'
import type { View } from '../../screen-player/view'
import type { Act, Doll, Dolls } from '../../stages/story/dolls'
import { after, isMove, type Move, type Standing } from '../../stages/story/moves'
import { cloudStepOf } from './cloudScreens'
import { DRAW, DRAW_IDS } from '../drawing'
import type { Question } from './askBack'
import type { Shot } from './bookPicture'
import type { GuestArt } from './guest'
import { ASKER, bodyOf, fit, spot } from './forest'
import { BUBBLE, STAR } from './live'
import { josa } from './photoPick'
import { stageOf } from './popup'
import { talkScene, turnOf } from './talk'
import type { Body } from './crossing'

const [HERO, SHADE, BACK] = ['arrive-hero', 'arrive-shade', '무대 배경']
const [TALK, DRAWS] = ['말할래!', '그릴래!']
const NEXT = '다음 이야기'
const mateId = (slot: number) => `play-mate-${slot}`
const MATES = 3
/** 책의 장 이름. 뒤에 장면 번호가 붙는다 */
const BOOK = 'play-scene-'

/** 서버의 무대 이름 → 종이 무대와 주인공의 발끝 */
const STAGES: Record<string, { k: string; label: string; foot: [number, number] }> = {
  room: { k: 'stage-room~grandma_room', label: '방', foot: [330, 573] },
  forest: { k: 'stage-forest~forest', label: '숲', foot: [335, 573] },
  mushroom: { k: 'stage-forest~mushroom_forest', label: '버섯 숲', foot: [430, 579] },
  flower: { k: 'stage-flower~flower_field', label: '꽃밭', foot: [420, 573] },
  house: { k: 'stage-house~grandma_house', label: '집 앞 마당', foot: [330, 573] },
  beach: { k: 'stage-beach~place_beach', label: '바닷가', foot: [395, 579] },
  snow: { k: 'stage-snow~place_snow', label: '눈 나라', foot: [395, 579] },
  space: { k: 'stage-space~place_space', label: '우주', foot: [395, 579] },
  village: { k: 'story-v-sky~place_village', label: '마을', foot: [330, 591] },
}
const FIRST = 'room'
/** 주인공 옆에 서는 사이와, 겹쳐 보이지 않는 가장 좁은 사이 */
const GAP = 285
const APART = 225
/** 비어 있는 자리 가운데 x에서 가장 가까운 곳 */
const freeNear = (x: number, others: number[]) => {
  const spots = Array.from({ length: 46 }, (_, i) => 150 + i * 20)
  const room = spots.filter((spot) => others.every((one) => Math.abs(one - spot) >= APART))
  return [x, ...room].filter((spot) => room.includes(spot) || others.every((one) => Math.abs(one - spot) >= APART)).sort((a, b) => Math.abs(a - x) - Math.abs(b - x))[0] ?? x
}
/** 좁아서 겹치면 서 있던 순서대로 고르게 벌려 선다 */
const spread = (now: Map<string, Standing>) => {
  const people = [...now].filter(([, { gone }]) => !gone).sort(([, a], [, b]) => a.x - b.x)
  if (!people.some(([, { x }], i) => i && x - people[i - 1][1].x < APART - 20)) return now
  const step = (1020 - 175) / Math.max(1, people.length - 1)
  const spots = new Map(people.map(([who], i) => [who, 175 + step * i]))
  return new Map([...now].map(([who, one]) => [who, spots.has(who) ? { ...one, x: spots.get(who)! } : one]))
}
/** 주인공 그림을 이만큼 키운다 */
const BIG = 1.42
/** 새로 선 무대의 소품이 일어선 뒤에 인물이 일어선다(초) */
const RISE = 0.75

type At = { n: number; i: number; kind: 'tell' | 'ask' | 'wait' | 'end'; rest: string }
/** 화면 이름에서 몇째 장면의 어느 때인지 읽는다. 말하기, 팻말, 나가기 확인처럼 뒤에 이름이 더 붙은 화면도 읽는다 */
export function playAt(id: string): At | undefined {
  const found = id.match(/^forest-play-(?:(end)-tell|(\d+)-(?:(\d)-tell|(ask)|wait-tell))(.*)$/)
  if (!found) return
  const [, end, n, i, ask, rest] = found
  return { n: Number(n ?? 0), i: Number(i ?? 0), kind: end ? 'end' : i ? 'tell' : ask ? 'ask' : 'wait', rest }
}

/** 한 줄이 시작할 때와 끝났을 때 무대의 모습 */
type Frame = { stage: string; was: Map<string, Standing>; now: Map<string, Standing>; who?: string; move?: Move; enters?: boolean }
type Mate = { name: string; slot: number; body: Body; drawn: boolean; /** 그림이 막 와서 글자 대신 튀어나올 차례다 */ fresh?: boolean }

const NOBODY = new Set(['', '해설', '이야기', '이야기꾼', '나레이션', '내레이션', '모두', '둘', ...Object.values(STAGES).map(({ label }) => label.replaceAll(' ', ''))])
const plain = (name: string) => name.replace(/\s/g, '')

/** addForest 다음, 나가기 확인과 멈춤과 말하기를 붙이기 전에 부른다 */
export function addPlay(screens: Record<string, ScreenDef>, flow: Flow) {
  const { start, question } = TALE_SCREEN.hood
  const [ground, ...hero] = screens[PLACE_ARRIVE].layers.filter((L) => L.p === '배경' || L.p === '장면')
  const from = (id: string, name: string) => screens[id].layers.find((L) => L.n === name)!
  const [frame, home, music] = ['종이 틀', '홈', '음악'].map((n) => from(question, n))
  const [talk, draw, line] = [TALK, DRAWS, BUBBLE].map((n) => from(PLACE_ASK, n))
  const pause = from(start, '멈춤')
  // 묻는 것에 맞는 버튼 하나만 나오므로 둘 다 같은 자리에 둔다. 왼쪽에 선 주인공을 가리지 않는다
  const middle = (L: Layer): Layer => { const x = (talk.x + draw.x + draw.w) / 2 - L.w / 2 + 150; return { ...L, x, b: L.b && [L.b[0] + x - L.x, ...L.b.slice(1)] } }
  const [say, paint] = [middle(talk), middle(draw)]
  const hot = (L: Layer, a: Action[]): Hot => ({ id: L.id, n: L.n, layer: L.id, box: boxOf(L), on: click(a) })
  const mates = Array.from({ length: MATES }, (_, i) => spot(mateId(i + 1), mateId(i + 1), 0, 0, 0, 0))
  const scene = [{ ...ground, k: STAGES[FIRST].k }, ...hero, ...mates]
  const add = (id: string, top: Layer[], hots: Hot[]) => {
    screens[id] = { id, code: '', name: '종이 인형극', bg: screens[question].bg, layers: [...scene, ...top] }
    flow.screens[id] = { hots: [hot(home, go(SCREEN.leaveAsk)), hot(music, [{ toggle: 'music' }]), ...hots] }
  }
  // 어디로 갈지는 그때의 장면에 따라 다르다. 연결에는 기다리는 화면을 적고 reroute가 고친다
  const skip = (n: number): Hot => ({ id: line.id, n: NEXT, layer: line.id, box: [219, 622, 756, 188], on: click(go(PLAY.wait(n))) })
  for (let n = 0; n <= PLAY_SCENES; n++) {
    add(PLAY.wait(n), [frame, home, pause, music, line], [hot(pause, go(SCREEN.rest))])
    if (!n) continue
    for (let i = 1; i <= PLAY_LINES; i++) add(PLAY.tell(n, i), [frame, home, pause, music, line], [hot(pause, go(SCREEN.rest)), skip(n)])
    add(PLAY.ask(n), [frame, home, music, say, paint, line], [hot(say, go(SCREEN.turn)), hot(paint, go(DRAW.blank))])
  }
  add(PLAY.end, [frame, home, pause, music, line], [hot(pause, go(SCREEN.rest))])
}

/** 말하기 화면을 만든(addTalks) 다음에 부른다: "다 했어요!"를 누르면 기다리는 화면으로 간다 */
export function linkPlay(flow: Flow) {
  for (let n = 1; n <= PLAY_SCENES; n++) {
    const screen = flow.screens[`${PLAY.ask(n)}-talking`]
    screen.hots = screen.hots.map((hot) => (hot.n === '다 했어요!' ? { ...hot, on: click(go(PLAY.wait(n))) } : hot))
  }
}

export type PaperPlayOptions = {
  hero: () => string
  /** 주인공의 그림 키. 책의 그림에 쓴다 */
  face: () => string
  /** 지금까지 알아들은 말 */
  heard: () => string | null | undefined
  /** 마지막에 그린 그림 */
  art: () => GuestArt | undefined
  go: (id: string) => void
  toast: (text: string) => void
  next: (turn: PlayTurn, signal: AbortSignal) => Promise<PlayScene | null>
  /** 이야기에 튀어나온 것을 그려 온다 */
  paint: (word: string, signal: AbortSignal) => Promise<GuestArt | undefined>
  /** 그림이 바뀌었다. 보던 화면을 다시 꾸민다 */
  redraw: (id: string) => void
  /** 인형 무대. 기기에서 열 수 없으면 null이고, 층의 그림이 그대로 보인다 */
  dolls: () => Promise<Dolls | null>
}

const ACKS = ['좋아, 해 보자!', '오, 그거 좋다!', '우와, 좋은 생각이야!', '그래, 가 보자!']
/** 이야기에 쓸 수 없는 답이었을 때 다시 묻는 말 */
const OTHER = '음, 다른 말로 들려줄래?'
const RETRY_MS = 2500

export function createPaperPlay({ hero, face, heard, art, go, toast, next, paint, redraw, dolls }: PaperPlayOptions) {
  let on = false
  let session = ''
  let name = ''
  let scenes: PlayScene[] = []
  let past: PlayPast[] = []
  let frames: Frame[][] = []
  let mates: Mate[] = []
  /** 자리에서 물러난 친구까지 모두. 책의 그림에 쓴다 */
  let everyone = new Map<string, Mate>()
  /** 지금 줄이 움직이기 시작한 때 */
  let actedAt = 0
  /** 장면마다 마지막 모습. 0은 방에서 막 태어났을 때다 */
  let ends: { stage: string; now: Map<string, Standing> }[] = []
  let calls = new AbortController()
  let asked: { ask: string; naming: boolean; question: Question } | undefined
  /** 묻는 중인 장면. 답하러 그림판에 가 있는 동안에도 남는다 */
  let asking = 0
  /** 그린 것이 누구인지 듣는 중이다 */
  let naming = false
  /** 답을 쓸 수 없어 다시 묻는 중이다 */
  let refused = false
  /** 말을 마쳤고, 다음 장면이 오면 바로 간다 */
  let waiting = false
  let cur: string | null = null
  let acted = ''
  let troupe: Dolls | null = null

  const isDraw = (id: string | null) => !!id && DRAW_IDS.includes(id)
  const thingAt = (n: number) => scenes[n - 1]?.ask.thing ?? ''

  const reset = () => {
    calls.abort()
    calls = new AbortController()
    session = Math.random().toString(36).slice(2, 12)
    name = hero()
    scenes = []
    past = []
    frames = []
    mates = []
    everyone = new Map()
    asking = 0
    naming = refused = waiting = false
    acted = ''
    asked = undefined
    ends = [{ stage: FIRST, now: new Map([[HERO, { x: STAGES[FIRST].foot[0], size: 1 }]]) }]
  }

  /** 이름으로 인물을 찾는다. 조사가 붙거나 띄어 써도 찾고, 처음 보는 이름이면 새로 세운다 */
  const find = (who: string, add = true): string | undefined => {
    const word = plain(who)
    if (NOBODY.has(word)) return
    const same = (one: string) => plain(one) === word || (word.length > 1 && plain(one).length > 1 && (word.includes(plain(one)) || plain(one).includes(word)))
    if (word === '주인공' || word === '나' || same(name)) return HERO
    const mate = mates.find((one) => same(one.name))
    if (mate || !add) return mate?.name
    join(who.trim(), bodyOf({ word: who.trim() }), false)
    void picture(who.trim())
    return who.trim()
  }
  /** 새 인물을 자리에 넣는다. 자리가 없으면 그리지 않은 것부터 물러난다 */
  const join = (who: string, body: Body, drawn: boolean) => {
    const taken = new Set(mates.map(({ slot }) => slot))
    let slot = [1, 2, 3].find((one) => !taken.has(one))
    if (!slot) {
      const out = mates.find((one) => !one.drawn) ?? mates[0]
      slot = out.slot
      mates = mates.filter((one) => one !== out)
      for (const { now } of ends) now.delete(out.name)
    }
    const mate = { name: who, slot, body, drawn }
    mates = [...mates, mate]
    everyone.set(who, mate)
    return who
  }
  /** 이름만 있는 인물을 그려 온다. 올 때까지는 종이 글자로 서 있다 */
  const picture = async (who: string) => {
    const { signal } = calls
    const mate = everyone.get(who)
    if (!mate || mate.body.k) return
    try {
      const drawing = await paint(who, signal)
      if (signal.aborted || !drawing) return
      // 하던 움직임을 끊지 않고 마친 뒤에 바꾼다
      await new Promise((done) => setTimeout(done, Math.max(0, actedAt + 1900 - performance.now())))
      if (signal.aborted) return
      Object.assign(mate, { body: bodyOf({ word: who, art: drawing }), fresh: true })
      if (cur && playAt(cur) && !playAt(cur)!.rest) redraw(cur)
    } catch {
      // 못 그리면 글자로 남는다
    }
  }
  const placeOf = (who: string, stage: string): Standing => {
    const [x] = STAGES[stage].foot
    const slot = mates.find((one) => one.name === who)?.slot ?? 0
    return { x: Math.max(150, Math.min(1044, x + GAP * slot)), size: 1, gone: true }
  }

  /** 서버의 장면을 줄마다의 모습으로 바꾼다 */
  const stageUp = (scene: PlayScene) => {
    const before = ends[scene.no - 1]
    const stage = STAGES[scene.stage] ? scene.stage : before.stage
    const moved = stage !== before.stage
    let now = new Map(before.now)
    // 다른 곳으로 가면 모두 함께 가서 제자리에 선다. 무대를 떠난 친구는 남는다
    if (moved) now = new Map([...now].filter(([who, one]) => who === HERO || !one.gone).map(([who, { size }]) => [who, { ...placeOf(who, stage), size, gone: false }]))
    frames[scene.no] = scene.lines.map((line, i) => {
      const who = find(line.who)
      const was = new Map(now)
      const move: Move = isMove(line.move) ? line.move : 'stay'
      if (who) {
        const others = [...was].filter(([one, { gone }]) => one !== who && !gone).map(([, { x }]) => x)
        // 새로 나오거나 자리를 옮기면 다른 사람과 겹치지 않는 곳에 선다
        const stood = was.get(who)
        if (!stood || stood.gone) was.set(who, { ...(stood ?? placeOf(who, stage)), x: freeNear((stood ?? placeOf(who, stage)).x, others), gone: true })
        const end = after(was.get(who)!, move)
        now = spread(new Map(was).set(who, end.gone ? end : { ...end, x: freeNear(end.x, others) }))
      }
      return { stage, was, now, who, move: who ? move : undefined, enters: moved && !i }
    })
    ends[scene.no] = { stage, now }
  }

  const castOf = (n: number) => [`${name}(주인공)`, ...mates.map((one) => `${one.name}(${one.drawn ? '아이가 그린 그림' : '이야기에 나온 것'}${ends[n]?.now.get(one.name)?.gone ? ', 지금은 무대 밖' : ''})`)]

  const call = async (n: number, answer: string) => {
    const { signal } = calls
    const turn = { session, hero: n === 1 ? '' : name, answer, cast: castOf(n - 1), stage: ends[n - 1].stage, past: past.slice(0, n - 1) }
    for (;;) {
      try {
        const scene = await next(turn, signal)
        if (signal.aborted || scenes[n - 1]) return
        if (!scene) {
          // 처음 이름이면 부를 이름을 바꿔 다시 부탁하고, 답이면 다시 묻는다
          if (n === 1) return void call(1, '비밀 친구')
          refused = true
          return go(PLAY.ask(n - 1))
        }
        refused = false
        scenes[n - 1] = { ...scene, no: n }
        past[n - 1] = { no: n, stage: scene.stage, lines: scene.lines, kind: scene.end ? 'none' : scene.ask.kind, ask: scene.ask.text, thing: scene.ask.thing, answer: '' }
        stageUp(scenes[n - 1])
        // 묻지 않는 장면이면 읽어 주는 동안 다음을 미리 부탁한다
        if (!scene.end && scene.ask.kind === 'none' && n < PLAY_SCENES) void call(n + 1, '')
        if (waiting && cur === PLAY.wait(n - 1)) go(PLAY.tell(n, 1))
        return
      } catch {
        if (signal.aborted) return
        toast('이야기를 기다리고 있어요')
        await new Promise((done) => setTimeout(done, RETRY_MS))
        if (signal.aborted) return
      }
    }
  }

  /** 그 화면을 마친 뒤에 갈 곳. 아직 없으면 undefined */
  const follow = ({ n, i, kind }: At): string | undefined => {
    if (kind === 'ask') return past[n - 1]?.kind === 'draw' ? DRAW.blank : turnOf(PLAY.ask(n))
    if (kind === 'end') return SCREEN.bookFirst
    const scene = scenes[n - 1]
    if (kind === 'tell') {
      if (!scene) return
      if (i < scene.lines.length) return PLAY.tell(n, i + 1)
      if (scene.end || n === PLAY_SCENES) return PLAY.end
      if (scene.ask.kind !== 'none') return PLAY.ask(n)
    }
    return scenes[n] ? PLAY.tell(n + 1, 1) : kind === 'tell' ? PLAY.wait(n) : undefined
  }

  /** 답을 적고 다음 장면을 부탁한다 */
  const answer = (n: number) => {
    const entry = past[n - 1]
    if (!entry || entry.kind === 'none' || scenes[n]) return
    const word = heard()?.trim()
    if (entry.kind === 'draw') {
      const drawing = art()
      const known = thingAt(n)
      // 모른다고 하면 이름을 지어 부른다
      const who = known || (word && !/^(몰라|모르|글쎄|아무)/.test(word) ? word : '새 친구')
      entry.thing = who
      entry.answer = known ? '' : who
      if (!mates.some((one) => one.name === who)) join(who, bodyOf({ word: who, art: drawing }), !!drawing)
      const others = [...ends[n].now].filter(([one, { gone }]) => one !== who && !gone).map(([, { x }]) => x)
      const spot = placeOf(who, ends[n].stage)
      ends[n].now = spread(new Map(ends[n].now).set(who, { ...spot, x: freeNear(spot.x, others), gone: false }))
    } else entry.answer = word || '몰라'
    void call(n + 1, entry.answer)
  }

  /** 그 화면에서 하는 말 */
  const wordsAt = ({ n, i, kind }: At): { text: string; who?: string } | undefined => {
    if (kind === 'tell') {
      const line = scenes[n - 1]?.lines[i - 1]
      return line && { text: line.text, who: line.talk ? find(line.who, false) : undefined }
    }
    if (kind === 'ask') return { text: refused ? OTHER : (scenes[n - 1]?.ask.text ?? ''), who: HERO }
    if (kind === 'end') return { text: `${scenes.at(-1)?.title ?? ''} 끝!`.trim() }
    if (!n) return { text: `나는 ${josa(name, '이구나', '구나')}!`, who: HERO }
    return { text: past[n - 1]?.kind === 'draw' ? `우와, ${josa(past[n - 1].thing, '이다', '다')}!` : past[n - 1]?.kind === 'say' ? ACKS[n % ACKS.length] : '음, 그다음에는…', who: HERO }
  }

  /** 그 화면의 무대. 한 줄이 아니면 마지막 모습으로 서 있다 */
  const frameAt = ({ n, i, kind }: At): Frame | undefined => {
    if (kind === 'tell') return frames[n]?.[i - 1]
    const end = kind === 'end' ? ends.at(-1) : ends[n]
    if (!end) return
    const drew = kind === 'wait' && past[n - 1]?.kind === 'draw' ? past[n - 1].thing : undefined
    if (kind === 'wait' && !n) return { ...end, was: end.now, who: HERO, move: 'hop' }
    if (!drew) return { ...end, was: end.now }
    const stood = end.now.get(drew)!
    return { ...end, was: new Map(end.now).set(drew, { ...stood, gone: true }), who: drew, move: 'appear' }
  }

  /** 층에 인물을 세운다. 무대(dolls)가 그리지 못할 때도 이대로 보인다 */
  const cast = (L: Layer, frame: Frame): Layer[] => {
    const [, foot] = STAGES[frame.stage].foot
    const standing = (who: string) => {
      const [was, now] = [frame.was.get(who), frame.now.get(who)]
      return now && (!now.gone || (was && !was.gone)) ? now : undefined
    }
    if (L.n === BACK) return [{ ...L, k: STAGES[frame.stage].k }]
    const one = standing(HERO)
    if (L.id === SHADE) return one ? [{ ...L, x: one.x - L.w / 2, y: foot - L.h / 2 }] : []
    if (L.id === HERO) return one ? [{ ...L, w: L.w * BIG * one.size, h: L.h * BIG * one.size, x: one.x - (L.w * BIG * one.size) / 2, y: foot - L.h * BIG * one.size }] : []
    const mate = mates.find(({ slot }) => mateId(slot) === L.id)
    const stood = mate && standing(mate.name)
    return stood ? [{ ...fit(spot(L.n, L.id, stood.x, foot, 260 * stood.size, 215 * stood.size), mate.body) }] : []
  }

  const urlOf = ({ i }: { i: HTMLElement }) => (i instanceof HTMLImageElement ? i : i.querySelector('img'))?.src

  return {
    on: () => on,
    asking: () => on && !!asking,
    naming: () => on && naming,
    /** 그 화면에서 묻는 것. 같은 물음인 동안에는 같은 것을 돌려준다 (askBack.ts) */
    asked(id: string | null) {
      const at = playAt(id ?? '')
      const n = isDraw(id) ? asking : at?.kind === 'ask' ? at.n : 0
      if (!n) return
      const ask = PLAY.ask(n)
      if (asked?.ask !== ask || asked.naming !== naming) asked = { ask, naming, question: { text: naming ? '누구인지 말해 줘!' : (scenes[n - 1]?.ask.text ?? ''), hints: [] } }
      return asked
    },
    next: (scene?: string): string | undefined => {
      const n = scene ? playAt(scene)?.n : asking
      return n ? PLAY.wait(n) : undefined
    },
    answers: (to: string) => playAt(to)?.kind === 'wait' && !playAt(to)!.rest,
    reroute(to: string, from: string | null, named: boolean) {
      const [at, was] = [playAt(to), playAt(from ?? '')]
      if (was && !was.rest && was.kind === 'tell' && at?.kind === 'wait' && !at.rest) return follow(was) ?? to
      if (!asking || !isDraw(from) || isDraw(to)) return to
      const done = cloudStepOf(to) === 'cloud'
      const known = named || !!thingAt(asking)
      naming = done && !known
      if (done && known) return PLAY.wait(asking)
      return naming || to === turnOf(talkScene(to)) ? turnOf(PLAY.ask(asking)) : PLAY.ask(asking)
    },
    entered(id: string) {
      const at = playAt(id)
      if (!at) {
        if (!isDraw(id)) {
          on = false
          calls.abort()
          troupe?.hold(true)
        }
        cur = id
        return
      }
      const fresh = cur !== id && !playAt(cur ?? '')?.rest.match(/-(leave|rest)$/)
      if (!on && id === PLAY.wait(0)) reset()
      on = true
      if (!at.rest && at.kind === 'wait' && fresh) {
        waiting = false
        if (!at.n) void call(1, name)
        else answer(at.n)
      }
      if (at.kind === 'ask' && !at.rest) naming = false
      asking = at.kind === 'ask' ? at.n : 0
      cur = id
    },
    /** 소리 내어 할 말과, 다 말하면 할 일 */
    line(id: string): { text: string; wait: number; times?: number; done: () => void } | undefined {
      const at = playAt(id)
      if (naming && at?.kind === 'ask' && id === turnOf(PLAY.ask(at.n))) return { text: '나는 누구일까요? 말해 봐요!', wait: 15000, times: 2, done: () => go(PLAY.wait(at.n)) }
      if (!at || at.rest) return
      const words = wordsAt(at)
      if (!words) return
      const done = () => {
        const to = follow(at)
        if (to) go(to)
        else waiting = true
      }
      return { text: words.text, wait: at.kind === 'tell' ? 450 : 300, done }
    },
    hides: (hot: Hot) => {
      const at = playAt(cur ?? '')
      return !!at && at.kind === 'ask' && !at.rest && hot.n === (past[at.n - 1]?.kind === 'draw' ? TALK : DRAWS)
    },
    dress(def: ScreenDef): ScreenDef {
      const at = playAt(def.id)
      if (!at) {
        if (!on || !asking || !isDraw(def.id)) return def
        const text = scenes[asking - 1]?.ask.text ?? ''
        return { ...def, layers: def.layers.flatMap((L) => (L.n === STAR || L.n === '이야기 장면 쪽지' ? [] : L.n === '안내 띠' ? [{ ...L, k: 'say-strip', say: text, txt: text }] : [L])) }
      }
      const frame = frameAt(at)
      const words = wordsAt(at)
      if (!frame || !words) return def
      const hidden = at.kind === 'ask' && !at.rest ? (past[at.n - 1]?.kind === 'draw' ? TALK : DRAWS) : ''
      const asks = naming && at.kind === 'ask' && at.rest.startsWith('-t')
      const mate = mates.find((one) => one.name === words.who)
      const layers = def.layers.flatMap((L): Layer[] => {
        if (L.p === '배경' || L.p === '장면') return cast(L, frame)
        if (L.n === hidden) return []
        if (L.n !== BUBBLE) return [L]
        if (asks) return [{ ...L, k: 'say-bubble-mine', say: { name: '?', lines: ['나는', '누구일까요?'] } }]
        // 주인공의 말은 이름표와 얼굴이 있는 대화창이 저절로 붙는다 (friends/picks.ts)
        if (words.who === HERO) return [{ ...L, k: 'say-bubble', say: undefined, txt: words.text }]
        return [{ ...L, k: 'say-bubble-mine', say: { name: mate?.name ?? '이야기', lines: [words.text] }, txt: words.text }]
      })
      const drawing = asks && art()
      const face = drawing ? bodyOf({ word: '', art: drawing }) : !asks && mate?.body
      return { ...def, layers: face ? [...layers, fit(ASKER, face)] : layers }
    },
    /** 화면을 띄우거나 이어 그린 뒤에 인물을 움직인다 */
    async act(view: View, id: string, fresh: boolean) {
      const at = playAt(id)
      const frame = at && frameAt(at)
      if (!at || !frame) return
      const items = [HERO, ...mates.map(({ slot }) => mateId(slot))].flatMap((one) => view.find(one) ?? [])
      const flats = [...items, ...(view.find(SHADE) ? [view.find(SHADE)!] : [])]
      for (const { g } of flats) g.style.visibility = 'hidden'
      troupe ??= await dolls()
      const show = () => { for (const { g } of flats) g.style.visibility = '' }
      if (!troupe) return show()
      if (!view.root.isConnected) return
      const last = view.items.filter(({ L }) => L.p === '배경' || L.p === '장면').at(-1)!
      troupe.canvas.style.zIndex = last.g.style.zIndex
      last.g.after(troupe.canvas)
      troupe.backdrop([view.named(BACK)?.g, view.root.querySelector<HTMLElement>(':scope > .kid-story-fill')].filter((el): el is HTMLElement => !!el), fresh)
      troupe.hold(/-(leave|rest)$/.test(at.rest))
      const key = `${session}/${id.replace(/-(leave|rest)$/, '')}`
      const again = acted === key
      acted = key
      if (!again) actedAt = performance.now()
      const [, foot] = STAGES[frame.stage].foot
      const list: Doll[] = items.flatMap((item) => {
        const who = item.L.id === HERO ? HERO : mates.find(({ slot }) => mateId(slot) === item.L.id)!.name
        const url = urlOf(item) ?? lettersOf(item.L)
        const now = frame.now.get(who)!
        const size = now.size
        const rises = !!frame.enters && !again
        const mate = mates.find((one) => one.name === who)
        const pops = again && mate?.fresh
        if (mate) mate.fresh = false
        const moves = pops ? 'appear' : !again && who === frame.who ? frame.move : undefined
        return [{ name: who, url, foot, w: item.L.w / size, h: item.L.h / size, flip: item.L.flip, was: pops ? { ...now, gone: true } : again ? now : (frame.was.get(who) ?? now), now, move: moves, rise: rises ? RISE : undefined, wait: (rises ? RISE + 0.75 : 0) + 0.15 }]
      })
      const look: Act['look'] = frame.who && at.kind === 'tell' ? { name: frame.who, zoom: frame.move === 'fly' || frame.move === 'grow' || list.length > 3 ? 1 : list.length > 2 ? 1.06 : 1.16 } : at.kind === 'wait' ? { name: HERO, zoom: list.length > 2 ? 1 : 1.1 } : undefined
      await troupe.play({ dolls: list, look }).catch((error: unknown) => {
        if (!(error instanceof DOMException && error.name === 'AbortError')) show()
      })
    },
    pause: (still: boolean) => troupe?.hold(still),
    /** 다 끝난 이야기를 책의 장으로. 장면마다 한 쪽이다. 아직 끝나지 않았으면 비어 있다 */
    book: (): BookPage[] => (scenes.at(-1)?.end || scenes.length === PLAY_SCENES ? scenes : []).map(({ no, lines }) => ({
      drawing: null,
      scene: { id: `${BOOK}${no}`, scene_no: no, status: 'ready', question: null, lines: lines.map(({ text, talk }) => (talk ? `“${text}”` : text)), background: { prefab_key: '' } } as unknown as Scene,
    })),
    /** 책의 한 쪽에 담을 무대와 인물. 그 장면에 나온 사람은 나갔어도 담는다 */
    shot({ id }: Scene): Shot | undefined {
      const shown = id.startsWith(BOOK) ? frames[Number(id.slice(BOOK.length))] : undefined
      if (!shown) return
      const { stage } = shown[0]
      const { k, foot: [, foot] } = STAGES[stage]
      const people = [HERO, ...everyone.keys()].flatMap((who): Shot['people'] => {
        const at = shown.flatMap(({ was, now }) => [now.get(who), was.get(who)]).filter((one) => one && !one.gone).at(-1)
        if (!at) return []
        if (who === HERO) return [{ key: face(), x: at.x - (166 * BIG) / 2, y: foot - 196 * BIG, w: 166 * BIG, h: 196 * BIG }]
        const { k: key, x, y, w, h, flip } = fit(spot(who, who, at.x, foot, 260, 215), everyone.get(who)!.body)
        return key ? [{ key, x, y, w, h, flip, mine: key.startsWith('story-art') }] : []
      })
      return { base: k, pieces: stageOf(k)?.one?.pieces ?? [], people }
    },
    dispose() {
      calls.abort()
      troupe?.dispose()
      troupe = null
    },
    isPlay,
  }
}
export type PaperPlay = ReturnType<typeof createPaperPlay>

/** 그림이 없는 이름을 종이 글자 그림으로 만든다 */
function lettersOf({ say, w, h }: Layer) {
  const text = typeof say === 'string' ? say : ''
  const canvas = Object.assign(document.createElement('canvas'), { width: Math.ceil(w * 2), height: Math.ceil(h * 2) })
  const pen = canvas.getContext('2d')
  if (!pen) return ''
  pen.font = `900 ${Math.floor(Math.min(canvas.height / 1.25, canvas.width / Math.max(1, text.length + 0.3)))}px "Noto Sans KR", sans-serif`
  Object.assign(pen, { textAlign: 'center', textBaseline: 'middle', lineJoin: 'round', lineWidth: 26, strokeStyle: '#fff5df', fillStyle: '#e8604f' })
  pen.strokeText(text, canvas.width / 2, canvas.height / 2)
  pen.fillText(text, canvas.width / 2, canvas.height / 2)
  return canvas.toDataURL()
}
