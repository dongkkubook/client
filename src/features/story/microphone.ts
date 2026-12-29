import type { Voice } from './micBars'

export type MicState = 'on' | 'refused' | 'closed'
export type Microphone = Voice & {
  open(lost: () => void): Promise<MicState>
  on(): boolean
  close(): void
}

/** 소리 크기를 0~1로 바꾸는 기준(dB). 태블릿에서 다듬는다 */
const QUIET_DB = -55
const LOUD_DB = -20
/** 이만큼(ms) 지난 소리는 잊는다. 먼 막대가 늦게 따라오는 시간보다 길어야 한다 */
const KEEP = 800

/** 말로 세는 크기(0~1)와, 그 크기로 이어져야 하는 시간(ms). 톡톡 두드리는 소리는 세지 않는다 */
const VOICE = 0.35
const VOICE_MS = 200

const stopTracks = (s: MediaStream | null) => { for (const track of s?.getTracks() ?? []) track.stop() }
const closeContext = (ctx: AudioContext | null) => { try { void Promise.resolve(ctx?.close()).catch(() => {}) } catch { /* 이미 닫힘 */ } }

/** spoke는 마이크를 켤 때 false, 목소리가 들리면 true로 부른다 */
export function createMicrophone(record?: () => boolean, spoke: (heard: boolean) => void = () => {}) {
  let recorder: MediaRecorder | null = null
  let limit: ReturnType<typeof setTimeout> | undefined
  let stream: MediaStream | null = null
  let context: AudioContext | null = null
  let analyser: AnalyserNode | null = null
  let buf: Float32Array<ArrayBuffer> | null = null
  let live = false
  let pending: Promise<MicState> | null = null
  let cancel: (() => void) | null = null
  let unlisten: (() => void)[] = []
  let samples: { t: number; level: number }[] = []
  let voiced = 0
  let gen = 0

  const close = () => {
    gen++
    clearTimeout(limit)
    if (recorder?.state === 'recording') recorder.stop()
    recorder = null
    live = false
    const abort = cancel
    cancel = pending = null
    unlisten.forEach((off) => off()); unlisten = []
    stopTracks(stream); closeContext(context)
    stream = context = analyser = buf = null
    samples = []
    abort?.()
  }

  const read = () => {
    if (!analyser || !buf?.length) return 0
    analyser.getFloatTimeDomainData(buf)
    let sum = 0
    for (let i = 0; i < buf.length; i++) sum += buf[i] * buf[i]
    const rms = Math.sqrt(sum / buf.length)
    return rms > 0 ? Math.min(1, Math.max(0, (20 * Math.log10(rms) - QUIET_DB) / (LOUD_DB - QUIET_DB))) : 0
  }

  return {
    finish(): Promise<Blob> {
      const current = recorder
      return new Promise((resolve, reject) => {
        if (!current || current.state !== 'recording') return reject(new Error('No recording'))
        const chunks: Blob[] = []
        current.ondataavailable = ({ data }) => chunks.push(data)
        current.onerror = reject
        current.onstop = () => resolve(new Blob(chunks, { type: current.mimeType }))
        close()
      })
    },
    open(lost: () => void): Promise<MicState> {
      if (pending) return pending
      samples = []
      voiced = 0
      spoke(false)
      const media = typeof navigator === 'undefined' ? undefined : navigator.mediaDevices
      if (!media?.getUserMedia) return Promise.resolve('refused')
      const mine = ++gen
      let finish!: (state: MicState) => void
      pending = new Promise<MicState>((resolve) => { finish = resolve })
      cancel = () => finish('closed')
      void (async () => {
        let s: MediaStream | null = null
        let ctx: AudioContext | null = null
        try {
          s = await media.getUserMedia({ audio: true })
          if (mine !== gen) { stopTracks(s); return }
          ctx = new AudioContext()
          const node = ctx.createAnalyser()
          // 스피커(destination)에는 잇지 않아 자기 소리가 울리지 않는다
          ctx.createMediaStreamSource(s).connect(node)
          if (ctx.state === 'suspended') await ctx.resume()
          if (mine !== gen) { stopTracks(s); closeContext(ctx); return }
          stream = s; context = ctx; analyser = node; buf = new Float32Array(node.fftSize)
          live = true; cancel = null
          const onEnded = () => { if (mine === gen) { close(); lost() } }
          for (const track of s.getTracks()) {
            track.addEventListener('ended', onEnded)
            unlisten.push(() => track.removeEventListener('ended', onEnded))
          }
          if (record?.()) {
            const mimeType = ['audio/webm;codecs=opus', 'audio/mp4', 'audio/ogg;codecs=opus'].find(type => MediaRecorder.isTypeSupported(type))
            if (!mimeType) throw new Error('Unsupported audio')
            recorder = new MediaRecorder(s, { mimeType })
            recorder.onerror = onEnded
            recorder.start()
            limit = setTimeout(onEnded, 30000)
          }
          finish('on')
        } catch {
          stopTracks(s); closeContext(ctx)
          if (mine === gen) { cancel = null; close() }
          finish('refused')
        }
      })()
      return pending
    },
    on: () => live,
    level(t: number) {
      if (!live || t < 0) return 0
      const last = samples[samples.length - 1]
      if (!last || t > last.t) {
        const v = read()
        if (last && voiced < VOICE_MS) {
          voiced = v >= VOICE ? voiced + Math.min(50, t - last.t) : Math.max(0, voiced - (t - last.t) / 2)
          if (voiced >= VOICE_MS) spoke(true)
        }
        samples.push({ t, level: v })
        while (samples.length > 1 && samples[0].t < t - KEEP) samples.shift()
        return v
      }
      for (let i = samples.length - 1; i >= 0; i--) if (samples[i].t <= t) return samples[i].level
      return 0
    },
    close,
  }
}
