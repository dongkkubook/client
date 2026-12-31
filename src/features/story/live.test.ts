import { existsSync } from 'node:fs'
import { expect, test } from 'vitest'
import type { Scene } from '../../api/storyClient'
import { screenData } from '../../app/screenData'
import { TALE_SCREEN } from '../../figma/ids'
import { DRAW } from '../drawing/screens'
import { cloudOf } from './cloudScreens'
import { TALES, tellOf, withLive } from './live'

/** 답한 질문이 stars개일 때 그 화면의 별. 답하기 전에는 없다 */
const starOf = (id: string, stars: number) => {
  const scene = { scene_no: 1, lines: [], background: {} } as unknown as Scene
  return withLive(screenData.screens[id], { scene, page: 0, again: false, stars, book: [] }).layers.find((L) => L.n === '진행 별')
}

const story = tellOf(TALE_SCREEN.hood.question)

test('별은 답하기 전에는 없고, 답할 때마다 하나씩 늘어나는 그림으로 바뀐다', () => {
  expect(starOf(story, 0)).toBeUndefined()
  const keys = [1, 2, 3, 4, 5].map((stars) => starOf(story, stars)!.k)
  expect(new Set(keys).size).toBe(5)
  for (const key of keys) expect(existsSync(`public/assets/kid/layers/${key}.webp`), key).toBe(true)
})

test.each([DRAW.drawn, DRAW.confirm, DRAW.leave, DRAW.wiped])('그림판(%s)의 별도 이야기 화면과 같은 그림이고, 자리와 크기는 그대로다', (id) => {
  const { x, y, w, h } = screenData.screens[id].layers.find((L) => L.n === '진행 별')!
  expect(starOf(id, 0)).toBeUndefined()
  for (const stars of [1, 2, 3, 4]) expect(starOf(id, stars)).toMatchObject({ k: starOf(story, stars)!.k, x, y, w, h })
})

test('서버 없이 보는 이야기도 답하기 전에는 별이 없고, 답한 뒤에 하나가 보인다', () => {
  const stars = (id: string) => withLive(screenData.screens[id], null).layers.filter((L) => L.n === '진행 별').map((L) => L.k)
  for (const { start, event } of TALES) expect([...stars(start), ...stars(event)]).toEqual([])
  expect(stars(DRAW.drawn)).toEqual([])
  expect(stars(cloudOf(TALE_SCREEN.hood.question, 'play'))).toEqual([starOf(story, 1)!.k])
})
