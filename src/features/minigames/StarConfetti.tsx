import { useCallback, useLayoutEffect, useEffect, useRef, useState, type CSSProperties, type PointerEvent } from 'react'
import { PaperShell, PaperSpeechBubble, useIsPortrait } from '../../components/paper'
import { useStarConfettiGuide } from './useStarConfettiGuide'
import './starConfetti.css'

const art = (name: string) => `/assets/minigames/w14/${name}.webp`
const layer = (name: string) => `/assets/kid/layers/${name}.webp`
const targets = [
  'star-gold', 'paper-red', 'star-blue', 'paper-blue', 'star-orange', 'paper-red',
  'paper-blue', 'star-orange', 'paper-red', 'star-blue', 'paper-blue', 'star-gold',
] as const
const columns = 6
const hintTargets = [targets.length - 1, 3]
const sparkles = [[54, 47, 31], [80, 32, 16], [796, 174, 24], [1144, 285, 30], [1165, 310, 16]]

export interface StarConfettiProps {
  /** Observed preparation ratio from 0 to 1, or null while unknown. */
  progress?: number | null
  /** URL of the approved narration for this prompt, when available. */
  guideAudioUrl?: string
  /** Change with the parent wait task to reset play and narration. */
  runId?: string
  music: boolean
  paused?: boolean
  onHome: () => void
  onToggleMusic: () => void
}

function Preparation({ progress, stopped }: Pick<StarConfettiProps, 'progress'> & { stopped: boolean }) {
  // The last part of the paper strip stays empty while the wait is mounted.
  const percent = progress != null && !Number.isNaN(progress)
    ? Math.min(1, Math.max(0, progress)) * 100
    : undefined
  const fill = Math.min(90, percent ?? 0)

  return (
    <div className="absolute left-[330px] top-[50px] h-[72px] w-[534px]" role="progressbar"
      aria-label="장면 준비 진행" aria-valuenow={percent}
      aria-valuetext={percent === 100 ? '준비 진행률 100%, 장면 공개 대기 중' : undefined}>
      <img alt="" src={layer('p2653f9ef9f')} className="absolute left-[5px] top-[5px] h-[66px] w-[532px]" />
      <img alt="" src={layer('pe0373d9bda')} className="absolute left-[5px] top-px h-[66px] w-[532px]" />
      <img alt="" src={layer('p3eac4d112f')} className="absolute left-[18px] top-[6px] h-[56px] w-[506px]" />
      <img alt="" src={layer('p9aa072a1a9')} className="absolute left-[64px] top-[24px] h-[24px] w-[414px]" />
      {percent === undefined ? (
        <img alt="" src={layer('pcd15b1a6b2')} className="w14-indeterminate absolute left-[67px] top-[28px] h-[17px] w-[407px]"
          style={{ animationPlayState: stopped ? 'paused' : 'running' }} />
      ) : <>
        <img alt="" src={layer('pcd15b1a6b2')} className="absolute left-[67px] top-[28px] h-[17px] w-[407px]"
          style={{ clipPath: `inset(0 ${100 - fill}% 0 0)` }} />
        <span className="absolute top-[10px] block h-[47px] w-[46px]" style={{ left: 48 + 4.07 * fill }}>
          <img alt="" src={layer('pfa5ed93d35')} className="absolute top-[3px] h-[44px] w-[46px]" />
          <img alt="" src={layer('p576e57fdb9')} className="absolute h-[44px] w-[46px]" />
          <img alt="" src={layer('pbce100f276')} className="absolute left-[3px] top-[3px] h-[39px] w-[40px]" />
          <img alt="" src={layer('pb49db2771c')} className="absolute left-[4px] top-[4px] h-[37px] w-[38px]" />
        </span>
      </>}
    </div>
  )
}

