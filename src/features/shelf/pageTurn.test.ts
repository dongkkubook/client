import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { screenData } from '../../app/screenData'
import { BOOK_COVER, BOOK_SLOT } from './bookScreens'
import { readingOf } from '../../figma/pages'
import { bindInput } from '../../screen-player/input'
import { View } from '../../screen-player/view'
import { bindBook, bindBookDrag } from './pageTurn'

const { screens } = screenData
const [FIRST, SECOND] = ['685:18773', '685:18808']
const pic = (key: string) => Object.assign(document.createElement('img'), { alt: key })
let stage: HTMLElement
let view: View
let unbind: () => void
/** 끝내지 않은 움직임 */
let ends: (() => void)[]
const clicked = vi.fn()

const show = (id: string) => {
  if (view) view.morph(screens[id], 400)
  else (view = new View(stage, pic)).fill(screens[id])
  bindBook(view)
}
const spread = () => view.named('펼친 책')!
const alts = () => [...spread().g.querySelectorAll('img')].map((i) => i.alt)
const button = (name: string) => {
  const el = document.createElement('button')
  el.dataset.hot = '0'
  el.setAttribute('aria-label', name)
  el.onclick = () => clicked(name)
  stage.append(el)
  return el
}
const point = (el: EventTarget, type: string, x: number, y: number, pointerId = 1) => el.dispatchEvent(Object.assign(new MouseEvent(type, { bubbles: true, clientX: x, clientY: y }), { pointerId }))

beforeEach(() => {
  ends = []
  Element.prototype.animate = vi.fn(() => ({ finish() {}, cancel() {}, finished: new Promise<void>((done) => ends.push(done)) })) as unknown as Element['animate']
  stage = document.body.appendChild(document.createElement('div'))
  view = undefined as unknown as View
  unbind = bindBookDrag(stage, (name) => view.named(name))
  clicked.mockClear()
})
afterEach(() => {
  unbind()
  document.body.replaceChildren()
  Reflect.deleteProperty(Element.prototype, 'animate')
})

test('표지를 누르면 표지가 넘어가며 책이 열리고, 끝나면 펼친 책 한 장만 남는다', async () => {
  show(BOOK_COVER)
  const cover = view.named('내 책')!.L.k!
  show(readingOf(FIRST))
  await Promise.resolve()
  const page = spread().L.k!
  expect(alts()).toEqual([page, cover, page])
  ends.forEach((done) => done())
  await new Promise((done) => setTimeout(done))
  expect(alts()).toEqual([page])
  expect(spread().i.style.clipPath).toBe('')
})

test('장을 넘기면 종이가 넘어가고, 거듭 넘겨도 마지막 장 하나만 남는다', async () => {
  show(FIRST)
  const first = spread().L.k!
  show(readingOf(SECOND))
  const second = spread().L.k!
  expect(alts()).toEqual([second, first, first, second])
  // 같은 장을 다 읽은 것은 넘기는 것이 아니다
  show(SECOND)
  expect(alts()).toEqual([second, first, first, second])
  show(FIRST)
  ends.forEach((done) => done())
  await new Promise((done) => setTimeout(done))
  expect(alts()).toEqual([first])
})

test('귀퉁이를 책등 쪽으로 끌면 한 번만 넘어가고, 거꾸로 끌면 넘어가지 않는다', () => {
  show(SECOND)
  const [next, back] = [button('다음 장 (귀퉁이)'), button('앞 장 (귀퉁이)')]
  point(next, 'pointerdown', 800, 500)
  point(window, 'pointermove', 860, 500)
  expect(clicked).not.toHaveBeenCalled()
  point(window, 'pointermove', 700, 500)
  point(window, 'pointermove', 600, 500)
  expect(clicked.mock.calls).toEqual([['다음 장 (귀퉁이)']])
  point(window, 'pointerup', 600, 500)
  point(back, 'pointerdown', 340, 500)
  point(window, 'pointermove', 440, 500)
  expect(clicked).toHaveBeenLastCalledWith('앞 장 (귀퉁이)')
})

test('누르기로 보지 않을 만큼만 귀퉁이를 살짝 밀어도 넘어간다', () => {
  show(SECOND)
  point(button('다음 장 (귀퉁이)'), 'pointerdown', 800, 500)
  point(window, 'pointermove', 785, 500)
  expect(clicked.mock.calls).toEqual([['다음 장 (귀퉁이)']])
})

test('귀퉁이를 조금 끌다 떼면, 끌어 넘기기와 누르기가 겹쳐도 한 번만 넘어간다', async () => {
  show(SECOND)
  const tap = vi.fn()
  const off = bindInput(stage, { tap, resting: () => false }, { clickStage() {}, look() {}, wins: () => false })
  const corner = button('앞 장 (귀퉁이)')
  const touch = (type: string, x: number) =>
    corner.dispatchEvent(Object.assign(new MouseEvent(type, { bubbles: true, clientX: x, clientY: 700 }), { pointerId: 1, pointerType: 'touch', isPrimary: true }))
  for (const far of [5, 20, 35, 60]) {
    tap.mockClear()
    touch('pointerdown', 100)
    touch('pointermove', 100 + far)
    touch('pointerup', 100 + far)
    expect(tap).toHaveBeenCalledOnce()
    await new Promise((done) => setTimeout(done))
  }
  off()
})

test('책을 빈자리까지 끌면 꽂히고, 못 미치면 있던 자리로 돌아온다', () => {
  show(BOOK_SLOT)
  const mine = view.named('내 책')!
  const home = mine.g.style.left
  const el = button('내 책')
  point(el, 'pointerdown', 230, 450)
  // 다른 손가락이 움직인 것은 따라가지 않는다
  point(window, 'pointermove', 500, 450, 2)
  expect(mine.g.style.left).toBe(home)
  point(window, 'pointermove', 300, 450)
  expect(mine.g.style.left).not.toBe(home)
  point(window, 'pointerup', 300, 450)
  expect(clicked).not.toHaveBeenCalled()
  expect(mine.g.style.left).toBe(home)

  point(el, 'pointerdown', 230, 450)
  point(window, 'pointermove', 580, 330)
  // 가까이 가면 꽂힐 크기로 작아진다
  expect(parseFloat(mine.g.style.width)).toBeCloseTo((mine.L.w * 256) / 359, 0)
  point(window, 'pointerup', 580, 330)
  expect(clicked.mock.calls).toEqual([['내 책']])
})

test('끌던 손가락이 끊기면 꽂히지 않는다', () => {
  show(BOOK_SLOT)
  const mine = view.named('내 책')!
  const home = mine.g.style.left
  point(button('내 책'), 'pointerdown', 230, 450)
  point(window, 'pointermove', 580, 330)
  point(window, 'pointercancel', 580, 330)
  expect(clicked).not.toHaveBeenCalled()
  expect(mine.g.style.left).toBe(home)
})

test('꽂히면 책장에 쏙의 자리와 그림이 되고 빈자리는 사라진다', () => {
  show(BOOK_SLOT)
  show('685:18918')
  const mine = view.named('내 책')!
  expect([mine.g.style.left, mine.g.style.width]).toEqual([`${mine.L.x}px`, `${mine.L.w}px`])
  expect((mine.i as HTMLImageElement).alt).toBe(mine.L.k)
  expect(view.named('책이 들어갈 자리')).toBeUndefined()
})
