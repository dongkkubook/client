// 숲 이야기에서 언덕을 넘는 방법: 준비한 여섯 가지와, 그 밖의 답이 엄청 커지는 것. 말과 자리와 움직임을 정한다. 언덕은 forest.ts가 놓는다.
import { calm } from '../../screen-player/calm'
import type { Layer } from '../../screen-player/types'
import type { View } from '../../screen-player/view'
import { josa } from './photoPick'

/** 그림과 그 그림의 본래 크기 */
export type Body = Pick<Layer, 'w' | 'h'> & Partial<Pick<Layer, 'k' | 'say' | 'flip'>>
export type Way = 'ladder' | 'rope' | 'balloon' | 'rocket' | 'wings' | 'trampoline' | 'grow'

const WAYS: Record<string, Way> = { 사다리: 'ladder', 밧줄: 'rope', 줄: 'rope', 풍선: 'balloon', 열기구: 'balloon', 로켓: 'rocket', 날개: 'wings', 트램펄린: 'trampoline' }
/** 답에 맞는 방법. "빨간 로켓"이나 "사다리로"처럼 말이 더 붙어도 찾는다 */
export const wayOf = (word: string): Way =>
  // shortcut: 준비하지 않은 답은 모두 커진다. 타기, 날기, 딛기 가운데 AI가 고른 것을 서버가 알려 주면 여기서 고른다
  WAYS[word.split(' ').map((one) => one.replace(/(으로|로|을|를)$/, '')).reverse().find((one) => Object.hasOwn(WAYS, one)) ?? ''] ?? 'grow'

/** 장면마다 말풍선의 두 조각 */
export const crossLines = (way: Way, word: string, friend: string): string[][] => {
  const who = josa(friend, '이', '가')
  return {
    ladder: [[`${who} 사다리를`, '꼭 잡아 줘요!'], ['사다리를', '한 칸씩 올라가요!']],
    rope: [[`${who} 밧줄을`, '영차영차 당겨 줘요!']],
    balloon: [['열기구를 타고', '둥실둥실 올라가요!']],
    rocket: [['로켓을 타고', '슝 날아가요!']],
    wings: [['날개를 달고', '훨훨 날아가요!']],
    trampoline: [['트램펄린에서', '통통 뛰어올라요!']],
    grow: [[josa(word, '이', '가'), '엄청 커졌어요!']],
  }[way]
}

type Cast = { hero: Body; friend: Body; thing?: Body }
const layer = (id: string, box: Pick<Layer, 'x' | 'y' | 'w' | 'h'>, more: Partial<Layer>): Layer => ({ id: `cross-${id}`, n: `건너기 / ${id}`, p: '장면', ...box, ...more })
const THING = 'cross-thing'
/** 발끝 가운데(x, y)에 세운다. 키에 맞추고, 옆으로 넓은 그림은 키의 1.2배까지만 넓어진다 */
const stand = (id: 'hero' | 'friend', { w, h, k, say, flip }: Body, x: number, y: number, tall: number, turn?: number) => {
  const size = Math.min(tall / h, (tall * 1.2) / w)
  return layer(id, { x: x - (w * size) / 2, y: y - h * size, w: w * size, h: h * size }, { k, say, flip, turn })
}

/** 커진 것이 서는 자리: 가운데, 바닥, 가장 큰 너비와 높이 */
const GROWN = { x: 760, y: 560, w: 400, h: 330 }
/** 주인공의 발이 커진 것의 위에서 이만큼 내려온다. 그림의 위쪽 여백에 뜨지 않게 한다. 글자는 여백이 적다 */
const [SINK, LETTER_SINK] = [46, 28]

