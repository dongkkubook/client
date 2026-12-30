import { expect, test, vi } from 'vitest'
import type { Layer } from './types'
import { sizeOf, tagSize } from './say'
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

test('종이와 이름이 같으면 말만 바뀌고, 이름이 바뀌면 종이째 바뀐다', async () => {
  Element.prototype.animate = vi.fn(() => ({ finished: Promise.resolve(), cancel() {}, pause() {}, play() {} })) as never
  const view = new View(document.createElement('div'), () => document.createElement('img'))
  view.fill(def(layer(['어? 다리가', '없어졌어요!'])))
  const [paper, tag] = [view.root.querySelector('img')!, view.root.querySelector('b')!]
  for (const [first, strong] of [['누가 거북이를', '도와줄까요?'], ['누가 도와줄까요?', '말해 봐요!']]) view.morph(def(layer([first, strong])), 300)
  await vi.waitFor(() => expect([...view.root.querySelectorAll('p')].map((el) => el.textContent)).toEqual(['누가 도와줄까요?말해 봐요!']))
  expect([view.root.querySelector('img'), view.root.querySelector('b')]).toEqual([paper, tag])
  view.morph(def(layer(['누가 도와줄까요?', '말해 봐요!'], '토토')), 0)
  expect(view.root.querySelector('img')).not.toBe(paper)
  expect(view.root.querySelector('b')!.textContent).toBe('토토')
})

test('내 친구의 말풍선은 글자가 많을수록 작게 쓴다', () => {
  expect(['나 춤 잘 춰요!', '나 높이 뛰어요!', '나랑 책 만들까요?'].map((txt) => sizeOf('say-friend', txt))).toEqual([32, 29.5, 25.5])
})

test('여덟 글자 이름도 액자의 이름표와 대화창의 빨간 이름표를 넘지 않는다', () => {
  const names = ['초코', '무지개', '반짝이공주', '아이스크림대장님']
  expect(names.map((name) => sizeOf('say-tag', name))).toEqual([24, 24, 18, 10.5])
  expect(names.map(tagSize)).toEqual(['', '', '16px', '10px'])
})
