// 그림 한 장의 규칙: 명령 목록, 되돌리기, 지우개, 새 종이, 깔아 둔 그림, 좌표 비율. 캔버스 없이 돈다.
import { expect, test, vi } from 'vitest'
import { PAPER, widthOf, WIDTHS } from './brushes'
import { Drawing, type Change } from './drawing'
import type { Line, Pen, Point, Tools } from './types'

const line = (doc: Drawing, ...points: Point[]) => {
  doc.begin(points[0])
  for (const p of points.slice(1)) doc.extend(p)
  return doc.commit()
}
const types = (doc: Drawing) => doc.commands.map((c) => c.type)

test('처음에는 아무것도 없고 크레파스·보통 선·빨강이 골라져 있다', () => {
  const doc = new Drawing()
  expect(doc.commands).toEqual([])
  expect(doc.tools).toEqual({ tool: 'crayon', pen: 'crayon', size: 'medium', color: '#E85A4F' })
  expect([doc.inked, doc.wiped, doc.touched, doc.canUndo]).toEqual([false, false, false, false])
  expect(new Drawing({ tools: { color: '#4A9FD8' } }).tools.color).toBe('#4A9FD8')
})

test('선을 그으면 긋는 동안은 live 에 있고, 손을 떼면 명령이 된다', () => {
  const doc = new Drawing()
  expect(doc.begin({ x: 0.1, y: 0.2 })).toBe(true)
  expect(doc.live).toMatchObject({ type: 'stroke', pen: 'crayon', color: '#E85A4F', points: [0.1, 0.2] })
  expect(doc.commands).toEqual([])
  // 긋기 시작한 순간부터 그린 것이 있다 (첫 획에 화면이 바뀐다)
  expect([doc.inked, doc.touched, doc.canUndo]).toEqual([true, true, false])
  // 긋는 중에 또 시작할 수 없다 (손가락 하나만 받는다)
  expect(doc.begin({ x: 0.5, y: 0.5 })).toBe(false)
  expect(doc.extend({ x: 0.3, y: 0.4 })).toBe(true)
  const done = doc.commit() as Line
  expect(done.points).toEqual([0.1, 0.2, 0.3, 0.4])
  expect(doc.live).toBeNull()
  expect(doc.commands).toEqual([done])
  expect(doc.commit()).toBeNull()
  expect(doc.extend({ x: 0.9, y: 0.9 })).toBe(false)
})

test('콕 찍기만 해도 점 하나짜리 선이 남는다', () => {
  const doc = new Drawing()
  expect(line(doc, { x: 0.5, y: 0.5 })!.points).toEqual([0.5, 0.5])
  expect(doc.inked).toBe(true)
})

test('좌표와 굵기는 도화지에 대한 비율이라 화면 크기와 상관없다', () => {
  const doc = new Drawing()
  doc.pickSize('thick')
  const done = line(doc, { x: 0, y: 0 }, { x: 1, y: 1 }, { x: 1.2, y: -0.1 })!
  // 도화지 밖으로 나간 점도 그대로 둔다 (캔버스가 잘라 준다). 굵기는 폭에 대한 비율
  expect(done.points).toEqual([0, 0, 1, 1, 1.2, -0.1])
  expect(done.width).toBeCloseTo(30 / 932)
  expect(widthOf('crayon', 'thick') * PAPER.w).toBeCloseTo(WIDTHS.crayon.thick)
})

test('1px 도 안 움직인 점은 버린다', () => {
  const doc = new Drawing()
  doc.begin({ x: 0.5, y: 0.5 })
  expect(doc.extend({ x: 0.5 + 0.4 / 932, y: 0.5 })).toBe(false)
  expect(doc.extend({ x: 0.5, y: 0.5 + 0.4 / 684 })).toBe(false)
  expect(doc.extend({ x: 0.5 + 1.5 / 932, y: 0.5 })).toBe(true)
  expect(doc.extend({ x: 0.5 + 1.5 / 932, y: 0.5 + 1.5 / 684 })).toBe(true)
  expect(doc.live!.points).toHaveLength(6)
})

