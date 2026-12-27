import { expect, test } from 'vitest'
import { createPaperMaterial } from './paperMaterial'

test('투명한 곳이 없는 면은 투명 검사를, 그림자를 받지 않는 조각은 그림자 계산을 뺀다', () => {
  expect(createPaperMaterial(null).defines).toEqual({ SOLID: false, NO_SHADOW: false })
  expect(createPaperMaterial(null, { solid: true, sh: 0.3 }).defines).toEqual({ SOLID: true, NO_SHADOW: false })
  expect(createPaperMaterial(null, { sh: 0 }).defines).toEqual({ SOLID: false, NO_SHADOW: true })
})
