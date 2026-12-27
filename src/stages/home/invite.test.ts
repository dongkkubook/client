import { expect, test } from 'vitest'
import { INVITE_MS, inviteAt } from './invite'

const REST = { tilt: 0, lift: 0 }

test('탁자가 두 번 흔들리고, 저절로 끝날 때는 제자리다', () => {
  expect(inviteAt(0)).toEqual(REST)
  let times = 0
  for (let t = 0, up = false; t < INVITE_MS; t += 10) {
    const now = inviteAt(t).lift > 6
    if (now && !up) times++
    up = now
  }
  expect(times).toBe(2)
  expect(inviteAt(INVITE_MS)).toEqual(REST)
})

test('중간에 끝나면 하던 흔들림만 마저 한다', () => {
  expect(inviteAt(1000, 900).tilt).not.toBe(0)
  expect(inviteAt(2800, 900)).toEqual(REST)
})
