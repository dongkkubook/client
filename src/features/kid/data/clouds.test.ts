import { expect, test } from 'vitest'
import { kidData } from '.'
import { CLOUD_STEPS, cloudNext, cloudOf, cloudStepOf, linkClouds } from './clouds'
import { leaveAskOf } from './leaveAsk'
import { CURTAIN, restOf } from './rest'
import type { Action, Flow } from './types'

const { screens, flow } = kidData
const STORY = 'VariableID:726:16679'
const STORIES = [['685:20009', 'story-hood', 'ride-hood'], ['1054:17440', 'story-pig', 'ride-pig'], ['1054:18026', 'story-turtle', 'ride-turtle']]
const goes = (id: string, name: string) => flow.screens[id].hots.find((hot) => hot.n === name)?.on[0].a

test.each(STORIES)('%s 이야기는 구름을 걷고 강을 건넌 뒤 바로 완성 책으로 이어진다', (question, hero, talk) => {
  const ids = CLOUD_STEPS.map((step) => cloudOf(question, step))
  // Figma는 같은 이야기를 한 번 더 하고 나서야 책으로 간다. 여기서는 조건 없이 바로 책으로 간다
  expect(ids.map((id) => goes(id, '(화면)'))).toEqual([...ids.slice(1), '685:18700'].map((go) => [expect.objectContaining({ go })]))
  expect(ids.map(cloudNext)).toEqual([...ids.slice(1), '685:18700'])
  for (const id of ids) {
    expect(screens[id].layers.find((L) => L.n.startsWith('주인공 / '))!.k).toBe(hero)
    expect(goes(id, '홈')).toEqual([expect.objectContaining({ go: leaveAskOf(id) })])
    expect(goes(id, '음악')).toEqual([{ toggle: 'music' }])
    expect([cloudStepOf(id), cloudStepOf(leaveAskOf(id))]).toEqual([CLOUD_STEPS[ids.indexOf(id)], undefined])
  }
  expect(screens[ids[3]].layers.find((L) => L.n.endsWith('내레이션'))!.k).toBe(talk)
  // 멈춤 커튼은 종이 틀 바로 뒤에서 닫히며 누르기 안내까지 덮는다
  const names = screens[restOf(ids[3])].layers.map((L) => L.n)
  expect(names.indexOf(CURTAIN)).toBeGreaterThan(names.findIndex((n) => n.startsWith('누르기 안내')))
  expect(goes(ids[3], '멈춤')).toEqual([expect.objectContaining({ go: restOf(ids[3]) })])
})

test('"다 했어요!"는 고른 동화의 구름으로 간다. 말하기는 질문마다 화면이 있고 그리기는 한 화면을 함께 쓴다', () => {
  const done = (go: string): Flow['screens'][string] => ({ hots: [{ id: 'done', n: '다 했어요!', on: [{ t: { type: 'ON_CLICK' }, a: [{ if: [{ c: null, a: [{ go }] }] }] }] }] })
  // 말하기 화면들은 누를 곳 하나를 함께 쓴다
  const said = done('685:18402')
  const made: Flow = { start: '', vars: {}, screens: { '685:20009-talking': { hots: [...said.hots] }, '1054:17440-talking': said, drawing: done('685:18449') } }
  linkClouds(made)
  const inner = (id: string) => (made.screens[id].hots[0].on[0].a[0] as { if: { a: Action[] }[] }).if[0].a
  const to = (question: string) => [expect.objectContaining({ go: cloudOf(question, 'cloud') })]
  for (const question of ['685:20009', '1054:17440']) expect(inner(`${question}-talking`)).toEqual(to(question))
  expect(inner('drawing')).toEqual([{ if: [...STORIES.map(([question], i) => ({ c: ['EQUALS', `$${STORY}`, i + 1], a: to(question) })), { c: null, a: to('685:20009') }] }])
})

test.each(CLOUD_STEPS)('정적 대체 화면 %s에서도 대기 중에만 강과 구름 사이에 바탕을 둔다', (step) => {
  const layers = screens[cloudOf('685:20009', step)].layers
  const cover = layers.findIndex((L) => L.k === 'cloud-cover')
  if (step === 'cloud' || step === 'last') {
    expect(cover).toBeGreaterThan(layers.findIndex((L) => L.n === '앞 물결'))
    expect(cover).toBeLessThan(layers.findIndex((L) => L.n.startsWith('구름 ')))
  } else expect(cover).toBe(-1)
})
