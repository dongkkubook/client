import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { staysFirst } from '../features/story/leaveAsk'
import { bindFeel, bindInput, bindRub, bindSwipe, cancelContacts, readingOrder } from './input'

let stage: HTMLDivElement
let button: HTMLButtonElement
let unbind: () => void
const guide = { tap: vi.fn(), resting: vi.fn(() => false) }
const host = { clickStage: vi.fn(), look: vi.fn(), wins: staysFirst }
const send = (target: EventTarget, type: string, pointerType = 'mouse', x = 0) =>
  target.dispatchEvent(Object.assign(new MouseEvent(type, { bubbles: true, clientX: x }), { pointerType, pointerId: 1 }))

beforeEach(() => {
  vi.useFakeTimers()
  stage = document.body.appendChild(document.createElement('div'))
  stage.innerHTML = '<button data-hot="3" data-layer="a"></button><div class="rest"></div>'
  button = stage.querySelector('button')!
  unbind = bindInput(stage, guide, host)
})
afterEach(() => {
  unbind()
  stage.remove()
  vi.clearAllMocks()
  guide.resting.mockReturnValue(false)
  vi.useRealTimers()
})

test('누를 수 있는 곳을 누르면 그 곳을, 다른 곳을 누르면 화면을 눌렀다고 전하고, 치운 뒤에는 전하지 않는다', () => {
  button.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1, clientX: 40, clientY: 50 }))
  expect(guide.tap).toHaveBeenLastCalledWith(3, [40, 50])
  // 키보드로 누르면 자리가 없다
  button.click()
  expect(guide.tap).toHaveBeenLastCalledWith(3, undefined)
  expect(host.clickStage).not.toHaveBeenCalled()
  stage.querySelector<HTMLElement>('.rest')!.click()
  expect(host.clickStage).toHaveBeenCalledTimes(1)

  unbind()
  button.click()
  expect(guide.tap).toHaveBeenCalledTimes(2)
})

test.each(['mouse', 'pen'])('%s: 끌었다 놓은 것은 누른 것이 아니다. 가만히 누르면 눌린다', (kind) => {
  const press = (dx: number, palm = false) => {
    send(button, 'pointerdown', kind)
    if (palm) window.dispatchEvent(Object.assign(new MouseEvent('pointerdown'), { pointerType: 'touch', pointerId: 2 }))
    button.dispatchEvent(Object.assign(new MouseEvent('click', { bubbles: true, detail: 1, clientX: dx }), { pointerId: 1 }))
  }
  press(-120)
  // 끄는 사이에 손바닥이 닿아도 같다
  press(-120, true)
  expect(guide.tap).not.toHaveBeenCalled()
  press(5)
  expect(guide.tap).toHaveBeenCalledOnce()
})

test('옆으로 밀면 손을 뗄 때 민 쪽을 한 번 알린다. 짧거나 위아래로 민 손길과 끊긴 손길은 뺀다', () => {
  const swipe = vi.fn()
  const off = bindSwipe(stage, swipe)
  const drag = (dx: number, dy = 0, end = 'pointerup') => {
    send(button, 'pointerdown')
    window.dispatchEvent(Object.assign(new MouseEvent(end, { clientX: dx, clientY: dy }), { pointerId: 1 }))
  }
  drag(-120)
  drag(120, 30)
  expect(swipe.mock.calls).toEqual([[1], [-1]])
  drag(-20)
  drag(60, 200)
  drag(-120, 0, 'pointercancel')
  off()
  drag(-120)
  expect(swipe).toHaveBeenCalledTimes(2)
})

test('위에 팝업이 떠 있는 동안에는 가리키는 자리를 전하지 않는다', () => {
  document.body.setAttribute('inert', '')
  send(window, 'pointermove')
  document.body.removeAttribute('inert')
  expect(host.look).not.toHaveBeenCalled()
  send(window, 'pointermove')
  expect(host.look).toHaveBeenCalledOnce()
})

