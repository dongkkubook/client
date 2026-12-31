import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import type { Telling } from './live'
import { TALES, tellOf } from './live'
import { createNarration, prepareFirstLine } from './narration'

const tell = tellOf(TALES[0].question)
const next = vi.fn()
const synth = { speak: vi.fn(), cancel: vi.fn(), pause: vi.fn(), resume: vi.fn() }
let reader: ReturnType<typeof createNarration>
let now: Telling
beforeEach(() => {
  vi.useFakeTimers()
  vi.clearAllMocks()
  vi.stubGlobal('speechSynthesis', synth)
  vi.stubGlobal('SpeechSynthesisUtterance', class {})
  reader = createNarration(next)
  now = {
    scene: { id: 'one', scene_no: 1, status: 'ready', lines: ['토끼가 달려요.'], question: null, background: { url: null, prefab_key: 'forest', turns: [], cast: [] } },
    page: 0, again: false, stars: 1, asks: 1, book: [],
  }
})
afterEach(() => {
  reader.stop()
  vi.unstubAllGlobals()
  vi.useRealTimers()
})
const prepare = () => prepareFirstLine(now.scene, new AbortController().signal, performance.now() + 15000)
const read = () => reader.read(tell, now)

test('커튼과 홈 확인에서 돌아오면 기존 음원으로 읽고 이전 종료는 무시한다', async () => {
  const files: HTMLAudioElement[] = []
  vi.stubGlobal('Audio', function (url?: string) {
    const audio = document.createElement('audio')
    if (url) audio.src = url
    audio.play = vi.fn().mockResolvedValue(undefined)
    audio.pause = audio.load = vi.fn()
    files.push(audio)
    return audio
  })
  now.scene.narration = { status: 'ready', line_urls: ['voice.wav'], url: null, voice_id: null }
  const pending = prepare()
  files[0].dispatchEvent(new Event('canplay'))
  await pending
  for (let i = 0; i < 3; i++) {
    read()
    expect(files[i].src).toMatch(/voice.wav$/)
    expect(files[i].play).toHaveBeenCalledOnce()
    const end = files[i].onended!
    if (i < 2) reader.stop()
    end.call(files[i], new Event('ended'))
    expect(next).toHaveBeenCalledTimes(i === 2 ? 1 : 0)
  }
  expect(synth.speak).not.toHaveBeenCalled()
})

test('무응답 3초와 자막 7초는 정지 시간을 제외하고 뒤늦은 이벤트는 무시한다', async () => {
  await prepare()
  read()
  const { onstart, onend, onerror } = synth.speak.mock.calls[0][0]
  vi.advanceTimersByTime(2999)
  reader.hold(true)
  vi.advanceTimersByTime(5000)
  expect(synth.cancel).not.toHaveBeenCalled()
  reader.hold(false)
  vi.advanceTimersByTime(1)
  expect(synth.cancel).toHaveBeenCalledOnce()
  onstart()
  onend()
  onerror()
  reader.hold(true)
  vi.advanceTimersByTime(10000)
  reader.hold(false)
  vi.advanceTimersByTime(6999)
  expect(next).not.toHaveBeenCalled()
  vi.advanceTimersByTime(1)
  vi.advanceTimersByTime(15000)
  expect(next).toHaveBeenCalledOnce()
})

test('복귀한 발화가 2999ms에 시작하면 이전 이벤트나 긴 재생 시간으로 끝내지 않는다', async () => {
  await prepare()
  read()
  const stale = { ...synth.speak.mock.calls[0][0] }
  reader.stop()
  read()
  const line = synth.speak.mock.calls[1][0]
  vi.advanceTimersByTime(2999)
  line.onstart()
  stale.onend()
  stale.onerror()
  vi.advanceTimersByTime(60000)
  expect(next).not.toHaveBeenCalled()
  line.onend()
  expect(next).toHaveBeenCalledOnce()
})

test.each([2999, 3000, 9999])('%dms에 수동으로 넘어가면 뒤늦은 자동 진행은 없다', async ms => {
  await prepare()
  read()
  vi.advanceTimersByTime(ms)
  reader.stop()
  vi.advanceTimersByTime(60000)
  expect(next).not.toHaveBeenCalled()
  expect(synth.cancel).toHaveBeenCalledOnce()
})

