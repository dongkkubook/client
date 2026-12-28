import { useEffect, useLayoutEffect, useRef } from 'react'

type GuideStatus = 'fresh' | 'blocked' | 'failed' | 'finished'

/** The caller supplies a cleared audio URL and mounts one guide per wait. */
export function useStarConfettiGuide(url: string | undefined, enabled: boolean) {
  const source = useRef(url)
  const status = useRef<GuideStatus>('fresh')
  const autoplay = useRef<(() => void) | undefined>(undefined)
  const retry = useRef<(() => void) | undefined>(undefined)

  useLayoutEffect(() => {
    if (source.current !== url) {
      source.current = url
      // A replacement can recover an unplayed guide, but can't replay a spent one.
      if (status.current !== 'finished') status.current = 'fresh'
    }
    if (!enabled || !url || status.current === 'finished' || status.current === 'failed') return

    const audio = new Audio(url)
    let active = true
    let attempting = false
    const finish = () => { status.current = 'finished' }
    audio.addEventListener('playing', finish)

    const play = (fromGesture: boolean) => {
      if (!active || attempting || status.current !== (fromGesture ? 'blocked' : 'fresh')) return
      attempting = true
      // The gesture attempt is spent even if that attempt is later cancelled.
      if (fromGesture) finish()
      void audio.play().then(
        () => { if (active) finish() },
        (error: unknown) => {
          if (!active || status.current === 'finished') return
          status.current = error instanceof DOMException && error.name === 'NotAllowedError'
            ? 'blocked'
            : 'failed'
        },
      ).finally(() => { attempting = false })
    }

    autoplay.current = () => play(false)
    retry.current = () => play(true)
    return () => {
      active = false
      retry.current = undefined
      autoplay.current = undefined
      audio.removeEventListener('playing', finish)
      audio.pause()
      audio.removeAttribute('src')
      audio.load()
    }
  }, [enabled, url])

  useEffect(() => {
    // The passive effect defers autoplay until after StrictMode has replayed setup.
    const scheduled = window.setTimeout(() => autoplay.current?.(), 0)
    return () => window.clearTimeout(scheduled)
  }, [enabled, url])

  return retry
}
