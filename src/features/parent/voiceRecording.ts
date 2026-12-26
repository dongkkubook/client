import type { Meter, Recording } from './voice'

/** 녹음 종료·중단 시 해당 스트림과 분석기를 함께 해제한다. */
export async function beginVoiceRecording(
  signal: AbortSignal,
  meter: (value: Meter) => void,
  interrupted: () => void,
): Promise<Recording | null> {
  if (signal.aborted || !navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') return null

  let stream: MediaStream
  try { stream = await navigator.mediaDevices.getUserMedia({ audio: true }) }
  catch (error) {
    if (signal.aborted) throw error
    return null
  }
  if (signal.aborted) {
    stream.getTracks().forEach(track => track.stop())
    throw new DOMException('Aborted', 'AbortError')
  }

  let recorder: MediaRecorder
  let context: AudioContext | null = null
  let analyser: AnalyserNode | null = null
  try {
    const preferredType = ['audio/mp4;codecs=mp4a.40.2', 'audio/mp4'].find(type => MediaRecorder.isTypeSupported(type))
    recorder = new MediaRecorder(stream, preferredType ? { mimeType: preferredType } : undefined)
    if (typeof AudioContext !== 'undefined') context = new AudioContext()
    analyser = context?.createAnalyser() ?? null
    if (context && analyser) context.createMediaStreamSource(stream).connect(analyser)
  } catch (error) {
    stream.getTracks().forEach(track => track.stop())
    void context?.close().catch(() => {})
    throw error
  }

  const chunks: Blob[] = []
  const samples = analyser ? new Uint8Array(analyser.fftSize) : null
  const tracks = stream.getTracks()
  let frame = 0
  let done = false
  let startedAt = 0
  let heardSignal = !analyser
  let finishPromise: Promise<Blob | 'silent'> | null = null
  let resolveFinish: ((result: Blob | 'silent') => void) | null = null
  let rejectFinish: ((error: Error) => void) | null = null

  const cleanup = () => {
    if (done) return
    done = true
    cancelAnimationFrame(frame)
    signal.removeEventListener('abort', abort)
    tracks.forEach(track => {
      track.removeEventListener('ended', trackEnded)
      try { track.stop() } catch { /* continue releasing remaining tracks */ }
    })
    void context?.close().catch(() => {})
  }
  const fail = (error: Error, notify: boolean) => {
    if (done) return
    cleanup()
    rejectFinish?.(error)
    if (notify && !signal.aborted) interrupted()
  }
  const abort = () => {
    fail(new DOMException('Aborted', 'AbortError'), true)
    try { if (recorder.state !== 'inactive') recorder.stop() } catch { /* cleanup already completed */ }
  }
  const trackEnded = () => fail(new Error('Microphone track ended'), true)
  const complete = () => {
    if (done) return
    const audio = new Blob(chunks, { type: recorder.mimeType || 'application/octet-stream' })
    cleanup()
    resolveFinish?.(!heardSignal ? 'silent' : audio)
  }
  const tick = () => {
    if (done) return
    let level = 0
    if (analyser && samples) {
      analyser.getByteTimeDomainData(samples)
      let energy = 0
      for (const sample of samples) energy += ((sample - 128) / 128) ** 2
      level = Math.sqrt(energy / samples.length)
      if (level > 0) heardSignal = true
    }
    meter({ level: Math.min(1, level * 4), progress: Math.min(1, (performance.now() - startedAt) / 20_000) })
    frame = requestAnimationFrame(tick)
  }

  recorder.addEventListener('dataavailable', event => { if (event.data.size) chunks.push(event.data) })
  recorder.addEventListener('error', event => {
    const error = 'error' in event && event.error instanceof Error ? event.error : new Error('Recorder failed')
    fail(error, true)
  }, { once: true })
  recorder.addEventListener('stop', () => {
    if (finishPromise) complete()
    else fail(new Error('Recording interrupted'), true)
  }, { once: true })
  tracks.forEach(track => track.addEventListener('ended', trackEnded, { once: true }))
  signal.addEventListener('abort', abort, { once: true })
  try {
    recorder.start()
    startedAt = performance.now()
    frame = requestAnimationFrame(tick)
  } catch (error) {
    cleanup()
    throw error
  }

  return {
    finish() {
      if (finishPromise) return finishPromise
      finishPromise = new Promise<Blob | 'silent'>((resolve, reject) => {
        resolveFinish = resolve
        rejectFinish = reject
        if (signal.aborted || done) return reject(new DOMException('Aborted', 'AbortError'))
        try {
          if (recorder.state !== 'inactive') recorder.stop()
          else complete()
        }
        catch (error) { fail(error instanceof Error ? error : new Error('Recorder failed'), true) }
      })
      return finishPromise
    },
  }
}
