import { expect, test, vi } from 'vitest'
import { kidData } from './data'
import { DRAW } from './data/drawScreens'
import { createKidEngine } from './kidEngine'
import { bindInput } from './layers/input'

vi.mock('./layers/input', async (original) => ({ ...(await original<typeof import('./layers/input')>()), bindInput: vi.fn(() => () => {}) }))

test('그리기의 확인에서 두 버튼을 함께 누르면 그림을 지키는 쪽을 듣는다', () => {
  const stage = document.createElement('div')
  const engine = createKidEngine({ stage, views: stage.appendChild(document.createElement('div')), onOpenParentGate() {} })
  const { wins } = vi.mocked(bindInput).mock.lastCall![2]
  for (const id of [DRAW.confirm, DRAW.leave]) {
    const [stay, lose] = kidData.flow.screens[id].hots.map((hot) => hot.layer)
    expect([wins(stay, lose), wins(lose, stay)]).toEqual([true, false])
  }
  engine.dispose()
})
