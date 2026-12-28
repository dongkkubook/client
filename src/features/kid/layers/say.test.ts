import { expect, test, vi } from 'vitest'
import type { Layer } from '../data/types'
import { View } from './view'

const layer = (lines: string[], name = '콩이'): Layer => ({ n: '말풍선', id: 'say', k: 'board', x: 0, y: 0, w: 756, h: 241, say: { name, lines } })
const def = (...layers: Layer[]) => ({ id: 'a', code: '', name: '', layers })

test('판은 그림이고 이름과 말은 텍스트다. 같은 판에서 말이 바뀌면 앞 말이 남지 않는다', async () => {
  Element.prototype.animate = vi.fn(() => ({ finished: Promise.resolve(), cancel() {}, pause() {}, play() {} })) as never
  const pic = vi.fn(() => document.createElement('img'))
  const view = new View(document.createElement('div'), pic)
  view.fill(def(layer(['우리 책을 책장에', '쏙!', '꽂아 봐요'])))
  const words = () => [...view.root.querySelectorAll('b, span, mark')].map((el) => el.textContent)
  expect(words()).toEqual(['콩이', '우리 책을 책장에', '쏙!', '꽂아 봐요'])
  expect(view.root.querySelector('mark')!.textContent).toBe('쏙!')
  view.morph(def(layer(['또', '만나요!'], '초코')), 300)
  await vi.waitFor(() => expect(words()).toEqual(['초코', '또', '만나요!']))
})
