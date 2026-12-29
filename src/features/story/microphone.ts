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

/** 아이가 말을 시작하고 마치는 때를 듣는 귀 */
export type Ears = {
  /** 말로 세는 크기(0~1). 이보다 작으면 조용한 것이다 */
  voice: number
  /** 이만큼(초) 이어져야 말을 시작한 것으로 본다. 톡톡 두드리는 소리는 세지 않는다 */
  start: number
  /** 말한 뒤 이만큼(초) 조용하면 다 말한 것으로 본다. 다시 말하면 처음부터 센다 */
  done: number
  /** 마이크를 켤 때 false, 말을 시작하면 true로 부른다 */
  spoke(heard: boolean): void
  hushed(): void
}

const stopTracks = (s: MediaStream | null) => { for (const track of s?.getTracks() ?? []) track.stop() }
const closeContext = (ctx: AudioContext | null) => { try { void Promise.resolve(ctx?.close()).catch(() => {}) } catch { /* 이미 닫힘 */ } }

export function createMicrophone(record?: () => boolean, ears?: Ears) {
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
  /** 이어진 말과, 말한 뒤 이어진 조용함(ms) */
  let voiced = 0
  let hush = 0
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

  const hark = ({ voice, start, done, spoke, hushed }: Ears, level: number, ms: number) => {
    const loud = level >= voice
    if (voiced < start * 1000) {
      voiced = loud ? voiced + ms : Math.max(0, voiced - ms / 2)
      if (voiced >= start * 1000) spoke(true)
    } else if (hush < done * 1000) {
      hush = loud ? 0 : hush + ms
      if (hush >= done * 1000) hushed()
    }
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
      voiced = hush = 0
      ears?.spoke(false)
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
        samples.push({ t, level: v })
        while (samples.length > 1 && samples[0].t < t - KEEP) samples.shift()
        if (ears && last) hark(ears, v, Math.min(50, t - last.t))
        return v
      }
      for (let i = samples.length - 1; i >= 0; i--) if (samples[i].t <= t) return samples[i].level
      return 0
    },
    close,
  }
}
