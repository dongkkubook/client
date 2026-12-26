import { afterEach, expect, test, vi } from 'vitest'
import { beginVoiceRecording } from './voiceRecording'

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

class FakeRecorder extends EventTarget {
  static isTypeSupported(type: string) { return type.startsWith('audio/mp4') }
  state = 'inactive'
  mimeType = 'audio/mp4'
  start = vi.fn(() => { this.state = 'recording' })
  stop = vi.fn(() => {
    this.state = 'inactive'
    queueMicrotask(() => {
      const data = new Event('dataavailable') as Event & { data: Blob }
      Object.defineProperty(data, 'data', { value: new Blob(['encoded'], { type: this.mimeType }) })
      this.dispatchEvent(data)
      this.dispatchEvent(new Event('stop'))
    })
  })
  constructor() { super(); FakeRecorder.instances.push(this) }
  static instances: FakeRecorder[] = []
}

function mockMicrophone(options: { startThrows?: boolean; audioContextThrows?: boolean } = {}) {
  FakeRecorder.instances = []
  const ended = new EventTarget()
  const track = { stop: vi.fn(), addEventListener: ended.addEventListener.bind(ended), removeEventListener: ended.removeEventListener.bind(ended), dispatchEvent: ended.dispatchEvent.bind(ended) }
  const stream = { getTracks: () => [track] }
  class Recorder extends FakeRecorder {
    constructor() { super() }
    start = vi.fn(() => {
      if (options.startThrows) throw new Error('start failed')
      this.state = 'recording'
    })
  }
  const context = {
    createAnalyser: () => ({ fftSize: 4, getByteTimeDomainData: (data: Uint8Array) => data.fill(128) }),
    createMediaStreamSource: () => ({ connect: vi.fn() }), close: vi.fn().mockResolvedValue(undefined),
  }
  const isTypeSupported = vi.spyOn(Recorder, 'isTypeSupported')
  vi.stubGlobal('navigator', { mediaDevices: { getUserMedia: vi.fn().mockResolvedValue(stream) } })
  vi.stubGlobal('MediaRecorder', Recorder)
  vi.stubGlobal('AudioContext', class { constructor() { if (options.audioContextThrows) throw new Error('context failed'); return context } })
  vi.stubGlobal('requestAnimationFrame', () => 1)
  vi.stubGlobal('cancelAnimationFrame', vi.fn())
  return { track, context, Recorder, isTypeSupported }
}

test('녹음 완료는 완전 무음을 구분하고 finish 반복을 한 번만 정지한다', async () => {
  const { track, context, isTypeSupported } = mockMicrophone()
  const recording = await beginVoiceRecording(new AbortController().signal, vi.fn(), vi.fn())
  expect(isTypeSupported).toHaveBeenCalled()
  const finished = recording!.finish()
  expect(recording!.finish()).toBe(finished)
  await expect(finished).resolves.toBe('silent')
  expect(FakeRecorder.instances[0].stop).toHaveBeenCalledOnce()
  expect(track.stop).toHaveBeenCalledOnce()
  expect(context.close).toHaveBeenCalledOnce()
})

test('abort, track 종료, recorder start 오류와 AudioContext 오류에서 자원을 정리한다', async () => {
  const abortController = new AbortController()
  const first = mockMicrophone()
  const interrupted = vi.fn()
  const recording = await beginVoiceRecording(abortController.signal, vi.fn(), interrupted)
  const pending = recording!.finish()
  abortController.abort()
  await expect(pending).rejects.toMatchObject({ name: 'AbortError' })
  expect(first.track.stop).toHaveBeenCalledOnce()
  expect(first.context.close).toHaveBeenCalledOnce()
  expect(interrupted).not.toHaveBeenCalled()

  const ended = mockMicrophone()
  const endedInterrupt = vi.fn()
  const endedRecording = await beginVoiceRecording(new AbortController().signal, vi.fn(), endedInterrupt)
  const endedResult = endedRecording!.finish()
  ended.track.dispatchEvent(new Event('ended'))
  await expect(endedResult).rejects.toThrow('Microphone track ended')
  expect(ended.track.stop).toHaveBeenCalledOnce()
  expect(endedInterrupt).toHaveBeenCalledOnce()

  const second = mockMicrophone({ startThrows: true })
  await expect(beginVoiceRecording(new AbortController().signal, vi.fn(), vi.fn())).rejects.toThrow('start failed')
  expect(second.track.stop).toHaveBeenCalledOnce()
  const third = mockMicrophone({ audioContextThrows: true })
  await expect(beginVoiceRecording(new AbortController().signal, vi.fn(), vi.fn())).rejects.toThrow('context failed')
  expect(third.track.stop).toHaveBeenCalledOnce()
})

test('recorder error는 진행 중 finish를 reject하고 모든 자원을 해제한다', async () => {
  const { track, context } = mockMicrophone()
  const recording = await beginVoiceRecording(new AbortController().signal, vi.fn(), vi.fn())
  const pending = recording!.finish()
  FakeRecorder.instances[0].dispatchEvent(Object.assign(new Event('error'), { error: new Error('device failure') }))
  await expect(pending).rejects.toThrow('device failure')
  expect(track.stop).toHaveBeenCalledOnce()
  expect(context.close).toHaveBeenCalledOnce()
})
