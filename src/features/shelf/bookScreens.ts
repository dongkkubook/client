// 완성 책(SCR-08): 표지를 누르면 책이 열리고, 다 읽은 장에서만 귀퉁이가 나온다.
// Figma에는 읽어 주는 중인 화면이 첫 장에만 있어, 나머지 장은 다 읽은 화면에서 귀퉁이를 빼고 만든다.
import { go } from '../../screen-player/actions'
import type { Tale } from '../../screen-player/cover'
import type { Vars } from '../../screen-player/expr'
import { SCREEN, VARIABLE } from '../../figma/ids'
import { pageOf, PAGES, READ, readingOf } from '../../figma/pages'
import type { Flow, Hot, Layer, ScreenDef } from '../../screen-player/types'

/** 책이 나왔어요(SCR-08A) */
export const BOOK_COVER = SCREEN.bookCover
/** 내 책장(SCR-14) */
export const SHELF = SCREEN.shelf
/** 첫 장을 읽어 주는 중(SCR-08B) */
export const FIRST = SCREEN.bookFirst
/** 책장에 꽂기(SCR-08F) */
export const BOOK_SLOT = SCREEN.bookSlot
/** 그 장을 첫 줄부터 다시 들려주는 말풍선 */
export const BOOK_AGAIN = 'book-again'
/** 책장 귀퉁이와 그것을 가리키는 손가락 */
export const isCorner = (L: Pick<Layer, 'n'>) => L.n.endsWith('(귀퉁이)')
/** 책을 읽는 화면. 보고 있지 않은 동안에는 읽는 시간을 멈춘다 */
export const isReading = (id: string) => PAGES.some((page) => readingOf(page) === id)

/** 이야기를 막 끝낸 책에만 있는 화면: "우리가 그렸어요" 장과 책장에 꽂기. 책장에서 꺼낸 책은 거치지 않는다 */
export const isNewOnly = (id: string) => id === readingOf(PAGES[2]) || id === BOOK_SLOT

/** Figma 변수 "고른 동화"(1 빨간 모자, 2 아기돼지, 3 토끼와 거북이). 4는 책장의 "공룡과 파란 고래"를 꺼냈을 때만 쓴다 */
export const TALE = VARIABLE.tale
/** 동화마다 주인공이 다른 그림: 뒤의 장면 카드, 펼친 책 세 장, 첫 장과 둘째 장의 글. 이름 뒤에 -pig, -hood, -turtle이 붙는다 */
export const TALE_ART = ['pe703dacf30', 'p807abc60ae', 'p5c7f6b3fce', 'p30cf561ad0', 'p16174c3fe4', 'pfdbd8f2059']
/** 고른 동화의 주인공. 동화를 고르지 않고 주소로 열면 빨간 모자다 */
export const heroOf = (vars: Vars) => ({ 2: 'pig', 3: 'turtle', 4: 'dino' })[Number(vars[TALE])] ?? 'hood'
/** 주인공 → 표지 */
const COVER: Record<string, Tale> = { hood: 'red', pig: 'pigs', turtle: 'hare', dino: 'whale' }
/** 막 완성한 책이 놓이는 자리. 책장의 표지와 같은 그림을 써서, 그림자까지 든 크기로 적는다 */
const MINE: Record<string, Pick<Layer, 'x' | 'y' | 'w' | 'h' | 'turn'>> = {
  [BOOK_COVER]: { x: 372.4, y: 167.3, w: 462.2, h: 452.7 },
  [BOOK_SLOT]: { x: 47.8, y: 274.6, w: 379, h: 371.2, turn: -5 },
  [SCREEN.bookShelved]: { x: 455, y: 198, w: 292, h: 286 },
}
/** Figma의 책은 공룡 이야기 한 벌뿐이라, 고른 동화의 그림으로 바꾼다. 막 완성한 책은 책장에 꽂히는 표지를 쓴다 */
export const withTale = (def: ScreenDef, hero: string): ScreenDef => ({ ...def, layers: def.layers.map((L) => (L.n === '내 책' && MINE[def.id] ? { ...L, ...MINE[def.id], k: `shelf-cover-${COVER[hero]}` } : L.k && TALE_ART.includes(L.k) ? { ...L, k: `${L.k}-${hero}` } : L)) })
/** 책에서 지금 보이는 장. at은 0부터 세고, mark는 그 장면의 그림을 담으라는 표시다 (savedBook.ts) */
export type Leaf = { at: number; text: string; mark: string }
/** 첫 장과 둘째 장의 화면에 책 한 장을 담는다. 쪽 표시 그림은 세 쪽까지만 있어 뺀다 */
export const withLeaf = (def: ScreenDef, { at, text, mark }: Leaf): ScreenDef => (pageOf(def.id) < 0 ? def : {
  ...def,
  layers: def.layers.flatMap((L) => {
    if (L.n === '쪽 표시') return []
    if (L.n === '펼친 책') return [{ ...L, page: at + 1, k: L.k!.replace(/^[^-]+(-[^-~]+).*/, 'p807abc60ae$1') + mark }]
    return [L.n === '내레이션 말풍선' ? { ...L, k: 'say-book', say: text, txt: text } : L]
  }),
})
/** 개발할 때만 주소에 ?tale=<1~3>을 붙여 다른 동화의 책을 본다 */
export const demoTale = (search: string, allowAddress: boolean) => (allowAddress ? Number(new URLSearchParams(search).get('tale')) || 0 : 0)