/** 방법마다의 물건과 주인공과 친구. 아래에서 위 순서이고, 자리는 확정한 그림에서 위쪽 별과 버튼에 가리지 않을 만큼만 내렸다. 아이가 그린 것(thing)이 있으면 준비한 물건 대신 나온다. 커지는 답에는 늘 있어야 한다 */
export function crossLayers(way: Way, { hero, friend, thing }: Cast, step = 0): Layer[] {
  /** 방법과 몇째 장면인지를 적어 두고 moveCrossing이 읽는다. 이름은 같아야 두 장면이 이어진다 */
  const note = { n: `방법 / ${way}`, p: `장면/${step}` }
  const prop = (id: string, key: string, x: number, y: number, w: number, h: number, turn?: number) => {
    const more = { turn, ...(id === 'thing' && note) }
    if (!thing) return layer(id, { x, y, w, h }, { k: `forest-${key}`, ...more })
    const size = Math.min(w / thing.w, h / thing.h)
    return layer(id, { x: x + (w - thing.w * size) / 2, y: y + (h - thing.h * size) / 2, w: thing.w * size, h: thing.h * size }, { k: thing.k, say: thing.say, ...more })
  }
  const me = (x: number, y: number, tall: number, turn?: number) => stand('hero', hero, x, y, tall, turn)
  const mate = (x: number, y: number, tall: number, turn?: number) => stand('friend', friend, x, y, tall, turn)
  switch (way) {
    case 'ladder':
      return [prop('thing', 'ladder', 780, 252, 198, 310, 14), me(874, 315, 140), mate(710, 572, 200)]
    case 'rope':
      return [prop('thing', 'rope', 815, 212, 79, 300, 15), mate(975, 290, 135), me(800, 485, 140, 8)]
    case 'balloon':
      return [prop('thing', 'balloon', 590, 94, 322, 400), mate(792, 396, 100), me(714, 406, 108), ...(thing ? [] : [prop('front', 'balloon-front', 590, 94, 322, 400)])]
    case 'rocket':
      return [me(703, 313, 125), mate(810, 270, 130), prop('thing', 'rocket', 665, 170, 219, 310, 62)]
    case 'wings':
      return [prop('thing', 'wings', 590, 230, 270, 139), me(725, 365, 145), prop('wings2', 'wings', 790, 167, 250, 129), mate(915, 290, 140)]
    case 'trampoline':
      return [prop('thing', 'trampoline', 555, 425, 270, 160), me(639, 330, 140), mate(817, 285, 145)]
    case 'grow': {
      const grown = prop('thing', '', GROWN.x - GROWN.w / 2, GROWN.y - GROWN.h, GROWN.w, GROWN.h)
      grown.y = GROWN.y - grown.h
      return [grown, me(GROWN.x, grown.y + (thing?.say ? LETTER_SINK : SINK), 140), mate(500, 572, 200)]
    }
  }
}

/** 트램펄린에서 뛰어오른 길 */
const HOP = '<svg viewBox="0 0 270 160" fill="none" stroke="#fff6e2" stroke-width="7" stroke-linecap="round" stroke-dasharray="4 20" style="position:absolute;inset:0;overflow:visible"><path d="M85 15Q85-105 95-105M180 15Q205-110 240-145"/></svg>'
/** 움직임 한 줄: 움직이는 층, 자세들, 걸리는 시간(ms), 빠르기, 처음 기다리는 시간(ms) */
type Move = [ids: string[], frames: Keyframe[], ms: number, easing?: string, wait?: number]
const at = (...spots: [x: number, y: number][]): Keyframe[] => spots.map(([x, y]) => ({ translate: `${x}px ${y}px` }))
/** 첫 자세로 돌아오며 times번 되풀이하는 자세들 */
const again = (times: number, ...frames: Keyframe[]) => [...Array.from({ length: times }, () => frames).flat(), frames[0]]
/** 통통: 바닥(0)에서 떠났다가 떨어지고, 두 번째에 제자리까지 오른다 */
const bounce = (x: number, y: number): Keyframe[] => [[1, 1], [0.7, 0.45], [0.55, 1], [0, 0]].map(([dx, dy], i) => ({ translate: `${x * dx}px ${y * dy}px`, offset: [0, 0.27, 0.54, 1][i], easing: i === 1 ? 'ease-in' : 'ease-out' }))
/** 사다리의 맨 아래에서 다섯 칸을 오른다. 칸마다 잠깐 쉰다 */
const RUNGS = 5
const CLIMB: Keyframe[] = Array.from({ length: RUNGS + 1 }, (_, i) => ({ translate: `${-48 * (1 - i / RUNGS)}px ${225 * (1 - i / RUNGS)}px`, rotate: `${i % RUNGS ? (i % 2 ? 5 : -5) : 0}deg`, easing: 'cubic-bezier(.6,0,.3,1)' }))

