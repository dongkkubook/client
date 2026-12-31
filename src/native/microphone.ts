export type Voice = {
  /** 그때(ms)의 소리 크기 0~1. 조금 지난 때도 물을 수 있다 */
  level(t: number): number
}

export type MicState = 'on' | 'refused' | 'closed'
export type Microphone = Voice & {
  /** lost는 저절로 꺼졌을 때 부른다. 녹음기를 다시 켜지 못해 꺼졌으면 broken이다 */
  open(lost: (broken?: boolean) => void): Promise<MicState>
  /** 말하는 중이 됐다. 녹음을 이어 가고, 이때부터 30초를 센다 */
  begin(): void
  on(): boolean
  close(): void
}

/** 소리 크기를 0~1로 바꾸는 기준(dB). 태블릿에서 다듬는다 */
const QUIET_DB = -55
const LOUD_DB = -20
/** 이만큼(ms) 지난 소리는 잊는다. 먼 막대가 늦게 따라오는 시간보다 길어야 한다 */
const KEEP = 800
/** 귀로 듣는 간격(ms). 화면이 바뀌거나 느려져도 이 간격으로 듣는다 */
const HEAR = 50
/** 말을 시작하기 전의 소리를 이만큼(ms)에서 두 배까지 녹음에 남긴다. 첫소리가 잘리지 않게 한다 */
const LEAD = 1000
/** 녹음 하나의 길이(ms). 서버가 30초를 넘으면 받지 않는다 */
const LIMIT = 29500

/** 아이가 말을 시작하고 마치는 때를 듣는 귀 */
export type Ears = {
  /** 마이크를 켜고 이만큼(초)은 말로 세지 않는다. 버튼을 누른 소리로 시작되지 않게 한다. 녹음에는 남는다 */
  settle: number
  /** 말로 세는 크기(0~1). 이보다 작으면 조용한 것이다 */
  voice: number
  /** 이만큼(초) 이어져야 말을 시작한 것으로 본다. 톡톡 두드리는 소리는 세지 않는다 */
  start: number
  /** 말한 뒤 이만큼(초) 조용하면 다 말한 것으로 본다. 다시 말하면 처음부터 센다 */
  done: number
  /** 한마디도 없이 이만큼(초) 지날 때마다 silent를 부른다 */
  quiet: number
  /** 앱이 말하는 중이다. 말하기 전이면 그 소리는 듣지도 녹음하지도 않는다 */
  deaf(): boolean
  /** 마이크를 켤 때 false, 말을 시작하면 true로 부른다 */
  spoke(heard: boolean): void
  /** 다 말했거나, 녹음이 가득 찼다 */
  hushed(): void
  silent(): void
}
/** 말을 듣는 기준 중 이야기의 말하기와 이름 말하기가 함께 쓰는 것. 태블릿에서 다듬는다. voice는 말로 세는 소리 크기(0~1), 나머지는 초 */
export const BASE_HEARING = {
  voice: 0.35,
  /** 마이크를 켠 뒤 이만큼은 말로 세지 않는다 */
  settle: 0.5,
  /** 이만큼 이어져야 말을 시작한 것이다 */
  start: 0.2,
}

/** 녹음과, 그것을 시작한 때 */
type Take = { recorder: MediaRecorder; from: number }

const stopTracks = (s: MediaStream | null) => { for (const track of s?.getTracks() ?? []) track.stop() }
const closeContext = (ctx: AudioContext | null) => { try { void Promise.resolve(ctx?.close()).catch(() => {}) } catch { /* 이미 닫힘 */ } }

