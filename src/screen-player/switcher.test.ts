import { expect, test, vi } from 'vitest'
import { createImageCache } from './images'
import { createSwitcher } from './switcher'

test('음악 끄기 실패는 통과하고 배경과 인물 실패만 재시도한다', async () => {
  vi.useFakeTimers()
  const fetch = vi.fn(async (url: string) => {
    if (url.includes('music-off')) throw Error()
    return { url, release: vi.fn() }
  })
  const images = createImageCache('/', { fetch, spawn: async () => new Image(), now: () => new Image() })
  const layers = ['forest', 'hero', 'p15c236bfc0'].map(k => ({ k, n: k, id: k, x: 0, y: 0, w: 1, h: 1 }))
  const screens = { tell: { id: 'tell', code: '', name: '', layers } }
  const player = createSwitcher(document.createElement('div'), { screens, images, go: vi.fn(), resting: vi.fn(), music: () => true }).start({ dress: [], parts: [] })
  try {
    await images.ensure([...layers.map(l => l.k), 'music-off'])
    expect(player.ready('tell', true)).toBe(true)
    await player.prepare('tell', true)
    expect(fetch).toHaveBeenCalledTimes(4)
    images.clear()
    fetch.mockRejectedValueOnce(Error()).mockRejectedValueOnce(Error())
    const loading = player.prepare('tell', true)
    await vi.advanceTimersByTimeAsync(3000)
    await loading
    expect(player.ready('tell', true)).toBe(false)
    await player.prepare('tell', true)
    expect(player.ready('tell', true)).toBe(true)
    expect(fetch).toHaveBeenCalledTimes(10)
  } finally {
    player.dispose()
    vi.useRealTimers()
  }
})
