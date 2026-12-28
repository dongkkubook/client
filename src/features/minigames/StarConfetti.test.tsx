import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { expect, test, vi } from 'vitest'
import { StarConfetti } from './StarConfetti'

const touch = ['touch', false] as const
const primaryTouch = ['touch', true] as const
const pen = ['pen', true] as const

test.each([
  ['빈 곳에 손을 얹고 다른 손가락으로 누르면 새 대상이 터진다', -1, touch, touch, 1],
  ['두 대상을 같이 누르면 마지막 손가락의 대상만 터진다', 0, primaryTouch, touch, 1],
  ['펜을 누르는 동안 손이 닿아도 펜의 대상만 터진다', 0, pen, primaryTouch, 0],
  ['손이 먼저 닿아도 펜의 대상이 우선한다', 0, primaryTouch, pen, 1],
] as const)('%s', (_, first, firstInput, secondInput, popped) => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  const host = document.body.appendChild(document.createElement('div'))
  const root = createRoot(host)
  const props = { music: false, onHome() {}, onToggleMusic() {} }
  try {
    act(() => root.render(<StarConfetti {...props} />))
    const buttons = [...host.querySelectorAll('button[aria-label$="터뜨리기"]')]
    expect(buttons).toHaveLength(8)
    const send = (type: string, index: number, pointerId: number, [pointerType, isPrimary]: typeof touch | typeof primaryTouch | typeof pen) => {
      const event = new MouseEvent(type, { bubbles: true })
      Object.assign(event, { pointerId, pointerType, isPrimary })
      act(() => (buttons[index] ?? host.querySelector('[data-step="W-14"]')!).dispatchEvent(event))
    }
    send('pointerdown', first, 1, firstInput)
    send('pointerdown', 1, 2, secondInput)
    send('pointerup', first, 1, firstInput)
    send('pointerup', 1, 2, secondInput)
    expect(buttons.filter(button => !button.isConnected)).toEqual([buttons[popped]])
  } finally {
    act(() => root.unmount())
    host.remove()
    vi.unstubAllGlobals()
  }
})
