import { expect, test } from 'vitest'
import { DEFAULT_TOOLS, dropEraser, pickColor, pickSize, pickTool } from './tools'

test('붓을 고르면 그 붓을 기억하고, 지우개를 골라도 쓰던 붓은 잊지 않는다', () => {
  const brush = pickTool(DEFAULT_TOOLS, 'brush')
  expect(brush).toMatchObject({ tool: 'brush', pen: 'brush' })
  const eraser = pickTool(brush, 'eraser')
  expect(eraser).toMatchObject({ tool: 'eraser', pen: 'brush' })
  expect(pickTool(eraser, 'marker')).toMatchObject({ tool: 'marker', pen: 'marker' })
})

test('지우개를 쥔 채 색을 누르면 직전에 쓰던 붓으로 돌아간다', () => {
  const eraser = pickTool(pickTool(DEFAULT_TOOLS, 'marker'), 'eraser')
  expect(pickColor(eraser, '#4A9FD8')).toEqual({ tool: 'marker', pen: 'marker', size: 'medium', color: '#4A9FD8' })
  // 붓을 쥐고 있을 때는 색만 바뀐다
  expect(pickColor(DEFAULT_TOOLS, '#4A9FD8')).toEqual({ ...DEFAULT_TOOLS, color: '#4A9FD8' })
})

test('굵기는 도구와 색을 그대로 둔다. 지우개를 쥐고 있어도 바뀐다', () => {
  expect(pickSize(DEFAULT_TOOLS, 'thick')).toEqual({ ...DEFAULT_TOOLS, size: 'thick' })
  expect(pickSize(pickTool(DEFAULT_TOOLS, 'eraser'), 'thin')).toMatchObject({ tool: 'eraser', size: 'thin' })
})

test('지울 것이 없어지면 지우개를 내려놓는다', () => {
  expect(dropEraser(pickTool(pickTool(DEFAULT_TOOLS, 'brush'), 'eraser')).tool).toBe('brush')
  expect(dropEraser(DEFAULT_TOOLS)).toBe(DEFAULT_TOOLS)
})

test('고른 것을 바꿔도 앞의 값은 그대로다 (새 값을 돌려준다)', () => {
  const before = { ...DEFAULT_TOOLS }
  pickTool(DEFAULT_TOOLS, 'eraser')
  pickSize(DEFAULT_TOOLS, 'thin')
  pickColor(DEFAULT_TOOLS, '#000000')
  expect(DEFAULT_TOOLS).toEqual(before)
})
