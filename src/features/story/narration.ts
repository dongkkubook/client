import { createTimers } from '../../screen-player/timers'
import { sceneNews } from '../../api/sceneNews'
import { storyClient, type Scene } from '../../api/storyClient'
import { pageOf, READ } from '../../figma/pages'
import { cloudStepOf } from './cloudScreens'
import { TALES, tellOf, type Telling } from './live'

/** 읽어 줄 장면과, 그 장면의 몇째 글인지 */
type Line = Pick<Telling, 'scene' | 'page'>

const START_MS = 3000
export const LIMIT_MS = 15000

type FirstLine = {
  audio?: HTMLAudioElement
  playable?: string
  alternate?: string
  detach?: () => void
  deadline: number
  speech?: SpeechSynthesisUtterance
  text: string
}
const prepared = new WeakMap<Scene, FirstLine>()

function deviceVoice(text: string) {
  try {
    if (!window.speechSynthesis?.speak || !window.SpeechSynthesisUtterance) return
    const voices = speechSynthesis.getVoices?.() ?? []
    const korean = voices.find(voice => /^ko(-|$)/i.test(voice.lang))
    if (voices.length && !korean) return
    const line = new SpeechSynthesisUtterance(text)
    line.lang = 'ko-KR'
    if (korean) line.voice = korean
    return line
  } catch {
    return
  }
}

function release(audio: HTMLAudioElement) {
  audio.onplaying = audio.onended = audio.onerror = null
  audio.pause()
  audio.removeAttribute('src')
  audio.load()
}

async function load(url: string, signal: AbortSignal, deadline: number) {
  signal.throwIfAborted()
  if (performance.now() >= deadline) return
  const audio = new Audio()
  const playable = await new Promise<boolean>((resolve) => {
    const end = (ok: boolean) => {
      clearTimeout(timer)
      signal.removeEventListener('abort', fail)
      audio.oncanplay = audio.onerror = null
      resolve(ok)
    }
    const fail = () => end(false)
    const timer = setTimeout(fail, deadline - performance.now())
    signal.addEventListener('abort', fail, { once: true })
    audio.oncanplay = () => end(performance.now() < deadline)
    audio.onerror = fail
    audio.preload = 'auto'
    audio.src = url
  })
  if (playable && !signal.aborted) return audio
  release(audio)
  signal.throwIfAborted()
}

/** 서버는 줄마다 선택 음성이 없거나 실패하면 기본 성우를 준다. 전체 파일도 한 줄일 때만 같은 대사다. */
export async function prepareFirstLine(scene: Scene, signal: AbortSignal, deadline: number) {
  signal.throwIfAborted()
  const url = lineUrl(scene, 0)
  const whole = wholeUrl(scene)
  const first: FirstLine = { deadline, text: scene.lines[0], speech: deviceVoice(scene.lines[0]) }
  if (url) first.audio = await load(url, signal, deadline)
  if (whole && whole !== url) {
    if (first.audio) first.alternate = whole
    else first.audio = await load(whole, signal, deadline)
  }
  if (first.audio) first.playable = first.audio.src
  const discard = () => {
    if (first.audio) release(first.audio)
    if (prepared.get(scene) === first) prepared.delete(scene)
  }
  if (signal.aborted) {
    discard()
    signal.throwIfAborted()
  }
  signal.addEventListener('abort', discard, { once: true })
  first.detach = () => signal.removeEventListener('abort', discard)
  const previous = prepared.get(scene)
  previous?.detach?.()
  if (previous?.audio) release(previous.audio)
  prepared.set(scene, first)
}

const wholeUrl = ({ narration, lines }: Scene) =>
  lines.length === 1 && narration?.status === 'ready' ? narration.url : null
const lineUrl = (scene: Scene, page: number) => scene.narration?.line_urls?.[page] || wholeUrl(scene)

/** 구름에서 준비한 첫 줄. 책은 이야기의 장면을 그대로 쓸 때도 제 낭독으로 읽는다 */
const firstOf = (id: string, { scene, page }: Line) => (pageOf(id) < 0 && !page ? prepared.get(scene) : undefined)

/** 준비한 첫 줄은 발화 오류로 자막으로 바뀌어도 진행을 계속 맡는다. */
export function lineSource(id: string, now: Line | null) {
  if (!now || now.scene.status !== 'ready') return
  if (pageOf(id) < 0 && cloudStepOf(id) !== 'play' && !TALES.some(t => id === t.start || id === tellOf(t.question))) return
  if (firstOf(id, now)) return { url: null }
  const { narration } = now.scene
  if (!narration) return
  const url = lineUrl(now.scene, now.page)
  if (url) return { url }
  if (narration.status === 'generating') return { url: null }
}

