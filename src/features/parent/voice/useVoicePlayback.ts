import { useCallback, useEffect, useRef, useState } from 'react'

export function useVoicePlayback() {
  const current = useRef<HTMLAudioElement | null>(null)
  const [playing, setPlaying] = useState<string | null>(null)
  const [failed, setFailed] = useState(false)

  const stop = useCallback(() => {
    const audio = current.current
    current.current = null
    if (audio) {
      audio.onended = audio.onerror = null
      audio.pause()
      audio.removeAttribute('src')
    }
    setPlaying(null)
    setFailed(false)
  }, [])

  useEffect(() => {
    function hide() { if (document.hidden) stop() }
    document.addEventListener('visibilitychange', hide)
    return () => {
      document.removeEventListener('visibilitychange', hide)
      stop()
    }
  }, [stop])

  function toggle(id: string, url: string | null) {
    stop()
    if (playing === id) return
    if (!url) return setFailed(true)
    const audio = new Audio(url)
    current.current = audio
    setPlaying(id)
    function fail() {
      if (current.current !== audio) return
      stop()
      setFailed(true)
    }
    audio.onended = () => { if (current.current === audio) stop() }
    audio.onerror = fail
    audio.play().catch(fail)
  }
  return { playing, failed, stop, toggle }
}
