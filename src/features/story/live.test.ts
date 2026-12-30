import { expect, test } from 'vitest'
import type { Scene } from '../../api/storyClient'
import { screenData } from '../../app/screenData'
import { TALE_SCREEN } from '../../figma/ids'
import { DRAW } from '../drawing/screens'
import { tellOf, withLive } from './live'

/** 답한 질문이 stars개일 때 그 화면의 별 */
const starOf = (id: string, stars: number) => {
  const scene = { scene_no: 1, lines: [], background: {} } as unknown as Scene
  return withLive(screenData.screens[id], { scene, page: 0, again: false, stars, book: [] }).layers.find((L) => L.n === '진행 별')!
}

test.each([DRAW.drawn, DRAW.confirm, DRAW.leave, DRAW.wiped])('그림판(%s)의 별도 이야기 화면처럼 답한 수만큼 차고, 자리와 크기는 그대로다', (id) => {
  const { x, y, w, h } = screenData.screens[id].layers.find((L) => L.n === '진행 별')!
  const counts = [0, 1, 2, 3, 4]
  const story = counts.map((stars) => starOf(tellOf(TALE_SCREEN.hood.question), stars).k)
  expect(new Set(story).size).toBe(5)
  expect(counts.map((stars) => starOf(id, stars))).toMatchObject(story.map((k) => ({ k, x, y, w, h })))
})
