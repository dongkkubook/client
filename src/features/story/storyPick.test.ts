import { afterEach, beforeEach, expect, test } from 'vitest'
import { screenData } from '../../app/screenData'
import { coverImages, imagesOf } from '../../screen-player/cover'
import { View } from '../../screen-player/view'
import { shelfImages } from '../shelf/shelf'
import { bookImages, GROW, makeBooks, PICKED, PICKED_ART } from './storyPick'

const { screens } = screenData
const NONE = '685:19325'
/** 고른 화면 → 고른 책의 층 이름 */
const BOOK: Record<string, string> = { '685:19350': '책 / 빨간 모자', '685:17269': '책 / 아기돼지 삼형제', '685:19375': '책 / 토끼와 거북이' }
const PICKS = Object.keys(BOOK)
const [HOOD, PIGS, HARE] = PICKS
const layer = (id: string, name: string) => screens[id].layers.find((L) => L.n === name)!

// jsdom에는 움직임이 없다. 무엇이 움직였는지만 적어 둔다
let played: { el: Element; frames: Keyframe[]; id?: string; end: number }[]
let view: View
const pic = (key: string) => Object.assign(document.createElement('img'), { alt: key })
const book = (id: string) => view.named(BOOK[id])!.g
const grown = () => PICKS.filter((id) => (book(id).firstElementChild as HTMLElement).style.transform === PICKED)
const movedIn = (el: Element) => played.filter((p) => el.contains(p.el))
const open = (id: string) => {
  view = new View(document.body, pic)
  view.fill(screens[id])
  makeBooks(view)
  played = []
}
const pick = (id: string) => {
  played = []
  view.morph(screens[id], 350)
  makeBooks(view)
}

beforeEach(() => {
  played = []
  Element.prototype.animate = function (this: Element, frames: Keyframe[], { id, duration, delay = 0 }: KeyframeAnimationOptions) {
    played.push({ el: this, frames, id, end: Number(duration) + delay })
    return { cancel() {}, finish() {}, finished: new Promise(() => {}) }
  } as unknown as Element['animate']
})
afterEach(() => {
  document.body.replaceChildren()
  Reflect.deleteProperty(Element.prototype, 'animate')
})

test('실제 자료: 고르지 않은 책은 네 화면에서 같은 그림, 같은 자리이고, 고른 책도 그림은 같다', () => {
  for (const id of PICKS) {
    for (const name of Object.values(BOOK)) {
      const [small, now] = [layer(NONE, name), layer(id, name)]
      expect(now.k, `${id} ${name}`).toBe(small.k)
      if (name !== BOOK[id]) expect([now.k, now.x, now.y, now.w, now.h], `${id} ${name}`).toEqual([small.k, small.x, small.y, small.w, small.h])
    }
  }
})

test('이야기 고르기와 내 책장은 같은 책 틀과 그림을 쓴다', () => {
  const shelf = shelfImages(['pigs', 'red', 'hare'])
  for (const id of [NONE, ...PICKS]) for (const name of Object.values(BOOK)) expect(shelf, `${id} ${name}`).toEqual(expect.arrayContaining(imagesOf(layer(id, name).k!)))
})

// 세로는 Figma의 상자(b)가 그림 속 책과 어긋나 있어 견주지 않는다. 그 자리(INSET.y)는 두 그림을 겹쳐 쟀다
test('커진 책은 Figma의 고른 그림 속 책과 가로 자리와 크기가 같다', () => {
  const dx = Number(PICKED.match(/-?[\d.]+(?=px)/)![0])
  for (const id of PICKS) {
    const small = layer(NONE, BOOK[id])
    const [bx, , bw] = small.b!
    const [x, , w] = layer(id, BOOK[id]).b!
    expect(small.x + dx + (bx - small.x) * GROW).toBeCloseTo(x, 0)
    expect(bw * GROW).toBeCloseTo(w, 0)
  }
})

test.each(PICKS)('책을 고르면(%s) 같은 책 그림이 그대로 커지고, 나머지 두 책은 움직이지 않는다', (id) => {
  open(NONE)
  const images = [...book(id).querySelectorAll('img')]
  expect(grown()).toEqual([])
  pick(id)
  expect(grown()).toEqual([id])
  expect([...book(id).querySelectorAll('img')]).toEqual(images)
  expect(movedIn(book(id)).some((p) => p.id === 'transform')).toBe(true)
  for (const other of PICKS.filter((q) => q !== id)) expect(movedIn(book(other)), other).toEqual([])
  // 책 그림이 투명해지는 때는 없다
  const art = view.named(BOOK[id])!.i
  expect(played.some((p) => p.el.contains(art) && p.frames.some((f) => 'opacity' in f))).toBe(false)
})

test('다른 책으로 바꾸면 두 책만 움직이고, 앞 책의 테두리와 체크는 책이 다 작아지기 전에 사라진다', () => {
  open(NONE)
  pick(HOOD)
  pick(PIGS)
  expect(grown()).toEqual([PIGS])
  expect(played.every((p) => book(HOOD).contains(p.el) || book(PIGS).contains(p.el))).toBe(true)
  const back = movedIn(book(HOOD))
  const shrink = back.find((p) => p.id === 'transform')!
  for (const p of back.filter((q) => q.id === 'opacity')) expect(p.end).toBeLessThan(shrink.end)
})

test('고른 화면을 바로 열어도 책은 같은 자리에 있고, 움직이지 않고 커져 있다', () => {
  open(HARE)
  expect(grown()).toEqual([HARE])
  const { x, y } = layer(NONE, BOOK[HARE])
  expect([book(HARE).style.left, book(HARE).style.top]).toEqual([`${x}px`, `${y}px`])
})

test('책이 있는 화면은 고르기 전후의 그림을 모두 미리 부른다', () => {
  for (const id of [NONE, ...PICKS]) expect(new Set(bookImages(screens[id].layers)), id).toEqual(new Set([...(['pigs', 'red', 'hare'] as const).flatMap((tale) => coverImages(tale)), PICKED_ART]))
  expect(bookImages(screens['685:17038'].layers)).toEqual([])
})

test('안내 띠는 글이 바뀔 때 앞 글이 먼저 사라지고, 가자! 버튼이 나온 뒤에 손가락이 가리킨다', () => {
  open(NONE)
  const band = view.named('안내 띠')!
  const was = band.i
  pick(HOOD)
  expect([...band.g.children]).toEqual([was, band.i])
  const [out, next] = [was, band.i].map((el) => played.find((p) => p.el === el)!.frames)
  expect(out.find((f) => f.opacity === 0)!.offset).toBeLessThan(next[1].offset!)
  expect(view.named('손가락 안내')!.wait).toBeGreaterThan(view.named('가자! 버튼')!.wait)
})
