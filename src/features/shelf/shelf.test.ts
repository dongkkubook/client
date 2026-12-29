import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import type { ShelfBook } from '../../api/booksClient'
import { BOOKS, demoBooks } from './books'
import { FRESH_MS, SAME_SPOT_MS } from '../../screen-player/guide'
import { showPicture } from '../../screen-player/cover'
import { View } from '../../screen-player/view'
import { mountShelf, shelfImages, shelfWidth, type ShelfSpot } from './shelf'

const pic = (key: string) => Object.assign(document.createElement('img'), { alt: key })
const opened = vi.fn()
const pulledOut = vi.fn()
let spot: ShelfSpot
const mount = (count: number) => {
  const view = new View(document.body, pic)
  mountShelf(view, BOOKS.slice(0, count), spot, opened, pulledOut)
  const shelf = view.root.querySelector<HTMLElement>('.kid-shelf')!
  const slid = vi.fn()
  shelf.scrollTo = slid as never
  return { view, shelf, slid, books: [...shelf.querySelectorAll('button')], hint: () => view.root.querySelector('.kid-shelf-hint') }
}

beforeEach(() => {
  vi.useFakeTimers()
  spot = { left: null }
  Element.prototype.animate = vi.fn() as unknown as Element['animate']
  opened.mockClear()
  pulledOut.mockClear()
})
afterEach(() => {
  document.body.replaceChildren()
  Reflect.deleteProperty(Element.prototype, 'animate')
  vi.useRealTimers()
})

test('권수는 개발할 때만 주소로 바꿀 수 있다', () => {
  expect(demoBooks('?books=2', true)).toEqual(['whale', 'hare'])
  expect(demoBooks('?books=0', true)).toEqual([])
  expect(demoBooks('?books=2', false)).toBe(BOOKS)
})

test('6권까지는 한 화면에 다 보여 밀리지 않고 손가락 안내도 없다', () => {
  expect([1, 6].map(shelfWidth)).toEqual([1158, 1158])
  expect(shelfWidth(7)).toBeGreaterThan(1158)
  const { hint } = mount(6)
  vi.advanceTimersByTime(20_000)
  expect(hint()).toBeNull()
})

test('다 보이는 책은 열고, 막 들어왔을 때는 눌리지 않는다', () => {
  const { books } = mount(12)
  books[0].click()
  expect(opened).not.toHaveBeenCalled()
  vi.advanceTimersByTime(FRESH_MS)
  books[0].click()
  expect(opened).toHaveBeenCalledExactlyOnceWith('whale')
})

test('잘려 보이는 책은 다 보이게 민다', () => {
  const { books, slid } = mount(12)
  vi.advanceTimersByTime(FRESH_MS)
  books[6].click()
  expect(opened).not.toHaveBeenCalled()
  expect(slid).toHaveBeenCalledWith(expect.objectContaining({ left: 299.76 }))
})

test('마우스로 밀고 손을 뗄 때는 책이 열리지 않고 칸에 맞춰 서며, 그 뒤에 키보드로 누르면 열린다', () => {
  const { shelf, books, slid } = mount(12)
  vi.advanceTimersByTime(FRESH_MS)
  const at = (type: string, clientX: number) => new MouseEvent(type, { clientX, bubbles: true })
  shelf.dispatchEvent(Object.assign(at('pointerdown', 600), { pointerType: 'mouse' }))
  window.dispatchEvent(at('pointermove', 400))
  expect(shelf.scrollLeft).toBe(200)
  window.dispatchEvent(at('pointerup', 400))
  books[2].click()
  expect(opened).not.toHaveBeenCalled()
  expect(slid).toHaveBeenCalledWith(expect.objectContaining({ left: 299.76 }))
  // 키보드의 Enter는 pointerdown 없이 click만 온다
  vi.advanceTimersByTime(0)
  books[2].click()
  expect(opened).toHaveBeenCalledExactlyOnceWith('pigs')
})

