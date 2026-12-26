// 주인공 고르기에서 이젤을 고른 화면. Figma에는 없어서, 인형을 고른 화면에서 고른 것만 이젤로 바꿔 만든다.
import type { Flow, Layer, Reaction, ScreenDef } from './types'

/** 주인공 고르기: 고르기 전 → 인형을 고른 뒤 */
const HERO_SCREENS = { '714:15973': '714:16246', '726:14963': '726:15233', '726:15818': '726:16086' }
const EASEL = '고르기 / 이젤'
/** 고르기 전 화면 id → 이젤을 고른 화면 id */
export const easelPickOf = (before: string) => `${before}-easel`

/** 이젤을 고르면 달라지는 층. 이젤은 인형과 같은 비율로 커지고 같은 바닥을 딛는다 */
const PICKED: Record<string, Partial<Layer>> = {
  '누가 나올까 무대': { k: 'xstage-easel' },
  '안내 띠': { k: 'xband-easel', x: 442, w: 319, txt: '내가 그려 / 볼까요!' },
  [EASEL]: { x: 178, y: 179, w: 417, h: 497 },
  '반짝이 1': { n: '이젤 반짝이 1', x: 130, y: 300 },
  '반짝이 2': { n: '이젤 반짝이 2', x: 528, y: 250 },
  '반짝이 3': { n: '이젤 반짝이 3', x: 612, y: 420 },
  '반짝이 4': { n: '이젤 반짝이 4', x: 116, y: 440 },
}

export function addEaselPicks(screens: Record<string, ScreenDef>, flow: Flow) {
  for (const [before, after] of Object.entries(HERO_SCREENS)) {
    const id = easelPickOf(before)
    // Figma에서는 고른 것만 취소된다. 고른 뒤에도 뒤로는 고르기 전처럼 책 고르기로 간다
    const [from, to] = [before, after].map((one) => flow.screens[one].hots.find((hot) => hot.n === '뒤로')!)
    to.on = from.on

    const small = screens[before].layers
    const layers = screens[after].layers.map((L) => {
      if (PICKED[L.n]) return { ...L, ...PICKED[L.n] }
      // 고르지 않은 인형은 고르기 전 크기로 있다
      const doll = L.n.startsWith('고르기 / ') && small.find((one) => one.n === L.n)
      return doll ? { ...doll, id: L.id } : L
    })
    screens[id] = { ...screens[after], id, code: `${screens[after].code}E`, name: '이젤을 고른 뒤', layers }

    const pick: Reaction[] = [{ t: { type: 'ON_CLICK' }, a: [{ go: id, tr: { type: 'SMART_ANIMATE', d: 0.35, e: 'EASE_OUT' } }] }]
    const easel = flow.screens[before].hots.find((hot) => hot.n === EASEL)!
    const doll = flow.screens[before].hots.find((hot) => hot.n !== EASEL && hot.n.startsWith('고르기 / '))!
    // 그리기로 가는 연결은 이젤에서 "가자!"로 옮긴다
    const draw = easel.on
    flow.screens[id] = {
      hots: flow.screens[after].hots.flatMap((hot) => {
        if (hot.n === EASEL) return [{ ...doll, layer: layers.find((L) => L.n === doll.n)!.id }]
        return [hot.n === '가자!' ? { ...hot, on: draw } : hot]
      }),
    }
    for (const one of [before, after]) flow.screens[one].hots.find((hot) => hot.n === EASEL)!.on = pick
  }
}
