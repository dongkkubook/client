import { expect, test } from 'vitest'
import { createTouch } from './touch'

const feel = { hover: 1.04, press: 0.94 }

test('올리면 0.2초에 들리며 커지고, 누르면 0.09초에 눌리고, 벗어나면 정확히 제자리로 돌아온다', () => {
  const touch = createTouch()
  expect(touch.at(0)).toEqual({ grow: 0, lift: 0 })
  touch.set('hover', feel, 1000)
  expect(touch.at(1000)).toEqual({ grow: 0, lift: 0 })
  expect(touch.at(1200).grow).toBeCloseTo(0.04)
  expect(touch.at(1200).lift).toBe(3)

  touch.set('down', feel, 2000)
  expect(touch.at(2000).lift).toBe(3)
  expect(touch.at(2090).grow).toBeCloseTo(-0.06)
  expect(touch.at(2090).lift).toBe(-3)
  expect(touch.moving(2050)).toBe(true)
  expect(touch.moving(2200)).toBe(false)

  touch.set('rest', feel, 3000)
  expect(touch.at(3420)).toEqual({ grow: 0, lift: 0 })
  expect(touch.at(9000)).toEqual({ grow: 0, lift: 0 })
})

test('움직이던 도중에 바뀌어도 지금 모습에서 이어지고, 같은 말을 거듭해도 처음부터 다시 하지 않는다', () => {
  const touch = createTouch()
  touch.set('hover', feel, 0)
  const half = touch.at(60)
  touch.set('hover', feel, 60)
  expect(touch.at(200).lift).toBe(3)
  const other = createTouch()
  other.set('hover', feel, 0)
  other.set('rest', feel, 60)
  expect(other.at(60)).toEqual(half)
  other.reset()
  expect(other.at(61)).toEqual({ grow: 0, lift: 0 })
})

test('움직임 줄이기에서는 들리지 않고 1%만 커지거나 작아진다', () => {
  const touch = createTouch(true)
  touch.set('hover', feel, 0)
  expect(touch.at(500)).toEqual({ grow: 0.01, lift: 0 })
  touch.set('down', feel, 500)
  expect(touch.at(1000)).toEqual({ grow: -0.01, lift: 0 })
  touch.set('rest', feel, 1000)
  expect(touch.at(1500)).toEqual({ grow: 0, lift: 0 })
})