export function createNarration(next: () => void) {
  let active: HTMLAudioElement | undefined
  let current: FirstLine | undefined
  let attempt = 0
  let waitingForAudio = false
  let held = false
  let inBook = false
  let cancel: (() => void) | undefined
  let resume: (() => void) | undefined
  let speech: SpeechSynthesisUtterance | undefined
  const captions = createTimers()
  const starting = createTimers()
  function stop() {
    current = undefined
    waitingForAudio = false
    cancel?.()
    cancel = resume = undefined
    captions.clear()
    starting.clear()
    if (speech) {
      speech.onstart = speech.onend = speech.onerror = null
      speech = undefined
      speechSynthesis.cancel()
      if (held) speechSynthesis.resume()
    }
    const audio = active
    active = undefined
    if (audio) release(audio)
  }

  function speak(line?: SpeechSynthesisUtterance) {
    if (!line) return captions.after(READ * 1000, next)
    if (held) {
      resume = () => speak(line)
      return
    }
    speech = line
    const finish = (ok: boolean, cancelPending = false) => {
      if (speech !== line) return
      speech = undefined
      starting.clear()
      line.onstart = line.onend = line.onerror = null
      if (cancelPending) speechSynthesis.cancel()
      if (held) speechSynthesis.resume()
      if (!ok) captions.after(READ * 1000, next)
      else if (held) resume = next
      else next()
    }
    // 시작만 감시한다. 시작한 낭독은 길이에 관계없이 실제 종료까지 기다린다.
    starting.after(START_MS, () => finish(false, true))
    line.onstart = () => { if (speech === line) starting.clear() }
    line.onend = () => finish(true)
    line.onerror = () => finish(false)
    try {
      speechSynthesis.speak(line)
    } catch {
      finish(false)
    }
  }

  function speakFirst(first: FirstLine) {
    const line = first.speech ?? deviceVoice(first.text)
    first.speech = undefined
    speak(line)
  }

  function fallback(first: FirstLine) {
    const url = first.alternate
    if (!url) return speakFirst(first)
    const controller = new AbortController()
    cancel = () => controller.abort()
    void load(url, controller.signal, first.deadline).then(audio => {
      if (controller.signal.aborted) {
        if (audio) release(audio)
        return
      }
      first.alternate = undefined
      if (audio) start(url, first, audio)
      else speakFirst(first)
    }, () => {
      if (!controller.signal.aborted) speakFirst(first)
    })
  }

  /** 소리를 내지 못했다. 이야기는 말풍선으로 진행하고, 책은 말풍선이 다시 듣기라 소리가 없는 줄처럼 넘어간다 */
  function fail() {
    stop()
    if (inBook) captions.after(READ * 1000, next)
  }
  /** 책의 소리가 오류도 없이 멈춰 있으면(먹통인 인터넷) 소리가 없는 줄처럼 넘어간다 */
  function watch(audio: HTMLAudioElement, from = 0) {
    captions.after(READ * 1000, () => {
      if (audio.currentTime > from) return watch(audio, audio.currentTime)
      stop()
      next()
    })
  }
  function failed(audio: HTMLAudioElement) {
    if (active !== audio) return
    const first = current
    if (!first) return fail()
    starting.clear()
    active = undefined
    release(audio)
    first.playable = undefined
    fallback(first)
  }
  async function play(audio: HTMLAudioElement) {
    // 시작 전에 멈췄다면 기존 타이머가 남은 시간부터 이어진다.
    if (current && !waitingForAudio) {
      waitingForAudio = true
      starting.after(LIMIT_MS, () => failed(audio))
    }
    const mine = ++attempt
    const started = () => {
      if (active !== audio || mine !== attempt) return
      waitingForAudio = false
      starting.clear()
    }
    audio.onplaying = started
    try {
      await audio.play()
      started()
    } catch {
      if (!held && mine === attempt) failed(audio)
    }
  }
  function start(url: string, first?: FirstLine, loaded?: HTMLAudioElement) {
    stop()
    current = first
    const audio = active = loaded ?? new Audio(url)
    if (first) first.playable = audio.src
    audio.onended = () => {
      if (active !== audio) return
      stop()
      if (held) resume = next
      else next()
    }
    audio.onerror = () => failed(audio)
    if (inBook) watch(audio)
    if (!held) void play(audio)
  }

  function read(id: string, now: Line | null) {
    const source = lineSource(id, now)
    const first = source && now && firstOf(id, now)
    if (first && first === current) return
    stop()
    inBook = pageOf(id) >= 0
    if (!now || !source) return
    if (first) {
      current = first
      first.detach?.()
      first.detach = undefined
      const audio = first.audio
      first.audio = undefined
      if (first.playable) return start(first.playable, first, audio)
      return fallback(first)
    }
    if (source.url) return start(source.url)

    const controller = new AbortController()
    const { signal } = controller
    const deadline = setTimeout(fail, LIMIT_MS)
    cancel = () => {
      clearTimeout(deadline)
      controller.abort()
    }
    const telling = now
    // 앞 글을 듣는 사이에 준비됐으면 바로 읽는다
    const later = () => sceneNews.next(telling.scene.id, signal).then(refresh, () => {})
    void later()
    async function refresh() {
      const { scene } = telling
      try {
        const fresh = await storyClient.scene(scene.id, signal)
        if (signal.aborted) return
        if (fresh.id !== scene.id || fresh.status !== 'ready') return fail()
        // liveStory의 장면 참조는 유지하고 다음 줄도 새 파일을 쓰게 한다.
        scene.narration = fresh.narration
        const line = lineSource(id, telling)
        if (!line) return fail()
        if (line.url) return start(line.url)
      } catch {
        if (signal.aborted) return
      }
      void later()
    }
  }

  return {
    stop,
    read,
    hold(on: boolean) {
      if (held === on) return
      held = on
      captions.hold(on)
      starting.hold(on)
      if (speech) {
        if (on) speechSynthesis.pause()
        else speechSynthesis.resume()
      }
      if (active) {
        if (on) {
          attempt++
          active.pause()
        }
        else void play(active)
      }
      if (!on && resume) {
        const run = resume
        resume = undefined
        run()
      }
    },
  }
}