test('세로로 움직인 거리도 도화지 비율대로 재서, 가로와 같은 길이에서 점을 받는다', () => {
  // 가로로 긴 도화지: 세로 0.8px 은 버리고 1.2px 은 받는다
  const wide = new Drawing()
  wide.begin({ x: 0.5, y: 0.5 })
  expect(wide.extend({ x: 0.5, y: 0.5 + 0.8 / 684 })).toBe(false)
  expect(wide.extend({ x: 0.5, y: 0.5 + 1.2 / 684 })).toBe(true)
  // 세로로 두 배 긴 도화지(932x1864)
  const tall = new Drawing({ aspect: 0.5 })
  tall.begin({ x: 0.5, y: 0.5 })
  expect(tall.extend({ x: 0.5, y: 0.5 + 0.8 / 1864 })).toBe(false)
  expect(tall.extend({ x: 0.5, y: 0.5 + 1.2 / 1864 })).toBe(true)
})

test('굵기 세 가지와 붓 종류와 색이 선에 적힌다', () => {
  const doc = new Drawing()
  const drawn = (['crayon', 'brush', 'marker'] as const).flatMap((pen) =>
    (['thin', 'medium', 'thick'] as const).map((size) => {
      doc.pickTool(pen)
      doc.pickSize(size)
      doc.pickColor('#4DA151')
      return line(doc, { x: 0.1, y: 0.1 }, { x: 0.2, y: 0.2 })
    }),
  )
  expect(drawn.map((c) => (c?.type === 'stroke' ? [c.pen, Math.round(c.width * PAPER.w), c.color] : null))).toEqual([
    ['crayon', 8, '#4DA151'], ['crayon', 16, '#4DA151'], ['crayon', 30, '#4DA151'],
    ['brush', 7, '#4DA151'], ['brush', 14, '#4DA151'], ['brush', 26, '#4DA151'],
    ['marker', 18, '#4DA151'], ['marker', 30, '#4DA151'], ['marker', 48, '#4DA151'],
  ])
  // 가는 선도 손가락 그림에 맞게 넉넉히 굵다
  for (const tool of ['crayon', 'brush', 'marker', 'eraser'] as const) {
    expect(WIDTHS[tool].thin).toBeGreaterThanOrEqual(7)
    expect(WIDTHS[tool].thin).toBeLessThan(WIDTHS[tool].medium)
    expect(WIDTHS[tool].medium).toBeLessThan(WIDTHS[tool].thick)
  }
})

test('되돌리기는 마지막 명령 하나를 뺀다', () => {
  const doc = new Drawing()
  const a = line(doc, { x: 0.1, y: 0.1 })
  const b = line(doc, { x: 0.2, y: 0.2 })
  line(doc, { x: 0.3, y: 0.3 })
  expect(doc.undo()).toBe(true)
  expect(doc.commands).toEqual([a, b])
  expect(doc.undo()).toBe(true)
  expect(doc.undo()).toBe(true)
  expect(doc.commands).toEqual([])
  expect([doc.inked, doc.touched]).toEqual([false, false])
  expect(doc.undo()).toBe(false)
})

test.each(['crayon', 'eraser'] as const)('긋는 중에 되돌리면 긋던 선만 없어지고, 앞에 그린 것은 한 번 더 눌러야 되돌린다: %s', (tool) => {
  const doc = new Drawing()
  const a = line(doc, { x: 0.1, y: 0.1 })
  doc.pickTool(tool)
  doc.begin({ x: 0.3, y: 0.3 })
  const heard: Change[] = []
  doc.subscribe((change) => heard.push(change))
  expect(doc.undo()).toBe(true)
  expect([doc.live, doc.commands, doc.tools.tool]).toEqual([null, [a], tool])
  // 손가락이 아직 닿아 있어도 그 선은 다시 살아나지 않는다
  expect([doc.extend({ x: 0.4, y: 0.4 }), doc.commit()]).toEqual([false, null])
  expect(doc.undo()).toBe(true)
  expect(doc.commands).toEqual([])
  expect(heard).toEqual(['cancel', 'undo'])
})

test('지우개는 지울 것이 있을 때만 쥘 수 있고, 지운 자국도 명령이라 되돌릴 수 있다', () => {
  const doc = new Drawing()
  doc.pickTool('eraser')
  expect(doc.tools.tool).toBe('crayon')
  line(doc, { x: 0.1, y: 0.1 }, { x: 0.9, y: 0.9 })
  doc.pickSize('thick')
  doc.pickTool('eraser')
  expect(doc.tools).toMatchObject({ tool: 'eraser', pen: 'crayon' })
  const rubbed = line(doc, { x: 0.5, y: 0.4 }, { x: 0.5, y: 0.6 })
  // 지우개는 굵기를 따른다
  expect(rubbed).toMatchObject({ type: 'erase', points: [0.5, 0.4, 0.5, 0.6] })
  expect(rubbed!.width).toBeCloseTo(52 / 932)
  expect(types(doc)).toEqual(['stroke', 'erase'])
  expect(doc.undo()).toBe(true)
  expect(types(doc)).toEqual(['stroke'])
  // 선을 마저 되돌려 지울 것이 없어지면 지우개를 내려놓고 쓰던 붓을 쥔다
  doc.undo()
  expect(doc.tools.tool).toBe('crayon')
  expect(doc.begin({ x: 0.5, y: 0.5 })).toBe(true)
  expect(doc.live!.type).toBe('stroke')
})

