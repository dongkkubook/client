import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import type { Cloud } from '../api/offline'
import { LONG_MS, RestingCloud } from './RestingCloud'

let container: HTMLElement
let root: Root
const onHome = vi.fn()
const show = (cloud: Cloud | null) => act(() => root.render(<RestingCloud cloud={cloud} friend={{ id: 'kong', name: '콩이' }} onHome={onHome} />))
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
})

test('홈 버튼은 쉬는 동안에만 있고, 다시 이어지면 구름이 깬다', () => {
  show('lost')
  press('홈')
  expect(onHome).toHaveBeenCalledOnce()
  pass(LONG_MS)
  show('awake')
  expect([face(), says(), adult(), container.querySelector<HTMLElement>('[aria-label="홈"]')!.hidden]).toEqual(['awake', '구름이 깼어요!이어서 가요!', undefined, true])
})

test('띄우지 않을 때도 그림을 품고 숨어 있고, 다시 끊기면 처음부터 센다', () => {
  const root = () => container.querySelector<HTMLElement>('.kid-cloud')!
  show(null)
  const pictures = [...container.querySelectorAll('img')]
  expect([root().hidden, pictures.length]).toEqual([true, 5])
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
