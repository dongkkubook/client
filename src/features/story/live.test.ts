import { existsSync } from 'node:fs'
import { expect, test, vi } from 'vitest'
import type { Scene } from '../../api/storyClient'
import { screenData } from '../../app/screenData'
import { TALE_SCREEN } from '../../figma/ids'
import type { Layer, ScreenDef } from '../../screen-player/types'
import { DRAW } from '../drawing/screens'
import { cloudOf } from './cloudScreens'
import { TALES, tellOf, withLive } from './live'

const { screens } = screenData
const story = tellOf(TALE_SCREEN.hood.question)
const starIn = (def: ScreenDef) => def.layers.find((L) => L.n === '진행 별')!
/** 질문이 asks개인 이야기에서 stars번 답했을 때 그 화면의 별 */
const starOf = (id: string, stars: number, asks: number) => {
  const scene = { scene_no: 1, lines: [], background: {} } as unknown as Scene
  return starIn(withLive(screens[id], { scene, page: 0, again: false, stars, asks, book: [] }))
}
/** 별 칸을 왼쪽부터. ★은 찬 칸, ☆은 빈 칸 */
const slotsOf = (L: Layer) => L.parts!.map(({ k }) => (k === 'star-on' ? '★' : k === 'star-off' ? '☆' : '')).join('')

test('별 칸은 이야기의 질문 수만큼 있고, 답한 만큼 왼쪽부터 찬다', () => {
  expect([0, 1, 2, 3].map((stars) => slotsOf(starOf(story, stars, 3)))).toEqual(['☆☆☆', '★☆☆', '★★☆', '★★★'])
  expect(slotsOf(starOf(story, 2, 4))).toBe('★★☆☆')
  expect(slotsOf(starOf(story, 5, 6))).toBe('★★★★★☆')
  for (const { k } of starOf(story, 1, 2).parts!) expect(existsSync(`public/assets/kid/layers/${k}.webp`), k).toBe(true)
})

test.each([story, DRAW.drawn, DRAW.confirm, DRAW.leave, DRAW.wiped])('띠는 질문이 많을수록 길어지고, 정한 자리(%s)를 벗어나지 않는다', (id) => {
  const room = starIn(screens[id])
  const bands = [3, 4, 5, 8].map((asks) => starOf(id, 1, asks))
  expect(bands[1].w).toBeGreaterThan(bands[0].w)
  for (const band of bands) {
    expect(band.w).toBeLessThanOrEqual(room.w + 0.01)
    expect(band.h).toBeLessThanOrEqual(room.h + 0.01)
    expect(band.x + band.w / 2).toBeCloseTo(room.x + room.w / 2)
  }
})

test.each([DRAW.drawn, DRAW.confirm, DRAW.leave, DRAW.wiped])('그림판(%s)의 별도 답한 만큼 찬다', (id) => {
  expect([0, 1, 2, 3].map((stars) => slotsOf(starOf(id, stars, 4)))).toEqual(['☆☆☆☆', '★☆☆☆', '★★☆☆', '★★★☆'])
})

test('묻지 않는 이야기에는 빈 띠가 나오지 않는다', () => {
  expect(starOf(story, 0, 0)).toBeUndefined()
})

test('서버 없이 보는 이야기는 질문이 하나라 칸도 하나이고, 답한 뒤에 찬다', () => {
  const slots = (id: string) => slotsOf(starIn(withLive(screens[id], null)))
  for (const { start, event } of TALES) expect([slots(start), slots(event)]).toEqual(['☆', '☆'])
  expect(slots(cloudOf(TALE_SCREEN.hood.question, 'play'))).toBe('★')
})

test.each(['404', 'pending'])('실제 별과 음악이 %s여도 필수 소품만 기다리고 강 직행은 즉시 그린다', async mode => {
  const { createImageCache } = await import('../../screen-player/images')
  const { createSwitcher } = await import('../../screen-player/switcher')
  const { createStoryPart } = await import('./part')
  const requests: string[] = []
  const images = createImageCache('/', {
    async fetch(url) {
      requests.push(url)
      if (/star-|music-off/.test(url)) {
        if (mode === 'pending') await new Promise(() => {})
        throw Error('404')
      }
      return { url, release() {} }
    },
    spawn: async () => new Image(), now: () => new Image(),
  })
  const scene = { scene_no: 1, lines: [], background: { prefab_key: 'forest', turns: [], cast: ['wolf_tree'] } } as unknown as Scene
  const { desk, start } = createSwitcher(document.createElement('div'), { screens, images, go() {}, resting: () => false, music: () => true })
  const part = createStoryPart(desk, {
    stage: { draws: () => false, settled: () => true, isStaged: () => false, drop() {} },
    mic: { close() {} }, art: { dispose() {} },
  } as unknown as Parameters<typeof createStoryPart>[1])
  const player = start({
    dress: [def => withLive(def, { scene, page: 0, again: false, stars: 1, asks: 2, book: [] })],
    parts: [part],
  })
  try {
    const morph = vi.fn()
    const next = cloudOf(TALE_SCREEN.hood.question, 'play')
    for (const step of ['cloud', 'last', 'open'] as const) {
      part.join!({ morph, named() {} } as unknown as Parameters<NonNullable<typeof part.join>>[0],
        { next, from: cloudOf(TALE_SCREEN.hood.question, step), duration: 300, def: screens[next] })
      expect(morph.mock.calls.at(-1)![1]).toBe(step === 'open' ? 300 : 0)
    }
    const props = part.requiredImages!(desk.def(story).layers)
    expect(props.length).toBeGreaterThan(0)
    await player.prepare(story, true)
    expect(player.ready(story, true)).toBe(true)
    expect(images.ready(props, true)).toBe(true)
    await player.prepare(story, true)
    for (const key of ['star-on', 'star-off', 'star-band', 'music-off']) expect(requests.filter(url => url === '/' + key + '.webp')).toHaveLength(1)
  } finally {
    player.dispose()
  }
})
