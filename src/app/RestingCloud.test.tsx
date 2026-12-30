import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import type { Cloud } from '../api/offline'
import { SAME_SPOT_MS } from '../screen-player/guide'
import { LONG_MS, RestingCloud } from './RestingCloud'

let container: HTMLElement
let root: Root
const onHome = vi.fn()
/** 하던 이야기가 있는지 */
let telling = false
const show = (cloud: Cloud | null, going = false, shelf = false) => act(() => root.render(<RestingCloud cloud={cloud} friend={{ id: 'kong', name: '콩이' }} telling={() => telling} going={going} shelf={shelf} onHome={onHome} />))
const press = (name: string) => act(() => container.querySelector<HTMLElement>(`[aria-label="${name}"]`)!.click())
const pass = (ms: number) => act(() => vi.advanceTimersByTime(ms))
const says = () => container.querySelector('.kid-lines')!.textContent
const adult = () => container.querySelector('.kid-cloud-adult')?.textContent
/** 보이는 구름 */
const face = () => [...container.querySelectorAll<HTMLImageElement>('.kid-cloud-body img')].find(({ style }) => style.visibility === 'visible')!.src.match(/cloud-(\w+)/)![1]

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.useFakeTimers()
  onHome.mockReset()
  telling = false
  container = document.body.appendChild(document.createElement('div'))
  root = createRoot(container)
})
afterEach(() => {
  act(() => root.unmount())
  container.remove()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

test('자는 구름을 누르면 하품하고 다시 잔다', () => {
  show('lost')
  expect([face(), says()]).toEqual(['sleep', '구름이 쉬고 있어요잠깐만 기다려 줄래요?'])
  press('쉬는 구름')
  expect(face()).toBe('yawn')
  pass(1000)
  // 하품하는 동안 또 누르면 처음부터 다시 한다
  press('쉬는 구름')
  pass(1000)
  expect(face()).toBe('yawn')
  pass(600)
  expect(face()).toBe('sleep')
})

test('오래 끊기면 어른을 부르자고 하고, 보호자에게 알린다. 서버가 안 되는 때는 보호자 글을 뺀다', () => {
  show('lost')
  pass(LONG_MS - 1)
  expect([says(), adult()]).toEqual(['구름이 쉬고 있어요잠깐만 기다려 줄래요?', undefined])
  pass(1)
  expect([says(), adult()]).toEqual(['이야기는 그대로 있어요어른을 불러 줄래요?', '보호자님, 인터넷 연결을 확인해 주세요'])
  show('broken')
  expect([says(), adult()]).toEqual(['이야기는 그대로 있어요어른을 불러 줄래요?', undefined])
  // 책장에는 하던 이야기가 없다
  show('lost', false, true)
  expect(says()).toBe('책은 그대로 있어요어른을 불러 줄래요?')
})

test('홈 버튼은 쉬는 동안에만 있고, 다시 이어지면 구름이 깬다', () => {
  show('lost')
  press('홈')
  expect(onHome).toHaveBeenCalledOnce()
  pass(LONG_MS)
  show('awake')
  expect([face(), says(), adult(), container.querySelector<HTMLElement>('[aria-label="홈"]')!.hidden]).toEqual(['awake', '구름이 깼어요!이어서 가요!', undefined, true])
})

test('하던 이야기가 있으면 나가기 전에 묻고, "뒤로"는 구름으로 "그만 볼래!"는 홈으로 간다', () => {
  const seen = () => [...container.querySelectorAll('button')].filter(({ hidden }) => !hidden).map((one) => one.ariaLabel)
  telling = true
  show('lost')
  press('홈')
  expect([says(), seen(), onHome.mock.calls.length]).toEqual(['구름이 아직 쉬고 있어요그만 볼까요?', ['뒤로', '그만 볼래!', '쉬는 구름'], 0])
  // 묻는 동안에도 쉰 시간은 이어서 센다
  pass(LONG_MS)
  expect(adult()).toBe(undefined)
  press('뒤로')
  expect([says(), seen(), !!adult()]).toEqual(['이야기는 그대로 있어요어른을 불러 줄래요?', ['홈', '쉬는 구름'], true])
  press('홈')
  press('그만 볼래!')
  expect(onHome).toHaveBeenCalledOnce()
})

test('묻는 동안 다시 이어지면 물음을 거두고 구름을 깨운다', () => {
  telling = true
  show('lost')
  press('홈')
  show('awake')
  expect([face(), says()]).toEqual(['awake', '구름이 깼어요!이어서 가요!'])
  show(null)
  show('lost')
  expect(says()).toBe('구름이 쉬고 있어요잠깐만 기다려 줄래요?')
})

/** 손가락이나 펜을 name에 댔다가, 그사이의 일(during)이 지난 뒤 dx만큼 옮겨 뗀다. 브라우저는 펜에만 click을 보낸다 */
const hold = (name: string, kind: 'touch' | 'pen', { dx = 0, during = () => {} } = {}) => {
  const at = container.querySelector(`[aria-label="${name}"]`)!
  const send = (type: string, clientX = 0) => act(() => { at.dispatchEvent(Object.assign(new MouseEvent(type, { bubbles: true, detail: 1, clientX }), { pointerType: kind, pointerId: 1, isPrimary: true })) })
  send('pointerdown')
  during()
  send('pointermove', dx)
  send('pointerup', dx)
  if (kind === 'pen') send('click', dx)
}

test('누르고 있는 사이에 다시 이어져도 누른 대로 홈으로 간다', () => {
  show('lost')
  hold('홈', 'touch', { during: () => show('awake') })
  expect(onHome).toHaveBeenCalledOnce()
  telling = true
  show('lost')
  press('홈')
  hold('그만 볼래!', 'touch', { during: () => show('awake') })
  expect(onHome).toHaveBeenCalledTimes(2)
})

test('같은 자리에서 홈이 뒤로로 바뀌므로, 홈을 연달아 두 번 눌러도 물음이 그대로 있다', () => {
  telling = true
  show('lost')
  hold('홈', 'touch')
  pass(SAME_SPOT_MS - 1)
  hold('뒤로', 'touch')
  expect(says()).toBe('구름이 아직 쉬고 있어요그만 볼까요?')
  pass(1)
  hold('뒤로', 'touch')
  expect(says()).toBe('구름이 쉬고 있어요잠깐만 기다려 줄래요?')
})

test('홈으로 가는 중에는 "뒤로"를 눌러도 되돌아온 척하지 않고, 걷힌 뒤에 뗀 손가락이 다음 구름에서 묻지 않는다', () => {
  telling = true
  show('lost')
  press('홈')
  press('그만 볼래!')
  show('lost', true)
  press('뒤로')
  press('그만 볼래!')
  expect([says(), onHome.mock.calls.length]).toEqual(['구름이 아직 쉬고 있어요그만 볼까요?', 1])
  show(null)
  show('lost')
  hold('홈', 'touch', { during: () => show(null) })
  show('lost')
  expect(says()).toBe('구름이 쉬고 있어요잠깐만 기다려 줄래요?')
})

test('구름을 누르고 있는 사이에 걷히면 뗀 손가락이 뒤의 화면을 누르지 않는다. 새로 누르면 눌린다', () => {
  const behind = document.body.appendChild(document.createElement('button'))
  const pressed = vi.fn()
  behind.addEventListener('click', pressed)
  const send = (at: Element, type: string) => act(() => { at.dispatchEvent(new MouseEvent(type, { bubbles: true, detail: 1 })) })
  show('awake')
  send(container.querySelector('.kid-cloud-body')!, 'pointerdown')
  show(null)
  send(behind, 'click')
  expect(pressed).not.toHaveBeenCalled()
  send(behind, 'pointerdown')
  send(behind, 'click')
  expect(pressed).toHaveBeenCalledOnce()
  behind.remove()
})

test('손가락이나 펜으로 끌었다 놓은 것은 누른 것이 아니다', () => {
  show('lost')
  hold('홈', 'pen', { dx: 60 })
  hold('홈', 'touch', { dx: 60 })
  expect(onHome).not.toHaveBeenCalled()
  hold('홈', 'pen', { dx: 5 })
  expect(onHome).toHaveBeenCalledOnce()
})

test('띄우지 않을 때도 그림을 품고 숨어 있고, 다시 끊기면 처음부터 센다', () => {
  const root = () => container.querySelector<HTMLElement>('.kid-cloud')!
  show(null)
  const pictures = [...container.querySelectorAll('img')]
  expect([root().hidden, pictures.length]).toEqual([true, 10])
  pass(LONG_MS)
  show('lost')
  // 끊긴 뒤에 새로 받는 그림이 없다
  expect([root().hidden, says(), [...container.querySelectorAll('img')].every((img) => pictures.includes(img))]).toEqual([false, '구름이 쉬고 있어요잠깐만 기다려 줄래요?', true])
  pass(LONG_MS)
  expect(adult()).toBeTruthy()
  show(null)
  show('lost')
  expect([says(), adult()]).toEqual(['구름이 쉬고 있어요잠깐만 기다려 줄래요?', undefined])
})
