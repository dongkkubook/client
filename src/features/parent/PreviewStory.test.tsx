import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { expect, test, vi } from 'vitest'
import { PreviewStory } from './PreviewStory'

test('맛보기 안내부터 고래 그림 비교, 나중에 하기와 시작하기까지 서버 요청 없이 진행한다', async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  const send = vi.fn()
  vi.stubGlobal('fetch', send)
  const start = vi.fn()
  const node = document.body.appendChild(document.createElement('div'))
  const root = createRoot(node)
  try {
    act(() => root.render(<PreviewStory onStart={start} onClose={vi.fn()} />))
    const click = (name: string) => act(async () => [...node.querySelectorAll('button')].find(b => b.textContent === name)!.click())
    await click('맛보기 열기')
    for (let n = 0; n < 2; n++) {
      await click('책 펼치기')
      await click('다음 장')
      await click('다음 장')
      expect(node.textContent).toContain('내가 그린 친구')
      await click('다 읽었어요')
      await click(n === 0 ? '다음에 할래요' : '시작하기')
    }
    expect(start).toHaveBeenCalledOnce()
    expect(send).not.toHaveBeenCalled()
  } finally {
    act(() => root.unmount())
    node.remove()
    vi.unstubAllGlobals()
  }
})