test('초점 테두리는 Tab으로 다닐 때만 보이고, 손으로 누른 뒤에는 다른 키를 눌러도 보이지 않는다', () => {
  const key = (name: string) => button.dispatchEvent(new KeyboardEvent('keydown', { key: name, bubbles: true }))
  send(button, 'pointerdown')
  key('a')
  expect(stage.dataset.keys).toBeUndefined()
  key('Tab')
  expect(stage.dataset.keys).toBe('')
  send(button, 'pointerdown')
  expect(stage.dataset.keys).toBeUndefined()
})

test('아직 눌리지 않는 버튼에서 누르기 시작하면, 앱이 바빠 click이 늦게 와도 아무 일도 하지 않는다', () => {
  const click = () => button.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 }))
  const press = (resting: boolean) => {
    guide.resting.mockReturnValue(resting)
    send(button, 'pointerdown')
    guide.resting.mockReturnValue(false)
    send(window, 'pointerup')
    vi.advanceTimersByTime(1000)
  }
  press(true)
  // 그 사이에 키보드로 누른 것은 듣는다
  button.click()
  expect(guide.tap).toHaveBeenCalledExactlyOnceWith(3, undefined)
  click()
  expect(guide.tap).toHaveBeenCalledOnce()
  expect(host.clickStage).not.toHaveBeenCalled()

  // click이 오지 않은 누르기가 다음 누르기를 막지 않는다
  press(true)
  press(false)
  click()
  expect(guide.tap).toHaveBeenLastCalledWith(3, [0, 0])
})

test('아직 눌리지 않는 버튼을 누르다 취소되어도 다음 키보드 누르기를 막지 않는다', () => {
  guide.resting.mockReturnValue(true)
  send(button, 'pointerdown', 'touch')
  send(window, 'pointercancel', 'touch')
  button.click()
  expect(guide.tap).toHaveBeenCalledExactlyOnceWith(3, undefined)
})

test('앱이 바쁠 때 세 번 넘게 눌러 막은 누르기의 click이 한꺼번에 와도 하나도 듣지 않는다', () => {
  const press = (type: string, pointerId: number, init = {}) =>
    button.dispatchEvent(Object.assign(new MouseEvent(type, { bubbles: true, ...init }), { pointerId, pointerType: 'touch', isPrimary: true }))
  const click = (pointerId: number) => press('click', pointerId, { detail: 1 })
  guide.resting.mockReturnValue(true)
  for (const id of [2, 3, 4]) {
    press('pointerdown', id)
    press('pointerup', id)
  }
  // 쉬는 시간이 끝난 뒤에 닿은 손가락만 듣는다. 막은 click이 그 뒤에 와도 마찬가지다
  guide.resting.mockReturnValue(false)
  press('pointerdown', 5)
  expect(guide.tap).not.toHaveBeenCalled()
  press('pointerup', 5)
  for (const id of [2, 3, 4]) click(id)
  expect(guide.tap).toHaveBeenCalledOnce()
})

test('앱이 바빠 늦게 온 누르기는 손가락이 닿은 때로 보고, 시계가 어긋날 만큼 늦으면 지금으로 본다', () => {
  vi.advanceTimersByTime(10000)
  const now = performance.now()
  for (const [at, when] of [[now - 2600, now - 2600], [now - 3000, now], [now + 500, now]]) {
    const down = new MouseEvent('pointerdown', { bubbles: true })
    Object.defineProperty(down, 'timeStamp', { value: at })
    button.dispatchEvent(down)
    expect(guide.resting).toHaveBeenLastCalledWith(3, [0, 0], when)
  }
})

