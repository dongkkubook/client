import { expect, test } from 'vitest'
import { screenData } from '../../app/screenData'
import { DRAW } from '../drawing/screens'
import { talkingOf, turnBefore, turnOf } from './talk'
import type { Action } from '../../screen-player/types'

const { screens, flow } = screenData
const QUESTIONS = { '빨간 모자': '685:20009', '막내 돼지': '1054:17440', '거북이': '1054:18026' }
const heroes = (id: string) => screens[id].layers.filter((L) => L.n.startsWith('주인공 / ')).map((L) => [L.n, L.k])
const goals = (a: Action[]): string[] => a.flatMap((x) => ('go' in x ? [x.go] : 'toggle' in x ? [x.toggle] : 'if' in x ? x.if.flatMap((branch) => goals(branch.a)) : []))
const links = (id: string) => Object.fromEntries(flow.screens[id].hots.map(({ n, on }) => [n, on.flatMap(({ a }) => goals(a))]))
/** 뒤로: 그리다가 왔으면 그리던 화면, 아니면 질문 */
const DRAWS = [DRAW.blank, DRAW.drawn, DRAW.wiped]

test.each(Object.entries(QUESTIONS))('%s의 말하기 두 장에는 그 동화의 주인공이 서 있고, 뒤로는 들어온 질문이나 그리던 화면으로 간다', (hero, question) => {
  const [turn, talking] = [turnOf(question), talkingOf(question)]
  expect([turnBefore(talking), turnBefore(turn), turnBefore(question)]).toEqual([turn, undefined, undefined])
  expect(links(question)['말할래!']).toEqual([turn])
  expect(links(turn)).toEqual({ 뒤로: [...DRAWS, question], '큰 마이크': [talking], 음악: ['music'] })
  expect(links(talking)).toEqual({ 뒤로: [...DRAWS, question], '다 했어요!': [`${question}-cloud`], 음악: ['music'] })
  const files = Object.keys(import.meta.glob('/public/assets/kid/layers/*.webp')).map((path) => path.split('/').at(-1))
  for (const id of [turn, talking]) {
    expect(heroes(id)).toEqual(heroes(question))
    expect(heroes(id)[0][0]).toBe(`주인공 / ${hero}`)
    expect(screens[id].layers.map((L) => L.n)).not.toContain('진행 별')
    for (const { k } of screens[id].layers) if (k) expect(files).toContain(`${k}.webp`)
  }
})

test('공룡이 서 있는 Figma의 두 장은 남지 않는다', () => {
  expect(Object.values(screens).filter((def) => /^SCR-05[AB]/.test(def.code))).toHaveLength(12)
  for (const id of ['685:18232', '685:18257']) expect([screens[id], flow.screens[id]]).toEqual([undefined, undefined])
})
