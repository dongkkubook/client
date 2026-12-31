// 들은 말 확인: 아이의 말을 알아들으면 정한 친구가 팻말에 들은 말을 적어 맞는지 묻는다. Figma에는 아직 없다.
// 말하는 중(SCR-05B)마다 그 장면의 배경과 어두운 층을 그대로 쓰고, 마이크 자리에 친구와 팻말을 세운다.
import { boxOf, click, go } from '../../screen-player/actions'
import { wordLine, wordSize } from '../../screen-player/say'
import { createTimers } from '../../screen-player/timers'
import type { Flow, Hot, Layer, ScreenDef } from '../../screen-player/types'
import { isLive } from './live'
import { readConfirmation } from './speechConfirmation'
import { talkingOf, turnOf } from './talk'

const HEARD_END = '-heard'
/** 장면 id → 그 장면의 팻말 화면 id */
export const heardOf = (scene: string) => `${scene}${HEARD_END}`
/** 팻말 화면이면 그 장면의 id */
export const heardAt = (id: string | null) => (id?.endsWith(HEARD_END) ? id.slice(0, -HEARD_END.length) : undefined)

/** 답이 없을 때 기다리는 시간(ms). 친구가 말을 마친 뒤부터 센다 */
export const ANSWER_MS = 8000
/** 답이 없으면 이만큼까지 묻고, 그다음에는 들은 말로 넘어간다 */
export const SIGN_ASKS = 2
export const askWord = (word: string) => `${word} 맞아요?`

export const NO = '아니야!'
export const YES = '맞아!'
const MIDDLE = 770
const FRIEND: Layer = { n: '안내 친구', id: 'heard-friend', p: '화면 요소', k: 'pebdf4a0a86', x: 84, y: 196, w: 339, h: 400 }
const SIGN: Layer = { n: '들은 말 팻말', id: 'heard-sign', p: '화면 요소', k: 'heard-sign', x: 460, y: 148, w: 620, h: 480 }
const LINE: Layer = { n: '들은 말 밑줄', id: 'heard-line', p: '화면 요소', k: 'heard-line', x: MIDDLE - 154, y: 344, w: 308, h: 60 }
const AGAIN: Layer = { n: NO, id: 'heard-no', p: '화면 요소/버튼 줄', k: 'heard-no', x: 237, y: 658, w: 320, h: 132, b: [242, 659, 310, 120] }
const SURE: Layer = { n: YES, id: 'heard-yes', p: '화면 요소/버튼 줄', k: 'heard-yes', x: 577, y: 646, w: 380, h: 157, b: [583, 647, 368, 143] }

/** 말하는 중 화면에서 마이크를 걷고 그 위에 얹을 것. sure의 버튼은 "다 했어요!"가 가던 곳으로 간다 */
type Micless = { id: string; name: string; layers: Layer[]; back: Hot['on']; no?: Layer; sure: Layer[] }
export function micless(screens: Record<string, ScreenDef>, flow: Flow, scene: string, { id, name, layers, back, no, sure }: Micless) {
  const talking = talkingOf(scene)
  const { hots } = flow.screens[talking]
  // 친구와 겹치지 않게 주인공을 뺀다. 강과 마을의 질문은 무대가 주인공을 그리므로 그대로 둔다
  const under = screens[talking].layers.filter((L) => (L.p !== '장면' || !isLive(scene)) && !['큰 마이크', '다 했어요!'].includes(L.n))
  const button = (L: Layer, on: Hot['on']): Hot => ({ id: L.id, n: L.n, layer: L.id, box: boxOf(L), on })
  const done = hots.find((hot) => hot.n === '다 했어요!')!.on
  // 아직 화면 번호가 없다
  screens[id] = { ...screens[talking], id, code: '', name, layers: [...under, ...layers] }
  flow.screens[id] = {
    hots: [
      { ...hots.find((hot) => hot.n === '뒤로')!, on: back },
      ...hots.filter((hot) => hot.n === '음악'),
      ...(no ? [button(no, back)] : []),
      ...sure.map((L) => button(L, done)),
    ],
  }
}

/** "맞아!"는 "다 했어요!"가 가던 곳으로 간다. 그 연결을 고치는 linkClouds 다음에 부른다 */
export function addHeardSigns(screens: Record<string, ScreenDef>, flow: Flow, scenes: readonly string[]) {
  for (const scene of scenes) micless(screens, flow, scene, { id: heardOf(scene), name: '들은 말 확인', layers: [FRIEND, SIGN, LINE, AGAIN, SURE], back: click(go(turnOf(scene))), no: AGAIN, sure: [SURE] })
}

/** 팻말에 들은 말을 적고, 밑줄을 글자 폭에 맞춘다 */
export function withHeard(def: ScreenDef, word: string | undefined): ScreenDef {
  if (!heardAt(def.id) || !word) return def
  const w = Math.min(wordLine(word) * wordSize(word) * 0.92 + 50, 440) * 1.1
  return {
    ...def,
    layers: def.layers.map((L) => {
      if (L.id === SIGN.id) return { ...L, txt: askWord(word), say: { lines: [word, '맞아요?'] } }
      return L.id === LINE.id ? { ...L, x: MIDDLE - w / 2, w } : L
    }),
  }
}

/** 소리 내어 묻고 답을 기다린다 */
type Ask = { text: string; url?: string | null; /** 끝까지 답이 없을 때 할 일 */ then: () => void; times?: number; wait?: number; /** 소리 내어 읽지 못했을 때 기다리는 시간. 없으면 wait */ unread?: number }
export function createHeardAsk() {
  const timers = createTimers()
  let now: (Ask & { left: number }) | undefined
  let voice: AbortController | undefined
  let held = false
  const quiet = () => {
    voice?.abort()
    timers.clear()
  }
  const ask = async () => {
    quiet()
    if (!now || held) return
    const [mine, { text, url = null, then, wait = ANSWER_MS, unread = wait }] = [(voice = new AbortController()), now]
    const read = await readConfirmation(text, url, mine.signal)
    if (mine.signal.aborted) return
    timers.after(read ? wait : unread, () => {
      if (now && --now.left > 0) void ask()
      else then()
    })
  }
  return {
    start(one: Ask) {
      now = { ...one, left: one.times ?? 1 }
      void ask()
    },
    /** 화면을 보고 있지 않은 동안(true) 멈추고, 돌아오면 그 물음부터 다시 한다. 그동안 새로 온 물음도 돌아온 뒤에 한다 */
    hold(on: boolean) {
      held = on
      if (on) quiet()
      else void ask()
    },
    stop() {
      now = undefined
      quiet()
    },
  }
}
