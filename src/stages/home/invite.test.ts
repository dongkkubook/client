import { expect, test } from 'vitest'
import { INVITE_MS, inviteAt } from './invite'

const REST = { easel: { tilt: 0, lift: 0 }, table: { tilt: 0, lift: 0 }, friend: { x: 1, y: 1, lift: 0 } }

test('이젤과 탁자가 번갈아 두 번씩 흔들리고, 저절로 끝날 때는 모두 제자리다', () => {
  expect(inviteAt(0)).toEqual(REST)
  const seen: string[] = []
  for (let t = 0; t < INVITE_MS; t += 10) {
    const { easel, table } = inviteAt(t)
    for (const [name, look] of [['이젤', easel], ['탁자', table]] as const) if (look.lift > 6 && seen.at(-1) !== name) seen.push(name)
  }
  expect(seen).toEqual(['이젤', '탁자', '이젤', '탁자'])
  expect(inviteAt(INVITE_MS)).toEqual(REST)
})

test('안내 친구는 흔들리는 쪽으로 돌아선다', () => {
  expect([900, 1900, 2800, 3600].map((t) => inviteAt(t).friend.x)).toEqual([-1, 1, -1, 1])
})

test('중간에 끝나면 하던 흔들림만 마저 하고, 이젤을 보던 친구는 돌아온다', () => {
  expect(inviteAt(800, 700).easel.tilt).not.toBe(0)
  expect(inviteAt(1200, 700)).toMatchObject({ friend: { x: 1 } })
  expect(inviteAt(1500, 700)).toEqual(REST)
})
