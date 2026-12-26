import { useLayoutEffect, useRef, useState, type PointerEvent } from 'react'
import { WaitingPlayFrame, type WaitingPlayState } from './WaitingPlayFrame'

const PIECES = ['star', 'paper', 'star', 'star', 'star', 'paper'] as const
const RESPAWN_MS = 500

interface StarsProps extends WaitingPlayState {
  /** 상위에서 사용 승인을 확인한 놀이 전용 효과음 */
  popSoundSrc?: string
}

export function acceptsContact(active: number | null, contact: Pick<PointerEvent, 'button' | 'isPrimary'>, paused: boolean) {
  return !paused && active === null && contact.button === 0 && contact.isPrimary
}

function usePopSound(paused: boolean, muted: boolean, src?: string) {
  const audio = useRef<HTMLAudioElement | null>(null)
  useLayoutEffect(() => () => {
    const player = audio.current
    audio.current = null
    if (!player) return
    player.pause()
    player.removeAttribute('src')
    player.load()
  }, [paused, muted, src])

  return () => {
    if (paused || muted || !src) return
    const player = audio.current ??= new Audio(src)
    player.currentTime = 0
    void player.play().catch(() => {})
  }
}

type PieceProps = { kind: typeof PIECES[number]; paused: boolean; playSound: () => void }

function Piece({ kind, paused, playSound }: PieceProps) {
  const [round, setRound] = useState(0)
  const locked = useRef(false)
  const popped = round % 2 === 1

  useLayoutEffect(() => {
    if (paused || !popped) return
    const timer = window.setTimeout(() => {
      locked.current = false
      setRound(round + 1)
    }, RESPAWN_MS)
    return () => window.clearTimeout(timer)
  }, [paused, popped, round])

  const pop = () => {
    if (paused || popped || locked.current) return
    locked.current = true
    setRound(round + 1)
    playSound()
  }

  return (
    <button type="button" className="waiting-play-piece" aria-label={kind === 'star' ? '별' : '색종이'}
      aria-disabled={popped || paused} tabIndex={popped || paused ? -1 : 0}
      data-kind={kind} data-color={Math.floor(round / 2) % 2} data-popped={popped}
      onPointerDown={pop} onClick={(event) => { if (event.detail === 0) pop() }}>
      <span aria-hidden="true" />
    </button>
  )
}

export function Stars(props: StarsProps) {
  return <StarsRound key={props.turnKey} {...props} />
}

function StarsRound({ paused, muted, progress, mascotSrc, popSoundSrc }: StarsProps) {
  const area = useRef<HTMLDivElement>(null)
  const active = useRef<number | null>(null)
  const playSound = usePopSound(paused, muted, popSoundSrc)

  useLayoutEffect(() => {
    const surface = area.current
    return () => {
      const id = active.current
      active.current = null
      if (id !== null && surface?.hasPointerCapture?.(id)) surface.releasePointerCapture(id)
    }
  }, [paused])

  const begin = (event: PointerEvent<HTMLDivElement>) => {
    if (!acceptsContact(active.current, event, paused)) {
      event.stopPropagation()
      return
    }
    active.current = event.pointerId
    // 화면 배율이 적용된 DOM 히트 영역을 사용하고, 영역 밖에서 손을 떼도 받는다.
    event.currentTarget.setPointerCapture?.(event.pointerId)
  }

  const end = (event: PointerEvent<HTMLDivElement>) => {
    if (active.current === event.pointerId) active.current = null
  }

  return (
    <WaitingPlayFrame paused={paused} progress={progress} mascotSrc={mascotSrc} hint="반짝이는 별을 톡톡 눌러 볼까?">
      <div ref={area} className="waiting-play-stars" onPointerDownCapture={begin}
        onPointerUp={end} onPointerCancel={end} onLostPointerCapture={end}>
        {PIECES.map((kind, slot) => <Piece key={slot} kind={kind} paused={paused} playSound={playSound} />)}
      </div>
    </WaitingPlayFrame>
  )
}