const burstPieces = {
  star: [
    ['triangle-yellow', -100, -85, 61, 61, 174], ['triangle-blue', 4, -112, 77, 76],
    ['square-cream', 48, -35, 56, 56], ['triangle-green', -83, 23, 56, 58, 102],
    ['sparkle', -30, -55, 82, 82], ['sparkle', -100, -18, 48, 48],
    ['ray-yellow', 23, 4, 38, 19], ['ray-cream', 18, 31, 22, 27],
    ['ray-cream', -14, 29, 16, 25, 44], ['ray-yellow', -65, 12, 36, 18, -46],
    ['ray-cream', -59, -15, 16, 22, -52], ['ray-cream', -40, -58, 22, 27],
    ['ray-yellow', -15, -53, 39, 16, -66], ['ray-cream', 27, -46, 20, 24, 91],
    ['sparkle', 35, -69, 30, 30], ['sparkle', 47, 16, 32, 32],
  ],
  paper: [
    ['triangle-blue', -99, -75, 72, 72, 62], ['triangle-yellow', -50, -111, 64, 64],
    ['square-red', 20, -91, 70, 72], ['triangle-blue', 55, -19, 56, 56, 108],
    ['triangle-green', -102, 2, 56, 58], ['square-red', -21, 41, 62, 62, 22],
    ['flip', -57, -57, 114, 114, 18],
    ['triangle-blue', -74, 36, 38, 38, 62], ['triangle-blue', 46, 5, 38, 38, 108],
  ],
} as const

type Target = typeof targets[number]
const nextColor: Record<Target, Target> = {
  'star-gold': 'star-blue', 'star-blue': 'star-orange', 'star-orange': 'star-gold',
  'paper-red': 'paper-blue', 'paper-blue': 'paper-red',
}

type Wait = { remaining: number; cancel?: () => void }

function useRespawns(stopped: boolean) {
  const [slots, setSlots] = useState(() => targets.map(name => ({ name, waiting: false, played: false })))
  const waits = useRef(new Map<number, Wait>())

  const schedule = useCallback((index: number, wait: Wait) => {
    const deadline = performance.now() + wait.remaining
    const timer = window.setTimeout(() => {
      if (wait.cancel !== cancel) return
      waits.current.delete(index)
      setSlots(previous => previous.map((slot, i) => i === index
        ? { ...slot, name: nextColor[slot.name], waiting: false }
        : slot))
    }, wait.remaining)
    function cancel() {
      window.clearTimeout(timer)
      wait.remaining = Math.max(0, deadline - performance.now())
      wait.cancel = undefined
    }
    wait.cancel = cancel
  }, [])

  useLayoutEffect(() => {
    if (stopped) return
    const pending = waits.current
    pending.forEach((wait, index) => schedule(index, wait))
    return () => pending.forEach(wait => wait.cancel?.())
  }, [schedule, stopped])

  function start(index: number) {
    if (stopped || waits.current.has(index)) return false
    const wait = { remaining: 500 }
    waits.current.set(index, wait)
    schedule(index, wait)
    setSlots(previous => previous.map((slot, i) => i === index
      ? { ...slot, waiting: true, played: true }
      : slot))
    return true
  }

  return { slots, start }
}

function Burst({ name }: { name: Target }) {
  const kind = name.startsWith('star') ? 'star' : 'paper'
  return (
    <span aria-hidden="true" className={`w14-burst w14-${kind}`}>
      <span className="w14-glow" />
      {burstPieces[kind].map(([piece, x, y, width, height, angle], index) => {
        const style = {
          left: 90 + x, top: 90 + y, width, height, rotate: angle ? `${angle}deg` : undefined,
          '--x': `${-(x + width / 2) * 0.75}px`,
          '--y': `${-(y + height / 2) * 0.75}px`,
        } as CSSProperties
        const source = piece === 'sparkle' ? layer('shelf-sparkle') : art(piece === 'flip' ? name : piece)
        return <img key={index} className={piece === 'flip' ? 'w14-flip' : 'w14-fragment'} src={source} style={style} alt="" />
      })}
    </span>
  )
}

export function StarConfetti(props: StarConfettiProps) {
  return <StarConfettiRound key={props.runId} {...props} />
}