describe('브라우저가 click을 보내지 않을 때가 있으므로', () => {
  const touch = (target: EventTarget, type: string, pointerId: number, x = 0) =>
    target.dispatchEvent(Object.assign(new MouseEvent(type, { bubbles: true, clientX: x, clientY: 50 }), { pointerType: 'touch', pointerId, isPrimary: pointerId === 1 }))

  test('한 손을 댄 채 다른 손가락으로 누른 버튼을 대신 눌러 주고, 얹어 둔 손을 떼는 것은 누르기로 보지 않는다', () => {
    touch(document.body, 'pointerdown', 1)
    vi.advanceTimersByTime(800)
    touch(button, 'pointerdown', 2, 40)
    touch(button, 'pointerup', 2, 45)
    expect(guide.tap).toHaveBeenCalledExactlyOnceWith(3, [40, 50])
    touch(document.body, 'pointerup', 1)

    // 버튼 위에 얹어 둔 손
    touch(button, 'pointerdown', 1)
    touch(stage, 'pointerdown', 2)
    vi.advanceTimersByTime(800)
    touch(button, 'pointerup', 1)
    expect(guide.tap).toHaveBeenCalledOnce()
    expect(host.clickStage).not.toHaveBeenCalled()
  })

  test('두 손가락으로 한 버튼을 함께 눌러도 한 번만 전한다', () => {
    touch(button, 'pointerdown', 1)
    touch(button, 'pointerdown', 2)
    touch(button, 'pointerup', 1)
    touch(button, 'pointerup', 2)
    expect(guide.tap).toHaveBeenCalledOnce()
  })

  test('한 손가락으로 누른 버튼은 손이 조금 밀려도 떼는 순간 눌러 주고, 멀리 밀렸거나 버튼이 아닌 자리는 대신 누르지 않는다', () => {
    const press = (target: Element, slip: number) => {
      touch(target, 'pointerdown', 1)
      touch(target, 'pointermove', 1, slip)
      touch(target, 'pointerup', 1, slip)
    }
    press(button, 36)
    expect(guide.tap).toHaveBeenCalledExactlyOnceWith(3, [0, 50])
    press(button, 46)
    press(stage.querySelector('.rest')!, 0)
    expect(guide.tap).toHaveBeenCalledOnce()
    expect(host.clickStage).not.toHaveBeenCalled()

    // 책장의 책처럼 길잡이를 거치지 않는 버튼도 같다
    const book = stage.appendChild(document.createElement('button'))
    book.onclick = vi.fn()
    press(book, 36)
    expect(book.onclick).toHaveBeenCalledOnce()
  })

  test('대신 눌러 준 손가락의 click은 다음 손가락이 닿은 뒤에 늦게 와도 버리고, 다른 손가락의 click은 듣는다', () => {
    unbind()
    const listen = vi.spyOn(stage, 'addEventListener')
    unbind = bindInput(stage, guide, host)
    // 시험에서는 브라우저가 보낸 click(isTrusted)을 만들 수 없어, 그것을 거르는 함수를 바로 부른다
    const sift = listen.mock.calls.find(([type, , first]) => type === 'click' && first)![1] as (e: unknown) => void
    const dropped = (pointerId?: number) => {
      const stopPropagation = vi.fn()
      sift({ isTrusted: true, detail: 1, pointerId, stopPropagation })
      return stopPropagation.mock.calls.length > 0
    }
    touch(button, 'pointerdown', 1)
    touch(button, 'pointerup', 1)
    touch(button, 'pointerdown', 2)
    vi.advanceTimersByTime(200)
    expect(dropped(1)).toBe(true)
    expect(dropped(2)).toBe(false)
    // 같은 번호로 다시 닿으면 새 누르기다
    touch(button, 'pointerup', 2)
    touch(button, 'pointerdown', 2)
    vi.advanceTimersByTime(200)
    expect(dropped(2)).toBe(false)
    // 손가락 번호가 없는 click은, 대신 눌러 준 뒤 새로 닿은 손가락이 없을 때만 버린다
    touch(button, 'pointerup', 2)
    vi.advanceTimersByTime(200)
    expect(dropped()).toBe(true)
    touch(button, 'pointerdown', 1)
    expect(dropped()).toBe(false)
  })

  test('나가기 확인의 두 버튼을 함께 누르면 어느 손을 먼저 떼어도 이야기에 남고, 손바닥을 얹어 둔 것이면 누른 쪽을 듣는다', () => {
    stage.innerHTML = '<button data-hot="0" data-layer="leave-stay"></button><button data-hot="1" data-layer="leave-go"></button>'
    const [stay, leave] = stage.querySelectorAll('button')
    const together = (first: 1 | 2, rest = 0, keep = 0) => {
      guide.tap.mockClear()
      touch(stay, 'pointerdown', 1, 10)
      vi.advanceTimersByTime(rest)
      touch(leave, 'pointerdown', 2, 90)
      vi.advanceTimersByTime(keep)
      for (const id of [first, 3 - first]) touch(id === 1 ? stay : leave, 'pointerup', id, id === 1 ? 10 : 90)
      return guide.tap.mock.calls[0]
    }
    expect(together(1)).toEqual([0, [10, 50]])
    expect(together(2)).toEqual([0, [10, 50]])
    expect(guide.tap).toHaveBeenCalledOnce()
    expect(together(2, 800)).toEqual([1, [90, 50]])
    for (const first of [1, 2] as const) {
      // 확인이 나타나는 중이라 "더 볼래!"를 먼저 짚은 손은 버려졌을 때
      guide.resting.mockReturnValueOnce(true)
      expect(together(first, 400)).toEqual([0, [10, 50]])
      // "더 볼래!"를 누른 지 0.7초가 넘어서 뗄 때
      expect(together(first, 500, 300)).toEqual([0, [10, 50]])
    }
  })

  test('밀거나, 취소되거나, 아직 쉬는 버튼에서 시작한 것은 눌러 주지 않는다', () => {
    touch(document.body, 'pointerdown', 1)
    touch(button, 'pointerdown', 2)
    touch(button, 'pointerup', 2, 60)
    // 멀리 밀었다가 시작한 자리로 돌아와 떼어도 민 것이다
    touch(button, 'pointerdown', 2, 40)
    touch(button, 'pointermove', 2, 120)
    touch(button, 'pointermove', 2, 45)
    touch(button, 'pointerup', 2, 45)
    touch(button, 'pointerdown', 2)
    touch(button, 'pointercancel', 2)
    touch(button, 'pointerup', 2)
    guide.resting.mockReturnValue(true)
    touch(button, 'pointerdown', 2)
    guide.resting.mockReturnValue(false)
    touch(button, 'pointerup', 2)
    expect(guide.tap).not.toHaveBeenCalled()
  })
})