test('더 밀 곳이 없는 쪽으로 밀 때만 브라우저가 뒤로·앞으로 가지 않게 막는다', () => {
  const { shelf } = mount(12)
  Object.defineProperties(shelf, { scrollWidth: { value: 2000 }, clientWidth: { value: 1158 } })
  const touch = (type: string, clientX: number) => {
    const e = Object.assign(new Event(type, { cancelable: true }), { touches: [{ clientX }] })
    shelf.dispatchEvent(e)
    return e.defaultPrevented
  }
  const blocked = (left: number, ...path: number[]) => { shelf.scrollLeft = left; touch('touchstart', 500); return path.map((x) => touch('touchmove', x)) }
  expect(blocked(0, 600, 700)).toEqual([true, true])
  expect(blocked(842, 400, 300)).toEqual([true, true])
  expect(blocked(400, 600, 400)).toEqual([false, false])
  // 손을 떼지 않고 방향을 바꾸면, 처음 댄 곳을 지나지 않아도 바로 밀린다
  expect(blocked(0, 600, 550, 650)).toEqual([true, false, true])
  expect(blocked(842, 400, 450, 350)).toEqual([true, false, true])
})

test('한 손가락이 닿아 있어도 두 번째 손가락으로 밀린다', () => {
  const { shelf, slid } = mount(12)
  const at = (type: string, pointerId: number, clientX: number) => Object.assign(new MouseEvent(type, { clientX, bubbles: true }), { pointerType: 'touch', pointerId, isPrimary: pointerId === 1 })
  shelf.dispatchEvent(at('pointerdown', 1, 100))
  window.dispatchEvent(at('pointermove', 1, 50))
  expect(shelf.scrollLeft).toBe(0)
  shelf.dispatchEvent(at('pointerdown', 2, 600))
  window.dispatchEvent(at('pointermove', 1, 90))
  window.dispatchEvent(at('pointermove', 2, 400))
  expect(shelf.scrollLeft).toBe(200)
  window.dispatchEvent(at('pointerup', 1, 90))
  expect(slid).not.toHaveBeenCalled()
  window.dispatchEvent(at('pointerup', 2, 400))
  expect(slid).toHaveBeenCalledWith(expect.objectContaining({ left: 299.76 }))

  // 두 번째 손가락부터는 브라우저가 가져가지 못하게 막고, 한 손가락은 브라우저에 맡긴다
  const blocked = (fingers: number) => !shelf.dispatchEvent(Object.assign(new Event('touchstart', { cancelable: true }), { touches: Array(fingers).fill({ clientX: 0 }) }))
  expect([blocked(1), blocked(2)]).toEqual([false, true])
})

test('손가락 안내는 두 번까지만 나오고, 한 번 밀어 보면 다시 나오지 않는다', () => {
  const { shelf, hint, view } = mount(12)
  vi.advanceTimersByTime(900)
  expect(hint()).not.toBeNull()
  vi.advanceTimersByTime(2500)
  expect(hint()).toBeNull()
  vi.advanceTimersByTime(8000)
  expect(hint()).not.toBeNull()
  vi.advanceTimersByTime(20_000)
  expect(hint()).toBeNull()

  shelf.dispatchEvent(new Event('scroll'))
  view.destroy()
  const again = mount(12)
  vi.advanceTimersByTime(20_000)
  expect(again.hint()).toBeNull()
})

