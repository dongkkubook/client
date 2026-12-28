import { afterEach, expect, test, vi } from 'vitest'
import { kidData } from './data'
import { cloudNext, cloudOf } from './data/clouds'
import { DRAW } from './data/drawScreens'
import { FIRST, SHELF } from './data/storyBook'
import { createKidEngine } from './kidEngine'
import { useKid } from './kidStore'
import { bindInput } from './layers/input'

vi.mock('./layers/input', async (original) => ({ ...(await original<typeof import('./layers/input')>()), bindInput: vi.fn(() => () => {}) }))
// 그림은 모두 받은 것으로 친다
vi.mock('./layers/images', async (original) => ({
  ...(await original<typeof import('./layers/images')>()),
  createImageCache: () => ({ take: () => document.createElement('img'), ready: () => true, ensure: async () => {}, keep() {}, clear() {} }),
}))

let end = () => {}
afterEach(() => {
  end()
  end = () => {}
  vi.useRealTimers()
  vi.restoreAllMocks()
  Reflect.deleteProperty(Element.prototype, 'animate')
})

test('그리기의 확인에서 두 버튼을 함께 누르면 그림을 지키는 쪽을 듣는다', () => {
  const stage = document.createElement('div')
  const engine = createKidEngine({ stage, views: stage.appendChild(document.createElement('div')), onOpenParentGate() {} })
  const { wins } = vi.mocked(bindInput).mock.lastCall![2]
  for (const id of [DRAW.confirm, DRAW.leave]) {
    const [stay, lose] = kidData.flow.screens[id].hots.map((hot) => hot.layer)
    expect([wins(stay, lose), wins(lose, stay)]).toEqual([true, false])
  }
  engine.dispose()
})

const RIVER = cloudOf('685:20009', 'play')
const wait = (ms: number) => vi.advanceTimersByTimeAsync(ms)
/** 강을 건너는 장면을 연다. 무대는 열렸는지(onReady) 못 열었는지(onError)만 알린다 */
async function sail(news: 'onReady' | 'onError') {
  vi.useFakeTimers()
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)
  Element.prototype.animate = vi.fn(() => ({ finish() {}, cancel() {}, finished: Promise.resolve() })) as unknown as Element['animate']
  const stage = document.createElement('div')
  const engine = createKidEngine({ stage, views: stage.appendChild(document.createElement('div')), onOpenParentGate() {} })
  end = engine.dispose
  engine.open(RIVER)
  await wait(0)
  const props = useKid.getState().stage!
  props[news]!()
  await wait(0)
  expect(useKid.getState().cur).toBe(RIVER)
  return props.scene
}

test('강을 다 건너면 책으로 간다. 건너는 동안에는 시간이 지나도 넘어가지 않는다', async () => {
  const scene = await sail('onReady')
  await wait(20000)
  expect(useKid.getState().cur).toBe(RIVER)
  for (let t = 0; t < 25; t += 0.1) scene.motion!.poseAt(t)
  await wait(0)
  expect(useKid.getState().cur).toBe(cloudNext(RIVER))
})

test('무대를 열지 못하면 강에 갇히지 않고 8초 뒤 책으로 간다', async () => {
  await sail('onError')
  await wait(7000)
  expect(useKid.getState().cur).toBe(RIVER)
  await wait(2000)
  expect(useKid.getState().cur).toBe(cloudNext(RIVER))
})

test('내 책장에서 꺼낸 책은 펼쳐져 읽히고, 끝까지 넘기면 꽂지 않고 책장으로 돌아온다', async () => {
  vi.useFakeTimers()
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)
  Element.prototype.animate = vi.fn(() => ({ finish() {}, cancel() {}, finished: Promise.resolve() })) as unknown as Element['animate']
  const stage = document.createElement('div')
  const views = stage.appendChild(document.createElement('div'))
  const engine = createKidEngine({ stage, views, onOpenParentGate() {} })
  end = engine.dispose
  const guide = vi.mocked(bindInput).mock.lastCall![1]
  const cur = () => useKid.getState().cur
  const tap = async (name: string) => {
    const spot = useKid.getState().hots.filter((hot) => hot.name === name)
    expect(spot).toHaveLength(1)
    guide.tap(spot[0].index)
    await wait(800)
  }
  engine.setBooks(['whale', 'flower'])
  engine.open(SHELF)
  await wait(800)
  const books = () => views.querySelectorAll<HTMLButtonElement>('.kid-book')
  books()[1].click()
  expect(useKid.getState().toast).toBe('이 책은 아직 펼칠 수 없어요')
  books()[0].click()
  // 꺼내는 동안에는 뒤로도 눌리지 않는다
  await tap('뒤로')
  expect(cur()).toBe(SHELF)
  await wait(4000)
  expect(cur()).toBe(FIRST)
  await wait(4000)
  await tap('다음 장 (귀퉁이)')
  await wait(4000)
  await tap('다음 장 (귀퉁이)')
  expect(cur()).toBe(SHELF)
  expect(books()).toHaveLength(2)
  await tap('뒤로')
  expect(cur()).not.toBe(SHELF)
})
