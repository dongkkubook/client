import { cloudStepOf } from './data/clouds'
import { TALES, tellOf, type Telling } from './data/live'

export function lineUrl(id: string, now: Telling | null) {
  if (!now || now.scene.status !== 'ready') return
  if (cloudStepOf(id) !== 'play' && !TALES.some(t => id === t.start || id === tellOf(t.question))) return
  const { narration, lines } = now.scene
  if (!narration || narration.status === 'failed') return
  // 이전 장면 전체 파일은 한 줄일 때만 줄별 파일과 같다.
  return narration.line_urls?.[now.page] || (lines.length === 1 ? narration.url : null)
}

export function createNarration(next: () => void) {
  let active: HTMLAudioElement | undefined
  let held = false
  function stop() {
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
  return {
    stop,
    start(url: string) {
      stop()
      const audio = active = new Audio(url)
      audio.onended = () => {
        if (active !== audio || held) return
        stop()
        next()
      }
      audio.onerror = () => { if (active === audio) stop() }
      if (!held) void play(audio)
    },
    hold(on: boolean) {
      if (held === on) return
      held = on
      if (!active) return
      if (on) active.pause()
      else void play(active)
    },
  }
}
