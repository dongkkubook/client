import { expect, test } from 'vitest'
import type { Scene } from '../../api/storyClient'
import { PAGES } from '../../figma/pages'
import { lineSource } from './narration'

const scene = (narration: Partial<NonNullable<Scene['narration']>>, lines = ['가', '나']) =>
  ({ status: 'ready', lines, narration: { status: 'ready', url: null, line_urls: [], voice_id: null, ...narration } }) as unknown as Scene

test('책의 장도 이야기처럼 줄마다 낭독 파일을 쓰고, 없으면 화면의 시간으로 넘어간다', () => {
  const now = { scene: scene({ line_urls: ['a.mp3', null] }), page: 0 }
  expect(lineSource(PAGES[0], now)).toEqual({ url: 'a.mp3' })
  expect(lineSource(PAGES[0], { ...now, page: 1 })).toBeUndefined()
  expect(lineSource(PAGES[1], { scene: scene({ status: 'generating' }), page: 1 })).toEqual({ url: null })
  expect(lineSource(PAGES[1], { scene: scene({ url: 'all.mp3' }, ['가']), page: 0 })).toEqual({ url: 'all.mp3' })
  // 책의 장도 이야기 장면도 아니면 읽지 않는다
  expect(lineSource('다른 화면', now)).toBeUndefined()
})
