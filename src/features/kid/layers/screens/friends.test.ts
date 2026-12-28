import { expect, test, vi } from 'vitest'
import type { Item } from '../../../../screen-player/view'
import { DANCE, HOP, isChosenFriend, respond } from './friends'

test('고른 친구는 누를 때마다 폴짝과 춤을 번갈아 하고, 움직이는 동안 누른 것은 세지 않는다', () => {
  const moves: { ms: number; playState: string }[] = []
  const animate = vi.fn((_: Keyframe[], ms: number) => { const move = { ms, playState: 'running' }; moves.push(move); return move })
  const o = { g: { animate } } as unknown as Item
  const order = [HOP, DANCE]
  respond(o, order)
  respond(o, order)
  expect(moves.map((move) => move.ms)).toEqual([640])
  for (const ms of [1000, 640]) {
    moves.at(-1)!.playState = 'finished'
    respond(o, order)
    expect(moves.at(-1)!.ms).toBe(ms)
  }
  moves.at(-1)!.playState = 'finished'
  respond(o, [HOP, DANCE])
  expect(moves.at(-1)!.ms, '순서가 바뀌면 처음부터').toBe(640)
  expect(isChosenFriend('고른 친구 / 콩이')).toBe(true)
  expect(isChosenFriend('친구 / 콩이')).toBe(false)
})
