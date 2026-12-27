import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import type { ShelfBook } from '../../../../api/booksClient'
import { badgeFont, BOOKS, COVERS, demoBooks, shelfLook } from '../../data/myBooks'
import { FRESH_MS } from '../../flow/guide'
import { View } from '../view'
import { mountShelf, shelfImages, shelfWidth } from './shelf'

const pic = (key: string) => Object.assign(document.createElement('img'), { alt: key })
const opened = vi.fn()
const mount = (count: number) => {
  const view = new View(document.body, pic)
  mountShelf(view, BOOKS.slice(0, count), opened)
  const shelf = view.root.querySelector<HTMLElement>('.kid-shelf')!
  const slid = vi.fn()
  shelf.scrollTo = slid as never
  return { view, shelf, slid, books: [...shelf.querySelectorAll('button')], hint: () => view.root.querySelector('.kid-shelf-hint') }
}

beforeEach(() => { vi.useFakeTimers(); opened.mockClear() })
afterEach(() => { document.body.replaceChildren(); vi.useRealTimers() })

test('책장 모습은 다섯 가지이고 숫자는 실제 권수에 맞춰 작아진다', () => {
  expect([0, 1, 3, 4, 6, 7, 9, 10, 12, 40].map(shelfLook)).toEqual([0, 3, 3, 6, 6, 9, 9, 12, 12, 12])
  expect([9, 12, 100].map(badgeFont)).toEqual([0.52, 0.45, 0.34])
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

test('다 보이는 책은 열고, 잘려 보이는 책은 다 보이게 민다. 막 들어왔을 때는 눌리지 않는다', () => {
  const { books, slid } = mount(12)
  books[0].click()
  expect(opened).not.toHaveBeenCalled()
  vi.advanceTimersByTime(FRESH_MS)
  books[0].click()
  expect(opened).toHaveBeenCalledExactlyOnceWith(COVERS.whale)
  books[6].click()
  expect(opened).toHaveBeenCalledOnce()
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
  expect(opened).toHaveBeenCalledExactlyOnceWith(COVERS.pigs)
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
  expect(shelfImages([...saved, 'whale'])).toEqual(['shelf-cover-whale', 'shelf-hint-arrow', 'shelf-hint-finger'])
  const selected = vi.fn()
  const view = new View(document.body, pic)
  mountShelf(view, saved, selected)
  const buttons = [...view.root.querySelectorAll<HTMLButtonElement>('.kid-book')]
  vi.advanceTimersByTime(FRESH_MS)
  expect(buttons.map((b) => b.getAttribute('aria-label'))).toEqual(saved.map((b) => b.title))
  expect(buttons[0].textContent).toBe(saved[0].title)
  expect(buttons[0].querySelectorAll('img')).toHaveLength(1)
  const firstImg = buttons[0].querySelector('img')!
  expect(firstImg.src).toBe(saved[0].cover)
  expect(firstImg.referrerPolicy).toBe('no-referrer')
  expect(buttons[1].querySelector('img')!.getAttribute('src')).toBe('/assets/kid/home/cover.webp')
  firstImg.onerror?.(new Event('error'))
  expect(firstImg.getAttribute('src')).toBe('/assets/kid/home/cover.webp')
  buttons[1].click()
  expect(selected).toHaveBeenCalledExactlyOnceWith(saved[1].title)
  view.destroy()
})
