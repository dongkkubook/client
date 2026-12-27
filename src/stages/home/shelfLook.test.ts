import { expect, test } from 'vitest'
import { badgeFont, shelfLook } from './shelfLook'

test('책장 모습은 다섯 가지이고 숫자는 실제 권수에 맞춰 작아진다', () => {
  expect([0, 1, 3, 4, 6, 7, 9, 10, 12, 40].map(shelfLook)).toEqual([0, 3, 3, 6, 6, 9, 9, 12, 12, 12])
  expect([9, 12, 100].map(badgeFont)).toEqual([0.52, 0.45, 0.34])
})
