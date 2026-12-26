import type { ReactNode } from 'react'
import './waitingPlay.css'

export interface WaitingPlayState {
  turnKey: string
  paused: boolean
  muted: boolean
  progress: number | null
  /** 상위에서 사용 승인을 확인한 표시용 그림 */
  mascotSrc?: string
}

type FrameProps = Pick<WaitingPlayState, 'paused' | 'progress' | 'mascotSrc'> & {
  hint: string
  children: ReactNode
}

export function WaitingPlayFrame({ paused, progress, mascotSrc, hint, children }: FrameProps) {
  const fill = progress !== null && Number.isFinite(progress)
    ? Math.min(0.95, Math.max(0, progress))
    : null

  return (
    <section className="waiting-play" aria-label="기다리는 동안 놀이" data-paused={paused}>
      <header className="waiting-play-header">
        <span className="waiting-play-mascot" aria-hidden="true">
          🐰
          {mascotSrc && <img key={mascotSrc} src={mascotSrc} alt="" onError={(event) => { event.currentTarget.hidden = true }} />}
        </span>
        <p role="status">조금만 기다려요!</p>
        <div className="waiting-play-gauge" aria-hidden="true">
          <div className={fill === null ? 'waiting-play-paper' : 'waiting-play-fill'}
            style={fill === null ? undefined : { width: `${fill * 100}%` }} />
        </div>
      </header>
      {children}
      <p className="waiting-play-hint"><span aria-hidden="true">👆</span> {hint}</p>
    </section>
  )
}
