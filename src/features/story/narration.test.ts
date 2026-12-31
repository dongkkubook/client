import { afterEach, expect, test, vi } from 'vitest'
import type { Scene } from '../../api/storyClient'
import { PAGES } from '../../figma/pages'
import { TALES, tellOf } from './live'
import { createNarration, lineSource } from './narration'

const scene = (narration: Partial<NonNullable<Scene['narration']>>, lines = ['가', '나']) =>
  ({ status: 'ready', lines, narration: { status: 'ready', url: null, line_urls: [], voice_id: null, ...narration } }) as unknown as Scene

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

test('책의 장도 이야기처럼 줄마다 낭독 파일을 쓰고, 없으면 화면의 시간으로 넘어간다', () => {
  const now = { scene: scene({ line_urls: ['a.mp3', null] }), page: 0 }
  expect(lineSource(PAGES[0], now)).toEqual({ url: 'a.mp3' })
  expect(lineSource(PAGES[0], { ...now, page: 1 })).toBeUndefined()
  expect(lineSource(PAGES[1], { scene: scene({ status: 'generating' }), page: 1 })).toEqual({ url: null })
  expect(lineSource(PAGES[1], { scene: scene({ url: 'all.mp3' }, ['가']), page: 0 })).toEqual({ url: 'all.mp3' })
  // 책의 장도 이야기 장면도 아니면 읽지 않는다
  expect(lineSource('다른 화면', now)).toBeUndefined()
})

test('책의 소리를 내지 못하면 7초 뒤에 다음 줄로 가고, 보고 있지 않은 동안에는 기다린다. 이야기는 말풍선을 기다린다', () => {
  vi.useFakeTimers()
  const made: { currentTime: number; onerror?: (() => void) | null }[] = []
  vi.stubGlobal('Audio', class {
    currentTime = 0
    onerror?: () => void
    constructor() { made.push(this) }
    play = async () => {}
    pause() {}
    load() {}
    removeAttribute() {}
  })
  const next = vi.fn()
  const narration = createNarration(next)
  const now = { scene: scene({ line_urls: ['a.mp3', 'b.mp3'] }), page: 0 }
  const lose = (id: string) => { narration.read(id, now); made.at(-1)!.onerror!() }
  lose(PAGES[0])
  vi.advanceTimersByTime(6000)
  narration.hold(true)
  vi.advanceTimersByTime(30000)
  expect(next).not.toHaveBeenCalled()
  narration.hold(false)
  vi.advanceTimersByTime(1000)
  expect(next).toHaveBeenCalledTimes(1)
  // 말풍선이나 귀퉁이를 눌러 그 줄을 떠나면 뒤늦게 넘기지 않는다
  lose(PAGES[0])
  narration.stop()
  vi.advanceTimersByTime(8000)
  lose(tellOf(TALES[0].question))
  vi.advanceTimersByTime(8000)
  expect(next).toHaveBeenCalledTimes(1)
  // 오류도 없이 멈춰 있어도 넘어간다. 7초보다 긴 소리는 나는 동안 기다린다
  narration.read(PAGES[0], now)
  vi.advanceTimersByTime(6000)
  made.at(-1)!.currentTime = 5
  vi.advanceTimersByTime(7000)
  expect(next).toHaveBeenCalledTimes(1)
  vi.advanceTimersByTime(1000)
  expect(next).toHaveBeenCalledTimes(2)
})
