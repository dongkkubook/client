import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { expect, test, vi } from 'vitest'
import { StarConfetti, type StarConfettiProps } from './StarConfetti'

const touch = ['touch', false] as const
const primaryTouch = ['touch', true] as const
const pen = ['pen', true] as const

test.each([
  ['빈 곳에 손을 얹고 다른 손가락으로 누르면 새 대상이 터진다', -1, touch, touch, 1],
  ['두 대상을 같이 누르면 마지막 손가락의 대상만 터진다', 0, primaryTouch, touch, 1],
  ['펜을 누르는 동안 손이 닿아도 펜의 대상만 터진다', 0, pen, primaryTouch, 0],
  ['손이 먼저 닿아도 펜의 대상이 우선한다', 0, primaryTouch, pen, 1],
] as const)('%s', (_, first, firstInput, secondInput, popped) => {
  withBoard((host, render) => {
    render({})
    const buttons = [...host.querySelectorAll('button[aria-label$="터뜨리기"]')]
    expect(buttons).toHaveLength(12)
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
  })
})

test.each([[0, '0', '100'], [0.5, '50', '50'], [1, '100', '10'], [-1, '0', '100'], [2, '100', '10']])(
  '진행 비율 %s를 실제 진행과 공개 대기 채움으로 표시한다', (progress, value, empty) => {
    withBoard((host, render) => {
      render({ progress })
      const gauge = host.querySelector('[role="progressbar"]')!
      expect(gauge.getAttribute('aria-valuenow')).toBe(value)
      expect(gauge.querySelector<HTMLElement>('img[style*="clip-path"]')?.style.clipPath).toContain(`${empty}%`)
    })
  },
)

test('12개 중 하나를 터뜨린 뒤 음원 URL이 도착해도 같은 작업을 유지한다', () => {
  withBoard((host, render) => {
    const count = () => host.querySelectorAll('[aria-label$="터뜨리기"]').length
    render({ runId: 'one' })
    const initial = count()
    act(() => host.querySelector<HTMLButtonElement>('[aria-label="종이별 터뜨리기"]')!.click())
    render({ runId: 'one', guideAudioUrl: '/test.ogg' })
    expect(count()).toBe(initial - 1)
    render({ runId: 'one', guideAudioUrl: '/updated.ogg' })
    expect(count()).toBe(initial - 1)
    render({ runId: 'two', guideAudioUrl: '/updated.ogg' })
    expect(count()).toBe(initial)
  })
})

function withBoard(check: (host: HTMLElement, render: (props: Partial<StarConfettiProps>) => void) => void) {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  const host = document.body.appendChild(document.createElement('div'))
  const root = createRoot(host)
  try {
    check(host, props => act(() => root.render(<StarConfetti music={false} onHome={() => {}} onToggleMusic={() => {}} {...props} />)))
  } finally {
    act(() => root.unmount())
    host.remove()
    vi.unstubAllGlobals()
  }
}

test('초기 놀이판에는 별과 색종이가 여섯 개씩 있다', () => {
  withBoard((host, render) => {
    render({})
    expect(host.querySelectorAll('[aria-label="종이별 터뜨리기"]')).toHaveLength(6)
    expect(host.querySelectorAll('[aria-label="색종이 터뜨리기"]')).toHaveLength(6)
  })
})
