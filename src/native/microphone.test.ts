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
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); vi.restoreAllMocks() })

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

test('소리 장치를 깨우는 동안 close해도 마이크를 바로 끈다', async () => {
  state = 'suspended'
  const { stream, track } = makeStream()
  getUserMedia.mockResolvedValue(stream)
  let wake!: () => void
  resumeSpy.mockImplementation(() => new Promise<void>((done) => { wake = done }))
  const mic = createMicrophone()
  const opening = mic.open(() => {})
  await vi.waitFor(() => expect(resumeSpy).toHaveBeenCalled())
  mic.close()
  expect([track.stop.mock.calls.length, closeSpy.mock.calls.length, await opening]).toEqual([1, 1, 'closed'])
  wake(); await Promise.resolve()
  expect([mic.on(), track.stop.mock.calls.length]).toEqual([false, 1])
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

/** 마이크를 켜고 듣는다. hear는 그 크기의 소리를 ms 동안 들려준다 */
async function listen(record = false) {
  vi.useFakeTimers()
  const takes: { from: number; state: string }[] = []
  /** 한 번에 켤 수 있는 녹음기의 수 */
  let room = 9
  vi.stubGlobal('MediaRecorder', class {
    static isTypeSupported = () => true
    state = 'inactive'; mimeType = 'audio/webm'; from = 0
    ondataavailable?: (e: { data: Blob }) => void
    onstop?: () => void
    start() {
      if (takes.filter((one) => one.state === 'recording').length >= room) throw new Error('start failed')
      this.state = 'recording'; this.from = performance.now(); takes.push(this)
    }
    stop() { this.state = 'inactive'; queueMicrotask(() => { this.ondataavailable?.({ data: new Blob([`${this.from}`]) }); this.onstop?.() }) }
  })
  let speaking = false
  const news = { spoke: vi.fn(), hushed: vi.fn(), silent: vi.fn(), lost: vi.fn() }
  const mic = createMicrophone(() => record, { voice: 0.35, settle: 0.5, start: 0.2, done: 2, quiet: 6, deaf: () => speaking, ...news })
  const open = () => mic.open(news.lost)
  await open()
  return {
    ...news, mic, open, takes,
    hear: async (loud: number, ms: number) => { signal = loud; await vi.advanceTimersByTimeAsync(ms) },
    speaking: (on: boolean) => { speaking = on },
    only: (count: number) => { room = count },
    /** 지금 녹음하고 있는 것이 몇 ms 전부터인지 */
    kept: () => takes.filter((one) => one.state === 'recording').map((one) => performance.now() - one.from),
  }
}
const VOICE = 0.05

test('큰 소리가 한동안 이어져야 말한 것으로 보고, 마이크를 다시 켜면 처음부터 듣는다', async () => {
  const { spoke, mic, open, hear } = await listen()
  await hear(0.002, 2000)
  await hear(0.2, 100)
  await hear(0, 900)
  for (let i = 0; i < 15; i++) { await hear(0.2, 50); await hear(0, 550) }
  expect(spoke.mock.calls).toEqual([[false]])
  await hear(VOICE, 300)
  expect(spoke.mock.calls).toEqual([[false], [true]])
  mic.close()
  await open()
  expect(spoke).toHaveBeenLastCalledWith(false)
  mic.close()
})

test('말한 뒤 2초 조용하면 한 번만 알리고, 그 사이에 다시 말하면 처음부터 센다. 말하기 전의 조용함은 세지 않는다', async () => {
  const { hushed, mic, hear } = await listen()
  await hear(0, 5000)
  await hear(VOICE, 400)
  await hear(0, 1800)
  await hear(VOICE, 50)
  await hear(0, 1800)
  expect(hushed).not.toHaveBeenCalled()
  await hear(0, 300)
  await hear(0, 5000)
  expect(hushed).toHaveBeenCalledTimes(1)
  // 말하는 중 화면이 늦게 떴으면(begin) 그때부터 다시 센다
  mic.begin()
  await hear(0, 1900)
  expect(hushed).toHaveBeenCalledTimes(1)
  await hear(0, 200)
  expect(hushed).toHaveBeenCalledTimes(2)
  mic.close()
})

test('마이크를 켠 직후와 앱이 말하는 동안의 소리로는 시작하지 않고, 앱의 목소리는 녹음에도 남기지 않는다', async () => {
  const { spoke, mic, hear, speaking, kept } = await listen(true)
  await hear(VOICE, 450)
  await hear(0, 1000)
  speaking(true)
  await hear(VOICE, 3000)
  expect([spoke.mock.calls, kept()]).toEqual([[[false]], []])
  speaking(false)
  await hear(VOICE, 450)
  expect(spoke).toHaveBeenCalledTimes(1)
  await hear(VOICE, 350)
  expect(spoke).toHaveBeenLastCalledWith(true)
  // 앱이 말을 마친 뒤의 소리만 들어 있다
  expect(kept()).toHaveLength(1)
  expect(kept()[0]).toBeLessThanOrEqual(800)
  mic.close()
})

test('오래 기다려도 녹음이 끊기지 않고, 말을 시작하면 그 앞의 1~2초부터 이어서 녹음한다', async () => {
  for (const wait of [700, 1950, 2050, 95_300, 95_800]) {
    const { spoke, lost, mic, hear, kept, takes } = await listen(true)
    await hear(0, wait)
    expect(kept().length, String(wait)).toBeLessThanOrEqual(2)
    await hear(VOICE, 300)
    expect([spoke.mock.lastCall, lost.mock.calls.length], String(wait)).toEqual([[true], 0])
    expect(kept()).toHaveLength(1)
    // 말은 300ms 전에 시작했다
    const [before] = kept().map((ms) => ms - 300)
    expect(before, String(wait)).toBeGreaterThanOrEqual(Math.min(wait, 700))
    expect(before, String(wait)).toBeLessThanOrEqual(2100)
    const from = takes.find((one) => one.state === 'recording')!.from
    await hear(VOICE, 5000)
    expect(kept()).toHaveLength(1)
    expect(await (await mic.finish()).text()).toBe(String(from))
    expect([mic.on(), kept()]).toEqual([false, []])
    vi.useRealTimers()
  }
})

test('큰 마이크를 누르면(begin) 바로 이어서 녹음하고, 서버가 받는 30초를 넘기 전에 끝낸다. 말이 없으면 6초마다 알린다', async () => {
  const { spoke, hushed, silent, lost, mic, hear, kept } = await listen(true)
  await hear(0, 6400)
  expect(silent).not.toHaveBeenCalled()
  await hear(0, 200)
  expect(silent).toHaveBeenCalledTimes(1)
  await hear(0, 6000)
  expect([silent.mock.calls.length, spoke.mock.calls]).toEqual([2, [[false]]])
  mic.begin()
  const [before] = kept()
  await hear(VOICE, 29400 - before)
  expect([kept(), lost.mock.calls.length]).toEqual([[29400], 0])
  await hear(VOICE, 200)
  // 다 말했다고 먼저 알리고, 아무도 녹음을 가져가지 않으면 마이크를 끈다
  expect([hushed.mock.calls.length, lost.mock.calls.length, mic.on(), kept()]).toEqual([1, 1, false, []])
})

test('녹음기를 겹쳐 켜지 못하면 하나로 듣고, 다시 켜지지도 않으면 마이크를 끄고 한 번만 알린다', async () => {
  const { spoke, lost, mic, hear, kept, only } = await listen(true)
  only(1)
  await hear(0, 5300)
  expect([kept().length, mic.on()]).toEqual([1, true])
  await hear(VOICE, 300)
  expect([spoke.mock.lastCall, lost.mock.calls.length, kept().length]).toEqual([[true], 0, 1])
  mic.close()
  vi.useRealTimers()

  const broken = await listen(true)
  broken.only(0)
  await broken.hear(0, 1100); await broken.hear(VOICE, 2000)
  expect([broken.lost.mock.calls, broken.mic.on(), broken.kept()]).toEqual([[[true]], false, []])
})

test('앱이 말하는 동안 큰 마이크를 눌렀는데 녹음기가 켜지지 않아도 오류 없이 마이크를 끄고 알린다', async () => {
  const { lost, mic, hear, speaking, only } = await listen(true)
  speaking(true); await hear(0, 200); only(0)
  mic.begin()
  await hear(0, 100)
  expect([lost.mock.calls, mic.on()]).toEqual([[[true]], false])
})
