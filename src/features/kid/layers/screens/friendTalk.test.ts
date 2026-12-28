import { expect, test } from 'vitest'
import { kidData } from '../../data'
import { friendScreen } from '../../data/friendPicks'
import type { ScreenDef } from '../../../../screen-player/types'
import { ASKS, createFriendTalk, HELLOS, talkImages } from './friendTalk'
import { DANCE, HOP } from './friends'
import { HOME } from './home'

const { screens } = kidData
const home = screens[HOME]
const mine = (now = 0) => screens[friendScreen(3, 0, now)]
const said = (def: ScreenDef) => def.layers.find((L) => L.n.startsWith('친구의 말풍선'))!.txt!
const texts = (list: { txt: string }[]) => list.map(({ txt }) => txt).sort()

test('들어올 때마다 인사가 바뀌고 네 가지가 모두 나온다. 처음 누르면 말한 움직임을 먼저 한다', () => {
  const talk = createFriendTalk()
  const heard = Array.from({ length: 60 }, () => {
    const txt = said(talk.say(mine(), home))
    if (txt.includes('춤')) expect(talk.order()[0]).toBe(DANCE)
    if (txt.includes('뛰어요')) expect(talk.order()[0]).toBe(HOP)
    return txt
  })
  expect([...new Set(heard)].sort()).toEqual(texts(HELLOS))
  heard.slice(1).forEach((txt, i) => expect(txt).not.toBe(heard[i]))
})

test('다른 친구를 고를 때마다 묻는 말이 바뀌고, 들어올 때의 친구로 되돌리면 처음 인사를 한다', () => {
  const talk = createFriendTalk()
  const hello = said(talk.say(mine(), home))
  const heard = Array.from({ length: 60 }, (_, i) => said(talk.say(mine(1 + (i % 2)), mine(i ? 2 - (i % 2) : 0))))
  expect([...new Set(heard)].sort()).toEqual(texts(ASKS))
  heard.slice(1).forEach((txt, i) => expect(txt).not.toBe(heard[i]))
  expect(said(talk.say(mine(), mine(2)))).toBe(hello)
})

test('고른 친구를 다시 누를 때마다 인사나 묻는 말이 바뀌고, 인사는 말한 움직임을 먼저 한다', () => {
  for (const [def, list] of [[mine(), HELLOS], [mine(1), ASKS]] as const) {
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
    expect([...new Set(heard)].sort()).toEqual(texts([...list]))
  }
})

test('내 친구 화면에서만 말풍선 그림을 모두 받아 두고, 다른 화면은 그대로 둔다', () => {
  const files = Object.keys(import.meta.glob('/public/assets/kid/layers/*.webp'))
  expect(talkImages(mine().layers)).toHaveLength(8)
  for (const k of talkImages(mine().layers)) expect(files).toContain(`/public/assets/kid/layers/${k}.webp`)
  expect(talkImages(home.layers)).toEqual([])
  expect(createFriendTalk().say(home)).toBe(home)
})