test('줄어든 무대에서도 가리키는 자리를 1194×834 좌표로 전한다', () => {
  stage.getBoundingClientRect = () => ({ left: 100, top: 0, width: 597 }) as DOMRect
  send(window, 'pointermove', 'mouse', 200)
  expect(host.look).toHaveBeenCalledWith(200, 0)
})

test('누르는 동안과 마우스를 올린 동안의 층을 전한다. 손가락에는 호버가 없고, 밀려나면 놓은 것으로 본다', () => {
  const feelHost = { hover: vi.fn(), press: vi.fn(), resting: vi.fn(() => false) }
  let under: Element = button
  document.elementFromPoint = () => under
  const feel = bindFeel(stage, feelHost)

  send(button, 'pointermove')
  expect(feelHost.hover).toHaveBeenLastCalledWith('a')
  send(button, 'pointerdown', 'touch')
  expect(feelHost.hover).toHaveBeenLastCalledWith(null)
  expect(feelHost.press).toHaveBeenLastCalledWith('a')
  expect(feel.touched()).toBe(false)
  send(button, 'pointerup', 'touch')
  expect(feelHost.press).toHaveBeenLastCalledWith(null)
  expect(feel.touched()).toBe(true)

  send(button, 'pointerdown')
  under = stage
  send(stage, 'pointermove', 'mouse', 5)
  expect(feelHost.press).toHaveBeenLastCalledWith(null)

  // 아직 눌리지 않는 버튼은 눌린 모습도 보이지 않는다
  under = button
  feelHost.press.mockClear()
  feelHost.resting.mockReturnValue(true)
  send(button, 'pointerdown')
  expect(feelHost.press).not.toHaveBeenCalled()
  feel.dispose()
  Reflect.deleteProperty(document, 'elementFromPoint')
})