test('저장 책은 제목을 텍스트로 보여 주고, 표지가 없거나 깨지면 기본 표지를 쓴다', () => {
  const saved: ShelfBook[] = [
    { id: 'book-a', title: '<img src=x onerror=alert(1)>', date: '', cover: 'https://covers.example/a.webp', voiceId: null },
    { id: 'book-b', title: '<img src=x onerror=alert(1)>', date: '', cover: null, cutout: null, voiceId: null },
  ]
  expect(shelfImages([...saved, 'whale'])).toEqual(['book-body-yellow', 'book-body-blue', 'book-art-whale', 'book-body-blue', 'book-art-whale', 'shelf-hint-arrow', 'shelf-hint-finger', 'shelf-sparkle', 'shelf-sparkle'])
  const view = new View(document.body, pic)
  mountShelf(view, saved, spot, opened, pulledOut)
  const buttons = [...view.root.querySelectorAll<HTMLButtonElement>('.kid-book')]
  vi.advanceTimersByTime(FRESH_MS)
  expect(buttons.map((b) => b.getAttribute('aria-label'))).toEqual(saved.map((b) => b.title))
  expect(buttons[0].textContent).toBe(saved[0].title)
  const look = (b: HTMLElement) => [...b.querySelectorAll('img')].map((img) => img.alt || img.src)
  expect(buttons.map(look)).toEqual([['book-body-yellow', saved[0].cover], ['book-body-blue', 'book-art-whale']])
  const scene = buttons[0].querySelectorAll('img')[1]
  expect(scene.referrerPolicy).toBe('no-referrer')
  scene.onerror?.(new Event('error'))
  expect(look(buttons[0])).toEqual(['book-body-blue', 'book-art-whale'])
  expect(buttons[0].textContent).toBe(saved[0].title)
  view.destroy()
})

test('저장한 옛날 동화는 정해진 표지 앞에 아이 그림을 붙이고, 자유 동화는 노란 틀에 담는다. 그림이 깨진 옛날 동화는 정해진 표지 그대로다', () => {
  const cutout = 'https://covers.example/me.png'
  const book = (id: string, title: string, classic: ShelfBook['classic'], drawing: string | null): ShelfBook => ({ id, title, classic, date: '', cover: null, cutout: drawing, voiceId: null })
  const saved = [book('a', '빨간 모자', 'red_hood', cutout), book('b', '빨간 모자', 'red_hood', null), book('c', '문어의 바다 여행', null, cutout)]
  const view = new View(document.body, pic)
  mountShelf(view, saved, spot, opened, pulledOut)
  const looks = () => [...view.root.querySelectorAll('.kid-book')].map((b) => [...b.querySelectorAll('img')].map((img) => img.alt || img.className))
  expect(looks()).toEqual([
    ['book-body-red', 'book-art-red', 'kid-cover-drawing kid-cover-guest'],
    ['book-body-red', 'book-art-red'],
    ['book-body-yellow', 'kid-cover-drawing'],
  ])
  view.root.querySelector<HTMLImageElement>('.kid-cover-guest')!.onerror?.(new Event('error'))
  expect(looks()[0]).toEqual(looks()[1])
  view.destroy()
})

/** 서버의 책 하나를 꺼내 놓는다. arrive를 부르면 속 장이 온다 */
const pullSaved = () => {
  const saved: ShelfBook = { id: 'book-a', title: '무지개 다리', date: '', cover: null, voiceId: null }
  let arrive!: (ok: boolean) => void
  const load = vi.fn(() => new Promise<boolean>((done) => { arrive = done }))
  const fetching = { show: vi.fn<(cover: Element, back: () => void) => () => Promise<boolean>>(() => async () => true), close: vi.fn(), putBack: vi.fn() }
  const view = new View(document.body, pic)
  mountShelf(view, [saved], { left: null }, opened, pulledOut, load, undefined, fetching)
  vi.advanceTimersByTime(FRESH_MS)
  const button = view.root.querySelector<HTMLButtonElement>('.kid-book')!
  button.click()
  const out = () => view.root.querySelector<HTMLElement>('.kid-pulled')
  return { view, saved, button, out, load, fetching, arrive: async (ok: boolean) => { arrive(ok); await vi.advanceTimersByTimeAsync(0) } }
}

test('저장 책은 바로 꺼내 제목을 보여 주고, 그 사이에 속 장이 오면 로딩창 없이 펼친다', async () => {
  const { view, saved, button, out, load, fetching, arrive } = pullSaved()
  expect([opened.mock.calls, load.mock.calls]).toEqual([[[saved]], [[saved]]])
  expect([out()!.textContent, out()!.getAttribute('aria-label'), button.childElementCount]).toEqual(['무지개 다리', '무지개 다리', 0])
  await arrive(true)
  expect(pulledOut).not.toHaveBeenCalled()
  await vi.advanceTimersByTimeAsync(5000)
  expect([pulledOut.mock.calls.length, fetching.show.mock.calls.length]).toEqual([1, 0])
  view.destroy()
})

