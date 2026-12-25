import { useSyncExternalStore } from 'react'

const PORTRAIT_QUERY = '(orientation: portrait)'
const readServerPortrait = () => false
const readPortrait = () => typeof window !== 'undefined' && (Boolean(window.matchMedia?.(PORTRAIT_QUERY)?.matches) || window.innerHeight >= window.innerWidth)
const subscribePortrait = (onChange: () => void) => {
  if (typeof window === 'undefined') return () => {}
  const media = window.matchMedia?.(PORTRAIT_QUERY)
  media?.addEventListener?.('change', onChange)
  window.addEventListener('resize', onChange)
  window.addEventListener('orientationchange', onChange)
  return () => { media?.removeEventListener?.('change', onChange); window.removeEventListener('resize', onChange); window.removeEventListener('orientationchange', onChange) }
}

/** 현재 뷰포트가 세로(portrait) 방향인지 반응형으로 반환한다. */
export const useIsPortrait = (): boolean => useSyncExternalStore(subscribePortrait, readPortrait, readServerPortrait)
