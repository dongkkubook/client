import { storyClient } from '../../api/storyClient'
import { cloudStepOf } from './cloudScreens'
import { pageOf } from '../../figma/pages'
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
  function stop() {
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
  async function play(audio: HTMLAudioElement) {
    try {
      await audio.play()
    } catch {
      // 자동 재생이 차단되면 말풍선으로 진행한다.
      if (active === audio && !held) stop()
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
    audio.onerror = () => { if (active === audio) stop() }
    if (!held) void play(audio)
  }

  function read(id: string, now: Line | null) {
    stop()
    const source = lineSource(id, now)
    if (!source || !now) return
    if (source.url) return start(source.url)

    const controller = new AbortController()
    const { signal } = controller
    const deadline = setTimeout(stop, LIMIT_MS)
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
        if (fresh.id !== scene.id || fresh.status !== 'ready') return stop()
        // liveStory의 장면 참조는 유지하고 다음 줄도 새 파일을 쓰게 한다.
        scene.narration = fresh.narration
        const line = lineSource(id, current)
        if (!line) return stop()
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
      if (!active) return
      if (on) active.pause()
      else void play(active)
    },
  }
}