test.each([['제목을 다 보여 줬을 때', false], ['커진 책을 한 번 더 눌렀을 때', true]])('%s 속 장이 아직이면 로딩창을 띄우고, 오면 펼친다', async (_when, taps) => {
  const { view, out, fetching, arrive } = pullSaved()
  if (taps) {
    await vi.advanceTimersByTimeAsync(1500)
    out()!.click()
    await vi.advanceTimersByTimeAsync(200)
  } else await vi.advanceTimersByTimeAsync(5000)
  expect([fetching.show.mock.calls.length, fetching.show.mock.lastCall![0], pulledOut.mock.calls.length]).toEqual([1, out()!.querySelector('.kid-cover'), 0])
  await arrive(true)
  expect(pulledOut).toHaveBeenCalledOnce()
  view.destroy()
})

test('속 장을 받지 못했거나 로딩창에서 뒤로를 누르면 책을 제자리에 꽂고, 다시 꺼낼 수 있다', async () => {
  const { view, button, out, fetching, arrive } = pullSaved()
  await arrive(false)
  await vi.advanceTimersByTimeAsync(1000)
  expect([out(), button.childElementCount, button.classList.contains('kid-hole'), fetching.putBack.mock.calls.length]).toEqual([null, 1, false, 1])
  button.click()
  await vi.advanceTimersByTimeAsync(5000)
  fetching.show.mock.lastCall![1]()
  await arrive(false)
  await vi.advanceTimersByTimeAsync(5000)
  expect([out(), button.childElementCount, fetching.putBack.mock.calls.length, pulledOut.mock.calls.length]).toEqual([null, 1, 2, 0])
  view.destroy()
})

test('책을 누르면 그 자리가 비고 가운데로 나와, 제목을 보여 준 뒤 한 번만 펼친다. 꺼내는 동안 다른 책은 눌리지 않는다', () => {
  const { view, books } = mount(12)
  vi.advanceTimersByTime(FRESH_MS)
  books[0].click()
  const out = view.root.querySelector<HTMLElement>('.kid-pulled')!
  expect(out.querySelector('img')!.alt).toBe('book-body-blue')
  expect([books[0].childElementCount, books[0].classList.contains('kid-hole')]).toEqual([0, true])
  books[2].click()
  books[0].click()
  vi.advanceTimersByTime(1700)
  expect(pulledOut).not.toHaveBeenCalled()
  vi.advanceTimersByTime(5000)
  expect(pulledOut).toHaveBeenCalledOnce()
  expect(opened).toHaveBeenCalledExactlyOnceWith('whale')
})

test('제목을 보여 줄 때 한 번 더 누르면 바로 펼치고, 나오는 도중에 누른 것은 세지 않는다', () => {
  const { view, books } = mount(12)
  vi.advanceTimersByTime(FRESH_MS)
  books[0].click()
  const out = view.root.querySelector<HTMLElement>('.kid-pulled')!
  out.click()
  vi.advanceTimersByTime(1000)
  expect(pulledOut).not.toHaveBeenCalled()
  out.click()
  out.click()
  vi.advanceTimersByTime(200)
  expect(pulledOut).toHaveBeenCalledOnce()
  vi.advanceTimersByTime(5000)
  expect(pulledOut).toHaveBeenCalledOnce()
})

test('키보드로 꺼내면 초점이 꺼낸 책으로 옮겨 가 Enter를 한 번 더 누르면 펼쳐진다. 책장은 밀리지 않는다', () => {
  const { view, books } = mount(12)
  vi.advanceTimersByTime(FRESH_MS + 1)
  const focus = vi.spyOn(HTMLElement.prototype, 'focus')
  books[0].focus()
  books[0].click()
  const out = view.root.querySelector('.kid-pulled')
  expect(document.activeElement).toBe(out)
  expect(focus).toHaveBeenLastCalledWith({ preventScroll: true })
  focus.mockRestore()
  vi.advanceTimersByTime(1000)
  ;(document.activeElement as HTMLElement).click()
  vi.advanceTimersByTime(200)
  expect(pulledOut).toHaveBeenCalledOnce()
})