export function addStoryBook(screens: Record<string, ScreenDef>, flow: Flow) {
  ;[FIRST, ...PAGES].forEach((id, i) => {
    screens[id].layers = screens[id].layers.map((L) => (L.n === '펼친 책' ? { ...L, page: Math.max(1, i) } : L))
  })
  // Figma의 첫 장을 읽어 주는 화면에는 목소리 얼굴이 보이는데 연결이 없다. 다 읽은 화면과 같게 한다
  const VOICE = '읽어 주는 목소리'
  const voice = flow.screens[PAGES[0]].hots.find(({ n }) => n === VOICE)!
  flow.screens[FIRST].hots.push({ ...voice, layer: screens[FIRST].layers.find(({ n }) => n === VOICE)!.id })

  // 손가락 안내는 늦게 나타나고 그때까지 눌리지 않는다. 먼저 나온 표지와 귀퉁이를 가리지 않게 맨 아래에 둔다
  const isHint = ({ n }: Hot) => Number(n === '손가락 안내')
  for (const id of [BOOK_COVER, PAGES[0], BOOK_SLOT]) flow.screens[id].hots.sort((a, b) => isHint(b) - isHint(a))
  const wait = flow.screens[FIRST].hots.find((hot) => hot.self)!
  PAGES.slice(1).forEach((page, i) => {
    const id = readingOf(page)
    const { layers } = screens[page]
    screens[id] = { ...screens[page], id, code: `${screens[page].code}-reading`, layers: layers.filter((L) => !isCorner(L)) }
    flow.screens[id] = {
      hots: [...flow.screens[page].hots.filter((hot) => !isCorner(hot)), { ...wait, on: [{ ...wait.on[0], a: go(page) }] }],
    }
    for (const on of flow.screens[PAGES[i]].hots.flatMap((hot) => hot.on)) {
      on.a = on.a.map((a) => ('go' in a && a.go === page ? { ...a, go: id } : a))
    }
  })

  // 글을 한 줄씩 읽어 준다. 다 읽은 화면으로 되돌아왔을 때도 첫 줄부터 다시 읽는다. 말풍선을 누르면 그 장을 다시 들려준다
  for (const page of PAGES.slice(0, 2)) for (const id of [readingOf(page), page]) {
    const { id: layer, x, y, w, h } = screens[id].layers.find(({ n }) => n === '내레이션 말풍선')!
    const on = (t: Hot['on'][number]['t']) => [{ t, a: go(page) }]
    flow.screens[id].hots = [
      ...flow.screens[id].hots.filter((hot) => !hot.self),
      { id, n: '(화면)', self: true, on: on({ type: 'AFTER_DELAY', delay: READ }) },
      { id: BOOK_AGAIN, n: '다시 듣기', layer, box: [x, y, w, h], on: on({ type: 'ON_CLICK' }) },
    ]
  }

  // 그린 것이 없으면 "우리가 그렸어요" 장을 건너뛰고 둘째 장에서 바로 책장에 꽂으러 간다. 책장에서 꺼낸 책은 책장으로 돌아간다
  const next = ({ n }: Hot) => n.startsWith('다음 장')
  const [turn, last] = [PAGES[1], PAGES[2]].map((page) => flow.screens[page].hots.find(next)!)
  turn.guest = 'mine'
  flow.screens[PAGES[1]].hots.push({ ...turn, on: last.on, guest: 'none' }, { ...turn, on: [{ ...turn.on[0], a: go(SHELF) }], guest: 'pulled' })
}
