import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { Drawing } from '../../../../drawing-engine'
import { createJudge, GIVE_UP_MS, REST_MS } from './recognize'

let doc: Drawing
let judge: ReturnType<typeof createJudge>
/** 답을 정해 둔 AI */
let answer: () => Promise<boolean>
const ask = vi.fn(() => answer())
const changed = vi.fn()
const wait = (ms: number) => vi.advanceTimersByTimeAsync(ms)
const stroke = () => {
  doc.begin({ x: 0.2, y: 0.2 })
  doc.extend({ x: 0.5, y: 0.5 })
  doc.commit()
}

beforeEach(() => {
  vi.useFakeTimers()
  vi.clearAllMocks()
  answer = async () => true
  doc = new Drawing()
  judge = createJudge(doc, () => document.createElement('canvas'), changed, ask)
})
afterEach(() => vi.useRealTimers())

test('손을 떼고 쉰 뒤 알아볼 수 있을 때 보이고, 알아볼 수 없게 되면 다시 숨는다', async () => {
  stroke()
  await wait(REST_MS - 1)
  expect([ask.mock.calls.length, judge.ready]).toEqual([0, false])
  await wait(1)
  expect([ask.mock.calls.length, judge.ready, changed.mock.calls.length]).toEqual([1, true, 1])
  // 다시 판단할 때까지는 그대로 있다가 숨는다
  answer = async () => false
  stroke()
  expect(judge.ready).toBe(true)
  await wait(REST_MS)
  expect(judge.ready).toBe(false)
})

test('긋는 동안에는 묻지 않고, 그사이에 그림이 바뀌었으면 늦게 온 답은 버린다', async () => {
  stroke()
  await wait(REST_MS / 2)
  doc.begin({ x: 0.1, y: 0.1 })
  await wait(REST_MS * 3)
  expect(ask).not.toHaveBeenCalled()
  doc.commit()
  let late: (ok: boolean) => void = () => {}
  answer = () => new Promise((done) => { late = done })
  await wait(REST_MS)
  stroke()
  late(true)
  await wait(0)
  expect(judge.ready).toBe(false)
})

test('판단하지 못했으면 보여 준다', async () => {
  answer = async () => { throw new Error('끊김') }
  stroke()
  await wait(REST_MS)
  expect(judge.ready).toBe(true)
})

test('알아보지 못한 채 오래 지나면 보여 주고, 더 그려도 다시 숨기지 않는다. 다 지우면 처음부터 다시 센다', async () => {
  answer = async () => false
  stroke()
  await wait(GIVE_UP_MS / 2)
  stroke()
  await wait(GIVE_UP_MS / 2 - 1)
  expect(judge.ready).toBe(false)
  await wait(1)
  expect(judge.ready).toBe(true)
  stroke()
  await wait(REST_MS)
  expect(judge.ready).toBe(true)

  doc.clear()
  expect(judge.ready).toBe(false)
  await wait(GIVE_UP_MS * 2)
  expect(judge.ready).toBe(false)
  stroke()
  await wait(GIVE_UP_MS - 1)
  expect(judge.ready).toBe(false)
})

test('지운 그림을 되돌리면 버튼도 바로 돌아온다. 오래 기다려서 나온 버튼은 다시 숨지 않는다', async () => {
  for (const [ok, ms] of [[true, REST_MS], [false, GIVE_UP_MS]] as const) {
    answer = async () => ok
    stroke()
    await wait(ms)
    doc.clear()
    expect(judge.ready).toBe(false)
    doc.undo()
    expect(judge.ready).toBe(true)
    await wait(REST_MS)
    expect(judge.ready).toBe(true)
    doc.clear()
  }
})

test('그림을 버리면 더 묻지도 알리지도 않는다', async () => {
  stroke()
  judge.stop()
  await wait(GIVE_UP_MS)
  expect([ask.mock.calls.length, changed.mock.calls.length]).toEqual([0, 0])
})