test('속 장이 없는 책은 알리기만 하고 꽂아 둔다', () => {
  const { view, books } = mount(12)
  vi.advanceTimersByTime(FRESH_MS)
  books[3].click()
  expect(opened).toHaveBeenCalledExactlyOnceWith('flower')
  expect(view.root.querySelector('.kid-pulled')).toBeNull()
})

test('꺼내는 도중에 화면이 치워지면 펼치지 않는다. 한 화면에 다 보이는 책장도 그렇다', () => {
  for (const count of [2, 12]) {
    const { view, books } = mount(count)
    vi.advanceTimersByTime(SAME_SPOT_MS)
    books[0].click()
    view.destroy()
    vi.advanceTimersByTime(5000)
    expect(pulledOut).not.toHaveBeenCalled()
  }
})

test('다 읽고 돌아오면 밀어 둔 자리 그대로이고, 귀퉁이를 두 번 눌러도 그 자리의 책이 바로 나오지 않는다', () => {
  const first = mount(12)
  vi.advanceTimersByTime(FRESH_MS)
  first.shelf.scrollLeft = 599.52
  first.books[4].click()
  first.view.destroy()
  const { shelf, books } = mount(12)
  expect(shelf.scrollLeft).toBe(599.52)
  opened.mockClear()
  vi.advanceTimersByTime(FRESH_MS)
  books[4].click()
  expect(opened).not.toHaveBeenCalled()
  vi.advanceTimersByTime(SAME_SPOT_MS)
  books[4].click()
  expect(opened).toHaveBeenCalledExactlyOnceWith('red')
})

test('먼 책일수록 오래 걸려, 어느 책이든 같은 빠르기로 나온다', () => {
  const animate = vi.mocked(Element.prototype.animate)
  /** 책이 나오는 데 걸린 시간 */
  const time = (n: number) => {
    const { books } = mount(12)
    vi.advanceTimersByTime(SAME_SPOT_MS)
    animate.mockClear()
    books[n].click()
    const [frames, total] = animate.mock.calls[0] as [Keyframe[], number]
    return total * (1 - Number(frames[1].offset))
  }
  // 둘째 칸 위는 가운데와 가깝고, 첫 칸은 멀고, 첫 칸 아래는 더 멀다
  const [near, far, farther] = [2, 0, 1].map(time)
  expect(near).toBeLessThan(far)
  expect(far).toBeLessThan(farther)
})

test('이야기의 장면으로 만든 그림이 있으면 그것만 담고, 못 받으면 정해진 표지로 돌아간다. 책장을 보는 동안 만들어진 그림은 앞 그림 위로 나타난다', () => {
  const book: ShelfBook = { id: 'a', title: '빨간  모자', classic: 'red_hood', date: '', cover: null, cutout: 'https://covers.example/me.png', voiceId: null }
  const view = new View(document.body, pic)
  mountShelf(view, [book], spot, opened, pulledOut, undefined, () => 'blob:scene')
  const cover = view.root.querySelector<HTMLElement>('.kid-cover')!
  const looks = () => [...cover.querySelectorAll('img')].map((img) => img.alt || img.src)
  expect(looks()).toEqual(['book-body-red', 'blob:scene'])
  // 이야기 고르기에서 본 제목 그대로다
  expect(cover.textContent).toBe('빨간 모자')
  cover.querySelectorAll('img')[1].onerror?.(new Event('error'))
  expect(looks()).toEqual(['book-body-red', 'book-art-red', book.cutout])
  expect(cover.textContent).toBe('빨간 모자')

  vi.mocked(Element.prototype.animate).mockReturnValue({ finished: { then: (done: () => void) => done() } } as never)
  showPicture(cover, 'blob:late', 400)
  expect(looks()).toEqual(['book-body-red', 'book-art-red', book.cutout, 'blob:late'])
  cover.querySelectorAll('img')[3].onload?.(new Event('load'))
  expect(looks()).toEqual(['book-body-red', 'blob:late'])
  view.destroy()
})