function StarConfettiRound({ progress, guideAudioUrl, music, paused = false, onHome, onToggleMusic }: StarConfettiProps) {
  const portrait = useIsPortrait()
  const [hidden, setHidden] = useState(document.hidden)
  const [hint, setHint] = useState<number>()
  const idle = useRef({ target: 0, remaining: 2000 })
  const contact = useRef<{ pointer: number; index: number; pen: boolean } | undefined>(undefined)
  const stopped = paused || portrait || hidden
  const { slots, start } = useRespawns(stopped)
  const played = slots.some(slot => slot.played)
  const retryGuide = useStarConfettiGuide(guideAudioUrl, music && !stopped)

  useEffect(() => {
    const sync = () => setHidden(document.hidden)
    document.addEventListener('visibilitychange', sync)
    return () => document.removeEventListener('visibilitychange', sync)
  }, [])

  useEffect(() => {
    if (stopped) contact.current = undefined
    setHint(undefined)
    if (stopped || played) return

    const timing = idle.current
    let hide: number
    let next: number
    let deadline = performance.now() + timing.remaining
    const show = () => {
      setHint(hintTargets[timing.target])
      timing.target = 1 - timing.target
      hide = window.setTimeout(() => setHint(undefined), 620)
      deadline = performance.now() + 4000
      next = window.setTimeout(show, 4000)
    }
    next = window.setTimeout(show, timing.remaining)
    return () => {
      timing.remaining = Math.max(0, deadline - performance.now())
      window.clearTimeout(hide)
      window.clearTimeout(next)
    }
  }, [stopped, played])

  const pop = (index: number) => {
    if (!start(index)) return
    retryGuide.current?.()
    setHint(undefined)
  }

  const release = (event: PointerEvent<HTMLButtonElement>, index: number) => {
    const touch = contact.current
    if (touch?.pointer !== event.pointerId) return
    contact.current = undefined
    if (touch.index !== index) return
    const { left, right, top, bottom } = event.currentTarget.getBoundingClientRect()
    if (event.clientX >= left && event.clientX <= right && event.clientY >= top && event.clientY <= bottom) pop(index)
  }

  const cancel = (event: PointerEvent<HTMLButtonElement>) => {
    if (contact.current?.pointer === event.pointerId) contact.current = undefined
  }

  return (
    <PaperShell>
      <section data-step="W-14" className="absolute inset-0 bg-white" inert={stopped}>
        <img alt="" src={layer('p09503bce7f')} className="pointer-events-none absolute inset-0" />
        <button type="button" aria-label="홈" onClick={onHome} className="absolute left-[34px] top-[26px] size-[123px] cursor-pointer">
          <img alt="" src={layer('p35b5988ce3')} />
        </button>
        <Preparation progress={progress} stopped={stopped} />
        <button type="button" aria-label="음악" aria-pressed={music} onClick={onToggleMusic}
          className="absolute left-[1058px] top-[42px] h-[96px] w-[90px] cursor-pointer">
          <img alt="" src={layer(music ? 'p15c236bfc0' : 'music-off')} className="pointer-events-none absolute -left-[3px] top-0 w-[96px] max-w-none" />
        </button>
        <div className="absolute inset-x-0 top-[146px] h-[476px] overflow-hidden">
          {sparkles.map(([x, y, size], index) => (
            <img key={x} alt="" src={layer('shelf-sparkle')} className={`pointer-events-none absolute -translate-1/2 ${hint === hintTargets[0] && (index === 3 || index === 4) ? 'w14-hint' : ''}`}
              style={{ left: x, top: y, width: size }} />
          ))}
          {slots.map(({ name, waiting, played: returned }, index) => (
            <div key={index} className="absolute grid size-[180px] -translate-1/2 place-items-center"
              style={{ left: 117 + (index % columns) * 192, top: index < columns ? 118 : 352 }}>
              {waiting ? (
                <Burst name={name} />
              ) : (
                <button type="button" aria-label={name.startsWith('star') ? '종이별 터뜨리기' : '색종이 터뜨리기'}
                  className={`w14-target ${hint === index ? 'w14-hint' : returned ? 'w14-return' : ''}`} onPointerDown={event => {
                    const pen = event.pointerType === 'pen'
                    if (!stopped && event.button === 0 && (pen || !contact.current?.pen)) {
                      contact.current = { pointer: event.pointerId, index, pen }
                    }
                  }}
                  onPointerUp={event => release(event, index)}
                  onPointerCancel={cancel} onLostPointerCapture={cancel} onPointerLeave={cancel}
                  onClick={event => { if (event.detail === 0) pop(index) }}>
                  <img src={art(name)} alt="" draggable={false}
                    style={{ rotate: name === 'paper-red' ? '11deg' : name === 'paper-blue' && index < columns ? '-23deg' : index === 0 ? '-10deg' : index === hintTargets[0] ? '9deg' : undefined }} />
                </button>
              )}
            </div>
          ))}
        </div>
        <div className="absolute bottom-[24px] left-[219px]">
          <PaperSpeechBubble lead="별이랑 색종이를" highlight="톡톡 터뜨려 봐요!" />
        </div>
      </section>
    </PaperShell>
  )
}