test('지우개 자국만 남은 그림은 그린 것으로 치지 않는다', () => {
  const doc = new Drawing()
  line(doc, { x: 0.1, y: 0.1 })
  doc.pickTool('eraser')
  doc.begin({ x: 0.1, y: 0.1 })
  expect(doc.inked).toBe(true)
  doc.commit()
  doc.commands.shift()
  expect(doc.inked).toBe(false)
})

test('새 종이는 모두 지우는 명령이고, 되돌리면 지운 그림이 통째로 돌아온다', () => {
  const doc = new Drawing()
  expect(doc.clear()).toBe(false)
  const a = line(doc, { x: 0.1, y: 0.1 })
  const b = line(doc, { x: 0.2, y: 0.2 })
  expect(doc.clear()).toBe(true)
  expect(types(doc)).toEqual(['stroke', 'stroke', 'clear'])
  expect(doc.visible()).toEqual([])
  expect([doc.inked, doc.wiped, doc.touched, doc.canUndo]).toEqual([false, true, true, true])
  // 빈 종이를 또 지우지는 않는다
  expect(doc.clear()).toBe(false)

  // 지운 뒤에 그은 선은 그 선만 보인다
  const c = line(doc, { x: 0.3, y: 0.3 })
  expect(doc.visible()).toEqual([c])
  expect([doc.inked, doc.wiped]).toEqual([true, false])
  doc.undo()
  expect([doc.inked, doc.wiped]).toEqual([false, true])
  doc.undo()
  expect(doc.visible()).toEqual([a, b])
  expect([doc.inked, doc.wiped]).toEqual([true, false])
})

test('다 지운 뒤 새 선을 긋기 시작하면, 손을 떼기 전에도 막 지운 종이가 아니다', () => {
  const doc = new Drawing()
  line(doc, { x: 0.1, y: 0.1 })
  doc.clear()
  doc.begin({ x: 0.2, y: 0.2 })
  expect(doc.wiped).toBe(false)
  // 그 선이 취소되면 다시 막 지운 종이다
  doc.cancel()
  expect(doc.wiped).toBe(true)
})

test('긋는 중에는 새 종이로 지우지 않는다. 그린 것도, 긋던 선도, 고른 도구도 그대로다', () => {
  const doc = new Drawing()
  line(doc, { x: 0.1, y: 0.1 })
  doc.pickTool('eraser')
  doc.begin({ x: 0.2, y: 0.2 })
  expect(doc.clear()).toBe(false)
  expect(types(doc)).toEqual(['stroke'])
  expect([doc.live?.type, doc.tools.tool]).toEqual(['erase', 'eraser'])
  doc.commit()
  expect(doc.clear()).toBe(true)
})

test('새 종이로 지우면 지우개를 내려놓는다', () => {
  const doc = new Drawing()
  line(doc, { x: 0.1, y: 0.1 })
  doc.pickTool('brush')
  doc.pickTool('eraser')
  doc.clear()
  expect(doc.tools).toMatchObject({ tool: 'brush', pen: 'brush' })
})

test('지우개로 다 지운 뒤 새 종이를 눌러도 지우개를 내려놓아 바로 그릴 수 있다', () => {
  const doc = new Drawing()
  line(doc, { x: 0.1, y: 0.1 })
  doc.pickTool('eraser')
  doc.begin({ x: 0.1, y: 0.1 })
  doc.commit(true)
  const heard: Change[] = []
  doc.subscribe((change) => heard.push(change))
  expect(doc.clear()).toBe(false)
  expect(doc.tools.tool).toBe('crayon')
  expect(heard).toEqual(['tools'])
  expect(types(doc)).toEqual(['stroke', 'erase'])
  expect(line(doc, { x: 0.2, y: 0.2 })?.type).toBe('stroke')
})

