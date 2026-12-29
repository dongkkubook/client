import { expect, test } from 'vitest'
import { screenData } from '../../app/screenData'
import { friendScreen } from './picks'
import type { ScreenDef } from '../../screen-player/types'
import { ASKS, createFriendTalk, HELLOS, WELCOME } from './talk'
import { DANCE, HOP } from './gestures'
import { swapWith } from './swap'
import { HOME } from '../home/home'

const { screens } = screenData
const home = screens[HOME]
const mine = (now = 0) => screens[friendScreen(3, 0, now)]
const said = (def: ScreenDef) => def.layers.find((L) => L.n.startsWith('친구의 말풍선'))!.txt!
const hellos = HELLOS.map(({ txt }) => txt).sort()
const asks = [...ASKS].sort()

test('들어올 때마다 인사가 바뀌고 네 가지가 모두 나온다. 처음 누르면 말한 움직임을 먼저 한다', () => {
  const talk = createFriendTalk()
  const heard = Array.from({ length: 60 }, () => {
    const txt = said(talk.say(mine(), home))
    if (txt.includes('춤')) expect(talk.order()[0]).toBe(DANCE)
    if (txt.includes('뛰어요')) expect(talk.order()[0]).toBe(HOP)
    return txt
  })
  expect([...new Set(heard)].sort()).toEqual(hellos)
  heard.slice(1).forEach((txt, i) => expect(txt).not.toBe(heard[i]))
})

test('다른 친구를 고를 때마다 묻는 말이 바뀌고, 들어올 때의 친구로 되돌리면 처음 인사를 한다', () => {
  const talk = createFriendTalk()
  const hello = said(talk.say(mine(), home))
  const heard = Array.from({ length: 60 }, (_, i) => said(talk.say(mine(1 + (i % 2)), mine(i ? 2 - (i % 2) : 0))))
  expect([...new Set(heard)].sort()).toEqual(asks)
  heard.slice(1).forEach((txt, i) => expect(txt).not.toBe(heard[i]))
  expect(said(talk.say(mine(), mine(2)))).toBe(hello)
})

test('고른 친구를 다시 누를 때마다 인사나 묻는 말이 바뀌고, 인사는 말한 움직임을 먼저 한다', () => {
  for (const [def, list] of [[mine(), hellos], [mine(1), asks]] as const) {
    const talk = createFriendTalk()
    let bubble = talk.say(def, home).layers.find((L) => L.n.startsWith('친구의 말풍선'))!
    const heard = Array.from({ length: 60 }, () => {
      const before = bubble.txt
      bubble = talk.again(bubble)
      expect(bubble.txt).not.toBe(before)
      if (bubble.txt!.includes('춤')) expect(talk.order()[0]).toBe(DANCE)
      if (bubble.txt!.includes('뛰어요')) expect(talk.order()[0]).toBe(HOP)
      return bubble.txt!
    })
    expect([...new Set(heard)].sort()).toEqual(list)
  }
})

test('말풍선은 종이 한 장에 말을 텍스트로 쓰고, 다른 화면은 그대로 둔다', () => {
  const files = Object.keys(import.meta.glob('/public/assets/kid/layers/*.webp'))
  const bubble = createFriendTalk().say(mine(), home).layers.find((L) => L.n.startsWith('친구의 말풍선'))!
  expect(bubble.say).toBe(bubble.txt)
  expect(files).toContain(`/public/assets/kid/layers/${bubble.k}.webp`)
  expect(createFriendTalk().say(home)).toBe(home)
})

test('친구를 바꾸고 오면 새 친구는 늘 반갑다고 하며 뛴다', () => {
  for (let i = 0; i < 20; i++) expect(said(createFriendTalk().say(mine(), screens[swapWith(0)]))).toBe('와, 반가워요!')
  expect(WELCOME.order[0]).toBe(HOP)
})
