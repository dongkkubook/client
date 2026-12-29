import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { createMicrophone } from './microphone'

let signal = 0
let state: AudioContextState = 'running'
let resumeSpy: ReturnType<typeof vi.fn>
let closeSpy: ReturnType<typeof vi.fn>
let connectSpy: ReturnType<typeof vi.fn>
let getUserMedia: ReturnType<typeof vi.fn>
let audioError: Error | null = null
const dest = { speaker: true }

const makeStream = () => {
  const listeners = new Set<() => void>()
  const track = {
    stop: vi.fn(),
    addEventListener: (t: string, fn: () => void) => { if (t === 'ended') listeners.add(fn) },
    removeEventListener: (t: string, fn: () => void) => { if (t === 'ended') listeners.delete(fn) },
    end: () => { for (const fn of [...listeners]) fn() },
  }
  return { track, stream: { getTracks: () => [track] } as unknown as MediaStream }
}
const setMedia = (value: unknown) => Object.defineProperty(navigator, 'mediaDevices', { value, configurable: true })

beforeEach(() => {
  signal = 0; state = 'running'; audioError = null
  resumeSpy = vi.fn(async () => { state = 'running' })
  closeSpy = vi.fn(async () => {})
  connectSpy = vi.fn()
  getUserMedia = vi.fn(async () => makeStream().stream)
  setMedia({ getUserMedia })
  vi.stubGlobal('AudioContext', class {
    get state() { return state }
    destination = dest; resume = resumeSpy; close = closeSpy
    createMediaStreamSource = () => { if (audioError) throw audioError; return { connect: connectSpy } }
    createAnalyser = () => ({ fftSize: 8, getFloatTimeDomainData: (buf: Float32Array) => buf.fill(signal) })
  })
})
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks() })

test('두 번 열어도 스트림은 하나만 열고, suspended면 resume하며, 스피커에는 잇지 않는다', async () => {
  state = 'suspended'
  const { stream, track } = makeStream()
  let resolve!: (s: MediaStream) => void
  getUserMedia.mockImplementation(() => new Promise<MediaStream>((r) => { resolve = r }))
  const mic = createMicrophone()
  const a = mic.open(() => {})
  expect([mic.open(() => {}) === a, getUserMedia.mock.calls]).toEqual([true, [[{ audio: true }]]])
  resolve(stream)
  expect([await a, mic.open(() => {}) === a, mic.on(), resumeSpy.mock.calls.length, connectSpy.mock.calls[0][0] === dest]).toEqual(['on', true, true, 1, false])
  mic.close(); mic.close()
  expect([mic.on(), track.stop.mock.calls.length, closeSpy.mock.calls.length]).toEqual([false, 1, 1])
})

test('기다리는 동안 close하면 바로 closed를 돌려주고, 뒤늦게 온 스트림은 즉시 멈춘다', async () => {
  const { stream, track } = makeStream()
  let resolve!: (s: MediaStream) => void
  getUserMedia.mockImplementation(() => new Promise<MediaStream>((r) => { resolve = r }))
  const lost = vi.fn()
  const mic = createMicrophone()
  const opening = mic.open(lost)
  mic.close()
  expect(await opening).toBe('closed')
  resolve(stream); await Promise.resolve()
  expect([track.stop.mock.calls.length, mic.on(), lost.mock.calls.length]).toEqual([1, false, 0])
})

test('권한 거절, mediaDevices 없음, AudioContext 오류는 refused이고 정리 뒤 다시 시도할 수 있다', async () => {
  const mic = createMicrophone()
  setMedia(undefined); expect(await mic.open(() => {})).toBe('refused')
  setMedia({ getUserMedia }); getUserMedia.mockRejectedValueOnce(new Error('denied'))
  expect(await mic.open(() => {})).toBe('refused')
  const { stream, track } = makeStream()
  getUserMedia.mockResolvedValueOnce(stream); audioError = new Error('audio failed')
  expect(await mic.open(() => {})).toBe('refused')
  expect([track.stop.mock.calls.length, closeSpy.mock.calls.length]).toEqual([1, 1])
  audioError = null; expect(await mic.open(() => {})).toBe('on')
  mic.close()
})

test('트랙이 끝나면 lost를 부르고, 직접 close한 뒤에는 부르지 않는다', async () => {
  const [first, second] = [makeStream(), makeStream()]
  getUserMedia.mockResolvedValueOnce(first.stream).mockResolvedValueOnce(second.stream)
  const mic = createMicrophone(); const lost = vi.fn()
  await mic.open(lost); first.track.end()
  expect([lost.mock.calls.length, mic.on()]).toEqual([1, false])
  await mic.open(lost); mic.close(); second.track.end()
  expect(lost).toHaveBeenCalledTimes(1)
})

test('음량은 0~1로 바뀌고, 지난 시각을 물으면 그때의 값을 돌려주며, 꺼지면 0이다', async () => {
  const mic = createMicrophone()
  expect(mic.level(0)).toBe(0)
  await mic.open(() => {})
  signal = 0; expect(mic.level(0)).toBe(0)
  signal = 0.2; expect(mic.level(50)).toBe(1)
  signal = 0; expect(mic.level(150)).toBe(0)
  expect([mic.level(50), mic.level(100), mic.level(0)]).toEqual([1, 1, 0])
  mic.close(); expect(mic.level(50)).toBe(0)
  await mic.open(() => {}); signal = 0; expect(mic.level(50)).toBe(0)
  mic.close()
})

test('큰 소리가 한동안 이어져야 말한 것으로 보고, 마이크를 다시 켜면 처음부터 듣는다', async () => {
  const spoke = vi.fn()
  const mic = createMicrophone(undefined, { voice: 0.35, start: 0.2, done: 2, spoke, hushed() {} })
  const hear = (loud: number, from: number, to: number) => { for (let t = from; t <= to; t += 16) { signal = loud; mic.level(t) } }
  await mic.open(() => {})
  hear(0.002, 0, 2000)
  hear(0.2, 2016, 2100)
  hear(0, 2116, 3000)
  for (let t = 3016; t < 12000; t += 600) { hear(0.2, t, t + 48); hear(0, t + 64, t + 590) }
  expect(spoke.mock.calls).toEqual([[false]])
  hear(0.05, 12016, 12400)
  expect(spoke.mock.calls).toEqual([[false], [true]])
  mic.close()
  await mic.open(() => {})
  expect(spoke).toHaveBeenLastCalledWith(false)
  mic.close()
})

test('말한 뒤 2초 조용하면 한 번만 알리고, 그 사이에 다시 말하면 처음부터 센다. 말하기 전의 조용함은 세지 않는다', async () => {
  const hushed = vi.fn()
  const mic = createMicrophone(undefined, { voice: 0.35, start: 0.2, done: 2, spoke() {}, hushed })
  let t = 0
  const hear = (loud: number, ms: number) => { signal = loud; for (const end = t + ms; t < end; t += 16) mic.level(t) }
  await mic.open(() => {})
  hear(0, 5000)
  hear(0.05, 400)
  hear(0, 1800)
  hear(0.05, 50)
  hear(0, 1800)
  expect(hushed).not.toHaveBeenCalled()
  hear(0, 300)
  hear(0, 5000)
  expect(hushed).toHaveBeenCalledTimes(1)
  mic.close()
})