async function audioFiles(whole: string | null = null) {
  const files: HTMLAudioElement[] = []
  vi.stubGlobal('Audio', function (url?: string) {
    const audio = document.createElement('audio')
    if (url) audio.src = url
    audio.play = vi.fn().mockResolvedValue(undefined)
    audio.pause = audio.load = vi.fn()
    files.push(audio)
    return audio
  })
  now.scene.narration = { status: 'ready', line_urls: ['line.wav'], url: whole, voice_id: null }
  const pending = prepare()
  files[0].dispatchEvent(new Event('canplay'))
  await pending
  return files
}

test('복귀 재요청이 멎으면 정지 제외 15초 후 발화하고 뒤늦은 종료는 무시한다', async () => {
  const files = await audioFiles()
  read()
  reader.stop()
  read()
  const audio = files[1]
  reader.hold(true)
  vi.mocked(audio.play).mockImplementation(() => new Promise(() => {}))
  await vi.advanceTimersByTimeAsync(20000)
  reader.hold(false)
  await vi.advanceTimersByTimeAsync(14999)
  expect(synth.speak).not.toHaveBeenCalled()
  await vi.advanceTimersByTimeAsync(1)
  expect(synth.speak).toHaveBeenCalledOnce()
  audio.dispatchEvent(new Event('ended'))
  expect(next).not.toHaveBeenCalled()
})

test.each([100, 15000])('전체 음원 준비 중 중단하고 %dms 뒤 돌아오면 남은 기한만 쓴다', async ms => {
  const files = await audioFiles('whole.wav')
  vi.mocked(files[0].play).mockRejectedValueOnce(new Error())
  read()
  await vi.advanceTimersByTimeAsync(0)
  expect(files[1].src).toMatch(/whole.wav$/)
  reader.stop()
  await vi.advanceTimersByTimeAsync(ms)
  read()
  files[1].dispatchEvent(new Event('canplay'))
  files[2]?.dispatchEvent(new Event('canplay'))
  await vi.advanceTimersByTimeAsync(60000)
  if (ms < 15000) {
    expect(files[2].play).toHaveBeenCalledOnce()
    expect(synth.speak).not.toHaveBeenCalled()
  } else expect(synth.speak).toHaveBeenCalledOnce()
})

test.each([true, false])('첫 음원 시작 여부(%s)에 따라 복귀 시 새 기한 또는 남은 기한만 기다린다', async started => {
  const [audio] = await audioFiles()
  const play = vi.mocked(audio.play)
  if (!started) play.mockReturnValueOnce(new Promise(() => {}))
  read()
  await vi.advanceTimersByTimeAsync(1000)
  const stale = audio.onplaying!
  reader.hold(true)
  await vi.advanceTimersByTimeAsync(20000)
  let resolvePlay!: () => void
  play.mockReturnValueOnce(new Promise<void>(resolve => { resolvePlay = resolve }))
  reader.hold(false)
  expect(play).toHaveBeenCalledTimes(2)
  stale.call(audio, new Event('playing'))
  const end = audio.onended!
  await vi.advanceTimersByTimeAsync(started ? 14999 : 13999)
  expect(synth.speak).not.toHaveBeenCalled()
  await vi.advanceTimersByTimeAsync(1)
  expect(synth.speak).toHaveBeenCalledOnce()
  const { onstart, onend } = synth.speak.mock.calls[0][0]
  resolvePlay()
  await Promise.resolve()
  end.call(audio, new Event('ended'))
  onstart()
  await vi.advanceTimersByTimeAsync(20000)
  expect(next).not.toHaveBeenCalled()
  onend()
  onend()
  expect(next).toHaveBeenCalledOnce()
  expect(synth.speak).toHaveBeenCalledOnce()
})

test('첫 음원 복귀에 성공하면 15초가 지나도 실제 종료까지 기다린다', async () => {
  const [audio] = await audioFiles()
  read()
  await vi.advanceTimersByTimeAsync(1000)
  reader.hold(true)
  reader.hold(false)
  await vi.advanceTimersByTimeAsync(20000)
  expect(synth.speak).not.toHaveBeenCalled()
  expect(next).not.toHaveBeenCalled()
  audio.dispatchEvent(new Event('ended'))
  expect(next).toHaveBeenCalledOnce()
})
