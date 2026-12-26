import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { apiRequest } from '../../api/request'
import { BookReader } from './BookReader'

vi.mock('../../api/request', async original => ({ ...await original<typeof import('../../api/request')>(), apiRequest: vi.fn() }))
const request = vi.mocked(apiRequest)
const book = { id: '00000000-0000-4000-8000-000000000001', title: '고래', date: '', cover: null, voiceId: null }
const pages = ['강 앞에 멈췄어요', '강을 건넜어요'].map(text => ({ lines: [text], actors: [], background: { url: 'https://example.com/hidden' } }))
let root: Root
let node: HTMLDivElement
const close = vi.fn()
beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  node = document.body.appendChild(document.createElement('div'))
  root = createRoot(node)
})
afterEach(() => {
  act(() => root.unmount())
  node.remove()
  vi.unstubAllGlobals()
  request.mockReset()
})
const render = () => act(async () => root.render(<BookReader childId="a" book={book} onClose={close} />))
const click = (name: string) => act(async () => [...node.querySelectorAll('button')].find(b => b.textContent === name)!.click())

test('요청한 책과 다른 응답을 보여주지 않고 재시도, 앞뒤 이동과 복귀를 지원한다', async () => {
  request.mockResolvedValueOnce({ id: 'wrong', pages }).mockResolvedValueOnce({ id: book.id, pages })
  await render()
  expect(node.textContent).not.toContain('강 앞')
  await click('다시 시도')
  expect(request.mock.calls[0][0]).toBe('/v1/stories/' + book.id + '/book')
  expect(node.textContent).toContain('강 앞')
  expect(node.querySelector('img[src*="example.com"]')).toBeNull()
  await click('다음 장')
  expect(node.textContent).toContain('강을 건넜어요')
  await click('이전 장')
  expect(node.textContent).toContain('강 앞')
  await click('닫기')
  expect(close).toHaveBeenCalledOnce()
})

test('책을 닫으면 페이지 요청을 중단한다', async () => {
  request.mockImplementationOnce(() => new Promise(() => {}))
  await render()
  const signal = request.mock.calls[0][1]?.signal
  act(() => root.render(null))
  expect(signal?.aborted).toBe(true)
})