const MOVES: Record<Exclude<Way, 'grow'>, Move[][]> = {
  ladder: [
    [[['hero'], [CLIMB[0], CLIMB[0]], 1], [['thing'], [{ rotate: '-20deg' }, { rotate: '3deg', offset: 0.7 }, { rotate: '0deg' }], 900], [['friend'], again(3, { rotate: '0deg' }, { rotate: '4deg' }), 1300, 'ease-in-out', 700]],
    [[['hero'], CLIMB, 2400], [['friend'], again(4, { rotate: '0deg' }, { rotate: '3deg' }), 2400, 'ease-in-out']],
  ],
  // 한 번 당길 때마다 쑥 올라온다
  rope: [[
    [['hero'], at([-34, 130], [-34, 130], [-20, 78], [-23, 88], [-7, 28], [-10, 38], [0, 0]), 2400, 'ease-in-out'],
    [['thing'], at([0, 0], [0, 0], [3, -10], [0, 0], [3, -10], [0, 0], [0, 0]), 2400, 'ease-in-out'],
    [['friend'], [0, -4, 9, -4, 9, -4, 0].map((turn) => ({ rotate: `${turn}deg` })), 2400, 'ease-in-out'],
  ]],
  balloon: [[[['thing', 'hero', 'friend', 'front'], at([-60, 150], [-34, 108], [-42, 62], [-8, 20], [0, 0]), 2500, 'ease-in-out']]],
  // 머리가 가리키는 쪽으로 날아온다
  rocket: [[[['thing', 'hero', 'friend'], at([-640, 340], [18, -10], [0, 0]), 1500, 'cubic-bezier(.3,.7,.3,1)']]],
  wings: [[
    [['thing', 'hero'], at([-80, 170], [-50, 90], [-34, 100], [0, 0]), 2300, 'ease-in-out'],
    [['wings2', 'friend'], at([-110, 210], [-66, 110], [-48, 122], [0, 0]), 2300, 'ease-in-out'],
    [['thing', 'wings2'], again(6, { scale: '1 1' }, { scale: '.8 1.08' }), 2300, 'ease-in-out'],
  ]],
  trampoline: [[
    [['hero'], bounce(25, 145), 1700],
    [['friend'], bounce(-70, 190), 1700, undefined, 200],
    [['thing'], [{ scale: '1 .88' }, { scale: '1 1.04', offset: 0.12 }, { scale: '1 1', offset: 0.45 }, { scale: '1 .88', offset: 0.56 }, { scale: '1 1.04', offset: 0.68 }, { scale: '1 1' }], 1900],
  ]],
}
/** 커진 것이 자라는 정도 */
const SWELL = [0.2, 0.2, 1.08, 0.97, 1]
const growing = (tall: number): Move[] => {
  const frames = (one: (size: number) => Keyframe) => SWELL.map((size, i) => ({ ...one(size), offset: [0, 0.15, 0.7, 0.86, 1][i] }))
  return [[['thing'], frames((size) => ({ scale: `${size}` })), 1800, 'ease-in-out'], [['hero'], frames((size) => at([0, tall * (1 - size)])[0]), 1800, 'ease-in-out']]
}

/** 건너는 장면에 움직임을 건다. 다 움직이면 crossLayers의 자리에 선다. 건너는 장면이 아니면 그대로 둔다 */
export function moveCrossing(view: View) {
  const thing = view.find(THING)
  if (!thing) return
  const way = thing.L.n.split(' / ')[1] as Way
  const step = Number(thing.L.p!.split('/')[1])
  const find = (id: string) => view.find(`cross-${id}`)?.g
  if (way === 'trampoline' && !thing.g.querySelector('svg')) thing.g.insertAdjacentHTML('beforeend', HOP)
  if (way === 'grow') thing.g.style.transformOrigin = '50% 100%'
  if (calm) return
  const moves = way === 'grow' ? growing(thing.L.h) : MOVES[way][step]
  for (const [ids, frames, duration, easing = 'linear', delay = 0] of moves ?? []) for (const id of ids) {
    const el = find(id)
    // 앞 장면에서 멈춰 둔 자세(사다리 아래의 주인공)를 푼다
    for (const old of el?.getAnimations() ?? []) if (old.id === 'cross' && step) old.cancel()
    // 사다리의 첫 장면에서는 주인공이 아래에 그대로 서 있다
    const move = el?.animate(frames, { duration, easing, delay, fill: duration > 1 ? 'backwards' : 'both' })
    if (move) move.id = 'cross'
  }
}