export function createMicrophone(record?: () => boolean, ears?: Ears) {
  /** 녹음하고 있는 것. 말하기 전에는 둘까지 겹쳐 두고, 오래된 것부터 버린다 */
  let takes: Take[] = []
  let take: (() => Take) | null = null
  /** 아직 말하기 전이다 */
  let waiting = false
  let ear: ReturnType<typeof setInterval> | undefined
  let heardAt = 0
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
  /** 마이크를 켠 뒤와, 한마디도 없이 지난 시간(ms) */
  let settled = 0
  let idle = 0
  let full = () => {}
  let broke = () => {}
  let gen = 0

  const drop = (count = takes.length) => {
    for (const { recorder } of takes.splice(0, count)) if (recorder.state === 'recording') recorder.stop()
  }
  const close = () => {
    gen++
    clearTimeout(limit)
    clearInterval(ear)
    drop()
    take = null
    waiting = false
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

  /** 새로 녹음한다. 겹쳐 켜지 못하는 기기에서는 앞의 것을 끄고 켠다. 그래도 안 되면 마이크를 끄고 알린다 */
  const renew = () => {
    if (!take) return
    try {
      try { takes.push(take()) } catch {
        drop()
        takes.push(take())
      }
    } catch { broke() }
  }

  const begin = () => {
    // 말을 시작한 뒤 화면이 늦게 떴으면 조용함을 그때부터 다시 센다. 그 사이에 센 것으로는 넘어가지 않았다
    hush = 0
    if (!waiting) return
    waiting = false
    // 앞의 소리가 더 많이 남은 쪽을 쓴다
    if (!takes.length) renew()
    if (!takes.length) return
    for (const { recorder } of takes.splice(1)) recorder.stop()
    limit = setTimeout(() => full(), LIMIT - (performance.now() - takes[0].from))
  }

  const hark = ({ voice, start, done, quiet, spoke, hushed, silent }: Ears, level: number, ms: number) => {
    const loud = level >= voice
    if (voiced < start * 1000) {
      voiced = loud ? voiced + ms : Math.max(0, voiced - ms / 2)
      if (voiced >= start * 1000) {
        begin()
        if (live) spoke(true)
      } else if (!voiced && (idle += ms) >= quiet * 1000) {
        idle = 0
        silent()
      }
    } else if (hush < done * 1000) {
      hush = loud ? 0 : hush + ms
      if (hush >= done * 1000) hushed()
    }
  }

  const hear = () => {
    const now = performance.now()
    const ms = Math.min(HEAR * 2, now - heardAt)
    heardAt = now
    if (waiting && ears?.deaf()) {
      drop()
      settled = 0
      return
    }
    if (waiting && take && now - (takes.at(-1)?.from ?? -LEAD) >= LEAD) {
      drop(takes.length - 1)
      renew()
      if (!live) return
    }
    if (!ears || (waiting && (settled += ms) < ears.settle * 1000)) return
    hark(ears, read(), ms)
  }

  return {
    finish(): Promise<Blob> {
      const current = takes[0]?.recorder
      return new Promise((resolve, reject) => {
        if (!current || current.state !== 'recording') return reject(new Error('No recording'))
        const chunks: Blob[] = []
        current.ondataavailable = ({ data }) => chunks.push(data)
        current.onerror = reject
        current.onstop = () => resolve(new Blob(chunks, { type: current.mimeType }))
        close()
      })
    },
    open(lost: (broken?: boolean) => void): Promise<MicState> {
      if (pending) return pending
      samples = []
      voiced = hush = settled = idle = 0
      ears?.spoke(false)
      const media = typeof navigator === 'undefined' ? undefined : navigator.mediaDevices
      if (!media?.getUserMedia) return Promise.resolve('refused')
      const mine = ++gen
      let finish!: (state: MicState) => void
      pending = new Promise<MicState>((resolve) => { finish = resolve })
      cancel = () => finish('closed')
      void (async () => {
        try {
          const s = await media.getUserMedia({ audio: true })
          if (mine !== gen) return stopTracks(s)
          // 여기서부터는 기다리는 동안 닫아도 close가 바로 끈다
          stream = s
          const ctx = context = new AudioContext()
          const node = ctx.createAnalyser()
          // 스피커(destination)에는 잇지 않아 자기 소리가 울리지 않는다
          ctx.createMediaStreamSource(s).connect(node)
          if (ctx.state === 'suspended') await ctx.resume()
          if (mine !== gen) return
          analyser = node; buf = new Float32Array(node.fftSize)
          live = true; cancel = null
          const onEnded = () => { if (mine === gen) { close(); lost() } }
          for (const track of s.getTracks()) {
            track.addEventListener('ended', onEnded)
            unlisten.push(() => track.removeEventListener('ended', onEnded))
          }
          if (record?.()) {
            const mimeType = ['audio/webm;codecs=opus', 'audio/mp4', 'audio/ogg;codecs=opus'].find(type => MediaRecorder.isTypeSupported(type))
            if (!mimeType) throw new Error('Unsupported audio')
            take = () => {
              const recorder = new MediaRecorder(s, { mimeType })
              recorder.onerror = onEnded
              recorder.start()
              return { recorder, from: performance.now() }
            }
            takes = [take()]
          }
          full = () => { ears?.hushed(); onEnded() }
          broke = () => {
            close()
            // 화면이 바뀌는 중에도 불리므로, 다 바뀐 뒤에 알린다
            const at = gen
            setTimeout(() => { if (at === gen) lost(true) })
          }
          waiting = true
          heardAt = performance.now()
          ear = setInterval(hear, HEAR)
          finish('on')
        } catch {
          if (mine === gen) { cancel = null; close() }
          finish('refused')
        }
      })()
      return pending
    },
    begin,
    on: () => live,
    level(t: number) {
      if (!live || t < 0) return 0
      const last = samples[samples.length - 1]
      if (!last || t > last.t) {
        const v = read()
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