test('첫 선을 긋다가 지우개를 골랐는데 그 선이 취소되면 지우개를 내려놓는다', () => {
  const doc = new Drawing()
  doc.begin({ x: 0.1, y: 0.1 })
  doc.pickTool('eraser')
  expect(doc.tools.tool).toBe('eraser')
  doc.cancel()
  expect(doc.tools.tool).toBe('crayon')
  expect(line(doc, { x: 0.2, y: 0.2 })?.type).toBe('stroke')
})

test('깔아 둔 그림은 되돌리기로 없어지지 않고, 새 종이로는 지워진다', () => {
  const doc = new Drawing()
  doc.lay({ key: '용', x: 0.01, y: 0.01, w: 0.98, h: 0.98 })
  expect(doc.commands).toEqual([{ type: 'image', key: '용', x: 0.01, y: 0.01, w: 0.98, h: 0.98 }])
  expect([doc.inked, doc.touched, doc.canUndo]).toEqual([true, true, false])
  // 깔린 그림이 있으면 처음부터 지우개를 쥘 수 있다
  doc.pickTool('eraser')
  expect(doc.tools.tool).toBe('eraser')
  line(doc, { x: 0.5, y: 0.5 })
  doc.undo()
  expect(doc.undo()).toBe(false)
  expect(types(doc)).toEqual(['image'])

  expect(doc.clear()).toBe(true)
  expect([doc.inked, doc.wiped]).toEqual([false, true])
  doc.undo()
  expect(doc.inked).toBe(true)
})

test('새 종이나 지우개로 다 지운 뒤에 깐 그림은 보이고, 되돌려도 지웠던 것이 함께 살아나지 않는다', () => {
  const dragon = { key: '용', x: 0, y: 0, w: 1, h: 1 }
  const wipes: ((doc: Drawing) => void)[] = [
    (doc) => { doc.clear() },
    (doc) => {
      doc.pickTool('eraser')
      doc.begin({ x: 0.1, y: 0.1 })
      doc.commit(true)
    },
  ]
  for (const wipe of wipes) {
    const doc = new Drawing()
    line(doc, { x: 0.1, y: 0.1 })
    wipe(doc)
    doc.lay(dragon)
    expect(doc.visible()).toEqual([{ type: 'image', ...dragon }])
    expect([doc.inked, doc.wiped, doc.canUndo]).toEqual([true, false, false])
    // 하나 더 깔면 먼저 깐 것 위에 놓인다. 그 뒤에 그은 선만 되돌린다
    doc.lay({ ...dragon, key: '토끼' })
    expect(line(doc, { x: 0.2, y: 0.2 })).not.toBeNull()
    expect(doc.undo()).toBe(true)
    expect(doc.undo()).toBe(false)
    expect(doc.visible().map((c) => c.type === 'image' && c.key)).toEqual(['용', '토끼'])
    // 깐 그림도 새 종이로는 지워지고, 되돌리면 돌아온다
    expect(doc.clear()).toBe(true)
    expect(doc.inked).toBe(false)
    doc.undo()
    expect(doc.visible()).toHaveLength(2)
  }
})

test('새 종이 뒤에 그은 선이 있을 때 깐 그림은 그 선 아래에 놓이고, 선은 그대로 되돌릴 수 있다', () => {
  const doc = new Drawing()
  doc.lay({ key: '용', x: 0, y: 0, w: 1, h: 1 })
  doc.clear()
  line(doc, { x: 0.2, y: 0.2 })
  doc.lay({ key: '토끼', x: 0, y: 0, w: 1, h: 1 })
  expect(doc.visible().map((c) => c.type)).toEqual(['image', 'stroke'])
  expect(doc.undo()).toBe(true)
  expect(doc.undo()).toBe(false)
  expect(doc.visible()).toMatchObject([{ key: '토끼' }])
})

test('pointercancel: 긋던 선을 없던 일로 한다', () => {
  const doc = new Drawing()
  line(doc, { x: 0.1, y: 0.1 })
  doc.begin({ x: 0.5, y: 0.5 })
  doc.extend({ x: 0.6, y: 0.6 })
  expect(doc.cancel()).toBe(true)
  expect(doc.live).toBeNull()
  expect(doc.commands).toHaveLength(1)
  expect(doc.cancel()).toBe(false)
})

