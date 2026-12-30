// 고른 도구를 바꾸는 규칙 (순수한 셈)
import type { Pen, Size, Tool, Tools } from './types'

export const DEFAULT_TOOLS: Tools = { tool: 'crayon', pen: 'crayon', size: 'medium', color: '#E85A4F' }

const isPen = (tool: Tool): tool is Pen => tool !== 'eraser'

/** 빈 종이에서 쥘 도구. 붓을 주면 그 붓을 기억하고, 지우개를 주면 지울 것이 없으니 붓을 쥔다 */
export function startTools(base: Tools, given: Partial<Tools> = {}): Tools {
  const pen = given.tool && isPen(given.tool) ? given.tool : (given.pen ?? base.pen)
  return { ...base, ...given, tool: pen, pen }
}

/** 도구를 고른다. 붓을 고르면 그 붓을 기억해 둔다 */
export const pickTool = (tools: Tools, tool: Tool): Tools => (isPen(tool) ? { ...tools, tool, pen: tool } : { ...tools, tool })

export const pickSize = (tools: Tools, size: Size): Tools => ({ ...tools, size })

/** 색을 고른다. 지우개를 쥐고 있었으면 직전에 쓰던 붓으로 돌아간다 (색을 골랐다는 것은 다시 그리겠다는 뜻이다) */
export const pickColor = (tools: Tools, color: string): Tools => ({ ...tools, color, tool: tools.pen })

/** 지울 것이 없어졌을 때: 지우개를 내려놓고 쓰던 붓을 다시 쥔다 */
export const dropEraser = (tools: Tools): Tools => (tools.tool === 'eraser' ? { ...tools, tool: tools.pen } : tools)