test('누를 곳을 위에서 아래, 같은 줄은 왼쪽에서 오른쪽으로 늘어놓는다', () => {
  const spot = (name: string, box: number[]) => ({ name, box })
  const spots = [
    spot('오른쪽 카드', [614, 224, 340, 320]),
    spot('왼쪽 카드', [240, 230, 340, 320]),
    spot('멈춤', [902, 26, 120, 120]),
    spot('홈', [36, 26, 120, 120]),
  ]
  expect(readingOrder(spots).map((o) => o.name)).toEqual(['홈', '멈춤', '왼쪽 카드', '오른쪽 카드'])
})

test('문지른 자리를 빠뜨리지 않고 알리고, 위쪽 버튼에서 시작한 손길과 그만 듣기로 한 손길은 알리지 않는다', () => {
  const rub = vi.fn(() => 120)
  let rubs = true
  const stop = bindRub(stage, rub, (layer) => layer === 'a', () => rubs)
  const rest = stage.querySelector('.rest')!
  send(rest, 'pointermove', 'touch', 300)
  send(button, 'pointerdown', 'touch', 0)
  send(button, 'pointermove', 'touch', 300)
  expect(rub).not.toHaveBeenCalled()
  send(rest, 'pointerdown', 'touch', 0)
  send(rest, 'pointermove', 'touch', 300)
  expect(rub.mock.calls).toEqual([[0, 0, true], [120, 0, false], [240, 0, false]])
  // 좁은 곳을 왔다 갔다 해도 움직인 길이만큼 알린다
  for (const x of [270, 300, 270]) send(rest, 'pointermove', 'touch', x)
  expect(rub).toHaveBeenLastCalledWith(300, 0, false)
  rub.mockReturnValue(0)
  send(rest, 'pointermove', 'touch', 900)
  send(rest, 'pointermove', 'touch', 0)
  expect(rub).toHaveBeenCalledTimes(5)
  // 버튼 위에서 밀기 시작해도, 그다음 누르기를 크롬이 버리지 않게 막는다
  const swipe = () => !button.dispatchEvent(new Event('touchmove', { bubbles: true, cancelable: true }))
  expect(swipe()).toBe(true)
  rubs = false
  expect(swipe()).toBe(false)
  stop()
})

test('화면을 넘기면 이전 두 손의 문지르기·밀기·대리 탭·늦은 클릭만 버린다', () => {
  const rub = vi.fn(() => 10)
  const swipe = vi.fn()
  const stopRub = bindRub(stage, rub, () => false, () => true)
  const stopSwipe = bindSwipe(stage, swipe)
  const touch = (type: string, pointerId: number, clientX = 0) =>
    button.dispatchEvent(new PointerEvent(type, { pointerId, pointerType: 'touch', bubbles: true, detail: 1, clientX }))
  touch('pointerdown', 1)
  touch('pointerdown', 2)
  cancelContacts(stage)
  touch('pointermove', 1, 200)
  touch('pointerup', 1, 200)
  touch('pointerup', 2)
  expect(rub).toHaveBeenCalledTimes(2)
  expect(swipe).not.toHaveBeenCalled()
  expect(guide.tap).not.toHaveBeenCalled()
  touch('pointerdown', 3)
  touch('click', 1)
  touch('click', 2)
  expect(guide.tap).not.toHaveBeenCalled()
  touch('pointerup', 3)
  expect(guide.tap).toHaveBeenCalledOnce()
  touch('pointerdown', 1)
  touch('pointercancel', 1)
  touch('pointerdown', 1)
  touch('pointerup', 1)
  expect(guide.tap).toHaveBeenCalledTimes(2)
  stopSwipe()
  stopRub()
})
