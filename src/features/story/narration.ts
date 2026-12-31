import { storyClient } from '../../api/storyClient'
import { cloudStepOf } from './cloudScreens'
import { pageOf, READ } from '../../figma/pages'
import { createTimers } from '../../screen-player/timers'
import { TALES, tellOf, type Telling } from './live'

/** 읽어 줄 장면과, 그 장면의 몇째 글인지 */
type Line = Pick<Telling, 'scene' | 'page'>

const POLL_MS = 1000
const LIMIT_MS = 15000

/** 파일이 있거나 현재 줄을 만드는 중이면 화면 타이머 대신 낭독이 진행을 맡는다. */
export function lineSource(id: string, now: Line | null) {
  if (!now || now.scene.status !== 'ready') return
  if (pageOf(id) < 0 && cloudStepOf(id) !== 'play' && !TALES.some(t => id === t.start || id === tellOf(t.question))) return
  const { narration, lines } = now.scene
  if (!narration) return
  // 이전 장면 전체 파일은 한 줄일 때만 줄별 파일과 같다.
  const url = narration.line_urls?.[now.page] || (lines.length === 1 && narration.status === 'ready' ? narration.url : null)
  if (url) return { url }
  if (narration.status === 'generating') return { url: null }
}

export function createNarration(next: () => void) {
  let active: HTMLAudioElement | undefined
  let held = false
  let cancel: (() => void) | undefined
  let inBook = false
  const timers = createTimers()
  function stop() {
    timers.clear()
    cancel?.()
    cancel = undefined
    const audio = active
    active = undefined
    if (!audio) return
    audio.onended = audio.onerror = null
    audio.pause()
    audio.removeAttribute('src')
    audio.load()
  }
  /** 소리를 내지 못했다. 이야기는 말풍선으로 진행하고, 책은 말풍선이 다시 듣기라 소리가 없는 줄처럼 넘어간다 */
  function fail() {
    stop()
    if (inBook) timers.after(READ * 1000, next)
  }
  /** 책의 소리가 오류도 없이 멈춰 있으면(먹통인 인터넷) 소리가 없는 줄처럼 넘어간다 */
  function watch(audio: HTMLAudioElement, from = 0) {
    timers.after(READ * 1000, () => {
      if (audio.currentTime > from) return watch(audio, audio.currentTime)
      stop()
      next()
    })
  }
  async function play(audio: HTMLAudioElement) {
    try {
      await audio.play()
    } catch {
      // 자동 재생이 차단됐다
      if (active === audio && !held) fail()
    }
  }
  function start(url: string) {
    stop()
    const audio = active = new Audio(url)
    audio.onended = () => {
      if (active !== audio || held) return
      stop()
      next()
    }
    audio.onerror = () => { if (active === audio) fail() }
    if (inBook) watch(audio)
    if (!held) void play(audio)
  }

  function read(id: string, now: Line | null) {
    stop()
    inBook = pageOf(id) >= 0
    const source = lineSource(id, now)
    if (!source || !now) return
    if (source.url) return start(source.url)

    const controller = new AbortController()
    const { signal } = controller
    const deadline = setTimeout(fail, LIMIT_MS)
    let timer = setTimeout(refresh, POLL_MS)
    cancel = () => {
      clearTimeout(deadline)
      clearTimeout(timer)
      controller.abort()
    }
    const current = now
    async function refresh() {
      const { scene } = current
      try {
        const fresh = await storyClient.scene(scene.id, signal)
        if (signal.aborted) return
        if (fresh.id !== scene.id || fresh.status !== 'ready') return fail()
        // liveStory의 장면 참조는 유지하고 다음 줄도 새 파일을 쓰게 한다.
        scene.narration = fresh.narration
        const line = lineSource(id, current)
        if (!line) return fail()
        if (line.url) return start(line.url)
      } catch {
        if (signal.aborted) return
      }
      timer = setTimeout(refresh, POLL_MS)
    }
  }

  return {
    stop,
    read,
    hold(on: boolean) {
      if (held === on) return
      held = on
      timers.hold(on)
      if (!active) return
      if (on) active.pause()
      else void play(active)
    },
  }
}