test('바뀔 때마다 알리되, 긋는 동안 점이 늘어나는 것은 알리지 않는다', () => {
  const doc = new Drawing()
  const seen: Change[] = []
  const stop = doc.subscribe((change) => seen.push(change))
  doc.begin({ x: 0.1, y: 0.1 })
  for (let i = 1; i < 50; i++) doc.extend({ x: 0.1 + i * 0.01, y: 0.1 })
  doc.commit()
  doc.pickColor('#4A9FD8')
  doc.pickColor('#4A9FD8')
  doc.pickSize('thin')
  doc.pickTool('brush')
  doc.undo()
  doc.begin({ x: 0.1, y: 0.1 })
  doc.cancel()
  doc.lay({ key: '용', x: 0, y: 0, w: 1, h: 1 })
  doc.clear()
  doc.reset()
  expect(seen).toEqual(['begin', 'commit', 'tools', 'tools', 'tools', 'undo', 'begin', 'cancel', 'lay', 'clear', 'reset'])
  stop()
  doc.begin({ x: 0.1, y: 0.1 })
  expect(seen).toHaveLength(11)
})

test('처음으로: 명령과 도구가 처음 값이 된다', () => {
  const doc = new Drawing({ tools: { color: '#4A9FD8' } })
  doc.lay({ key: '용', x: 0, y: 0, w: 1, h: 1 })
  line(doc, { x: 0.1, y: 0.1 })
  doc.pickTool('marker')
  doc.pickSize('thick')
  doc.pickColor('#3A3532')
  const fn = vi.fn()
  doc.subscribe(fn)
  doc.reset()
  expect(doc.commands).toEqual([])
  expect(doc.floor).toBe(0)
  expect(doc.tools).toEqual({ tool: 'crayon', pen: 'crayon', size: 'medium', color: '#4A9FD8' })
  expect(fn).toHaveBeenCalledWith('reset')
})

test('지우개로 남김없이 지우면 새 종이로 지운 것과 같다. 이어서 문질러도 선이 그어지지 않고, 되돌리면 그림이 돌아온다', () => {
  const doc = new Drawing()
  line(doc, { x: 0.1, y: 0.1 }, { x: 0.5, y: 0.5 })
  doc.pickTool('eraser')
  doc.begin({ x: 0.1, y: 0.1 })
  doc.commit()
  expect([doc.inked, doc.wiped, doc.tools.tool]).toEqual([true, false, 'eraser'])
  doc.begin({ x: 0.1, y: 0.1 })
  doc.commit(true)
  expect([doc.inked, doc.wiped, doc.tools.tool]).toEqual([false, true, 'eraser'])
  expect(doc.visible()).toEqual([])
  expect(line(doc, { x: 0.2, y: 0.2 })).toBeNull()
  doc.pickTool('crayon')
  line(doc, { x: 0.2, y: 0.2 })
  expect([doc.inked, doc.wiped]).toEqual([true, false])
  doc.undo()
  expect([doc.inked, doc.wiped]).toEqual([false, true])
  doc.undo()
  expect([doc.inked, doc.wiped]).toEqual([true, false])
})

test('되돌릴 것이 있는지: 깔아 둔 그림뿐이면 없고, 긋는 동안에는 있는 것으로 친다', () => {
  const doc = new Drawing()
  doc.lay({ key: 'whale', x: 0, y: 0, w: 1, h: 1 })
  expect(doc.undoable).toBe(false)
  doc.begin({ x: 0.1, y: 0.1 })
  expect([doc.undoable, doc.canUndo]).toEqual([true, false])
  doc.commit()
  expect(doc.undoable).toBe(true)
})

test('처음 도구로 붓만 주어도 색을 고를 때 그 붓이 남고, 지우개를 주면 빈 종이라 붓을 쥔다', () => {
  const starts: [Partial<Tools>, Pen][] = [
    [{ tool: 'brush' }, 'brush'],
    [{ pen: 'marker' }, 'marker'],
    [{ tool: 'eraser' }, 'crayon'],
    [{ tool: 'eraser', pen: 'brush' }, 'brush'],
  ]
  for (const [tools, pen] of starts) {
    const again = new Drawing()
    again.reset(tools)
    for (const doc of [new Drawing({ tools }), again]) {
      expect(doc.tools).toMatchObject({ tool: pen, pen })
      doc.pickColor('#4A9FD8')
      expect(doc.tools).toMatchObject({ tool: pen, color: '#4A9FD8' })
      expect(line(doc, { x: 0.1, y: 0.1 })).toMatchObject({ type: 'stroke', pen })
    }
  }
  // 처음 값으로 정한 붓은, 지우개로 다시 시작해도 남는다
  const doc = new Drawing({ tools: { tool: 'marker' } })
  doc.reset({ tool: 'eraser' })
  expect(doc.tools).toMatchObject({ tool: 'marker', pen: 'marker' })
})
