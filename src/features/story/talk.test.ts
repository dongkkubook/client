import { expect, test } from 'vitest'
import { screenData } from '../../app/screenData'
import { DRAW } from '../drawing/screens'
import { friendOf, withFriend } from '../friends/picks'
import { ASKS } from './drawTalk'
import { heardOf, withHeard } from './heardSign'
import { askOf } from './live'
import { talkingOf, turnBefore, turnOf } from './talk'
import { wordSize } from '../../screen-player/say'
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

test.each(Object.values(QUESTIONS).flatMap((id) => [id, askOf(id)]))('%s의 팻말: "맞아!"는 "다 했어요!"가 가던 곳으로, "아니야!"와 뒤로는 다시 말하기로 간다', (question) => {
  const id = heardOf(question)
  expect(links(id)).toEqual({ 뒤로: [turnOf(question)], 음악: ['music'], '아니야!': [turnOf(question)], '맞아!': links(talkingOf(question))['다 했어요!'] })
  // 친구와 겹치지 않게 주인공을 뺀다. 무대가 그리는 질문에는 그대로 있다
  expect(heroes(id)).toEqual(question.endsWith('-ask') ? [] : heroes(question))
  const files = Object.keys(import.meta.glob('/public/assets/kid/layers/*.webp')).map((path) => path.split('/').at(-1))
  for (const { k } of screens[id].layers) if (k) expect(files).toContain(`${k}.webp`)
})

test('팻말 옆에는 정한 친구가 서고, 들은 말이 길어도 글과 밑줄이 팻말 안에 있다', () => {
  const def = screens[heardOf(QUESTIONS['빨간 모자'])]
  const friend = (id: string) => withFriend(def, friendOf(id)).layers.find((L) => L.n === '안내 친구')!.k
  expect(['kong', 'pung', 'toto', 'mine~3'].map(friend)).toEqual(['pebdf4a0a86', 'pebdf4a0a86-whale', 'pebdf4a0a86-turtle', 'pebdf4a0a86-mine~3'])
  const lines = ['배', '우산', '마법 지팡이', '아주아주 커다란 초콜릿 케이크'].map((word) => {
    const { layers } = withHeard(def, word)
    expect(layers.find((L) => L.k === 'heard-sign')!.say).toEqual({ lines: [word, '맞아요?'] })
    return layers.find((L) => L.k === 'heard-line')!
  })
  expect(['배', '우산', '사탕 나무', '아이스크림 자동차', '아주아주 커다란 초콜릿 케이크', '크리스마스트리장식'].map(wordSize)).toEqual([126, 126, 92, 60, 57, 51])
  // 팻말의 종이는 x 520~1020이다
  for (const { x, w } of lines) expect([x >= 520, x + w <= 1020]).toEqual([true, true])
  expect(lines[0].w).toBeLessThan(lines[1].w)
  // 이야기 밖이거나 들은 말이 없으면 그대로다
  expect(withHeard(def, undefined)).toBe(def)
})

test('공룡이 서 있는 Figma의 두 장은 남지 않는다', () => {
  expect(Object.values(screens).filter((def) => /^SCR-05[AB]/.test(def.code))).toHaveLength(ASKS.length * 2)
  for (const id of ['685:18232', '685:18257']) expect([screens[id], flow.screens[id]]).toEqual([undefined, undefined])
})
