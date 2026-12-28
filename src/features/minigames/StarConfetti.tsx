import { useEffect, useRef, useState, type CSSProperties, type PointerEvent } from 'react'
import { PaperShell, PaperSpeechBubble, useIsPortrait } from '../../components/paper'
import { useStarConfettiGuide } from './useStarConfettiGuide'
import './starConfetti.css'

const art = (name: string) => `/assets/minigames/w14/${name}`
const layer = (name: string) => `/assets/kid/layers/${name}.webp`
const targets = [
  'star-gold', 'paper-red', 'star-blue', 'paper-blue-top',
  'paper-blue', 'star-orange', 'paper-red', 'star-gold',
] as const
const artWidths = [187, 164, 189, 171, 173, 187, 164, 178]
const hintTargets = [7, 3]
const sparkles = [[92, 57, 34], [118, 39, 18], [828, 161, 26], [1108, 288, 34], [1132, 320, 18]]

export interface StarConfettiProps {
  progress?: number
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
  const percent = progress !== undefined && Number.isFinite(progress)
    ? Math.min(99, Math.max(0, progress))
    : undefined
  const fill = Math.min(90, percent ?? 0)

  return (
    <div className="absolute left-[330px] top-[50px] h-[72px] w-[534px]" role="progressbar"
      aria-label="장면 준비 진행" aria-valuenow={percent}>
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
    [-63, -63, 126, 126], [-100, -85, 70, 68], [4, -112, 77, 76], [48, -35, 56, 56],
    [-83, 23, 56, 58], [-30, -55, 82, 82], [-100, -18, 48, 48], [23, 4, 38, 19],
    [18, 31, 22, 27], [-14, 29, 14, 29], [-65, 12, 36, 24], [-59, -12, 30, 13],
    [-40, -58, 22, 27], [-2, -63, 14, 39], [27, -46, 26, 23], [35, -69, 30, 30],
    [47, 16, 32, 32],
  ],
  paper: [
    [-66, -58, 132, 116], [-99, -75, 72, 72], [-50, -111, 64, 64], [20, -91, 70, 72],
    [55, -19, 56, 56], [-102, 2, 56, 58], [-21, 41, 62, 62], [-57, -57, 114, 114],
    [-74, 36, 38, 38], [46, 5, 38, 38],
  ],
} as const

function Burst({ name, onEnd }: { name: typeof targets[number]; onEnd: () => void }) {
  const kind = name.startsWith('star') ? 'star' : 'paper'
  return (
    <span aria-hidden="true" className={`w14-burst w14-${kind}`}>
      {burstPieces[kind].map(([x, y, width, height], index) => {
        const style = {
          left: 90 + x,
          top: 90 + y,
          width,
          height,
          '--x': `${-(x + width / 2) * 0.75}px`,
          '--y': `${-(y + height / 2) * 0.75}px`,
        } as CSSProperties
        const className = index === 0 ? 'w14-glow'
          : kind === 'paper' && index === 7 ? 'w14-flip'
          : 'w14-fragment'
        const source = className === 'w14-flip' && name === 'paper-red' ? 'paper-red.png' : `${kind}-burst-${index}.png`
        return (
          <img key={index} className={className} src={art(source)}
            style={style} alt="" onAnimationEnd={index === 0 ? onEnd : undefined} />
        )
      })}
    </span>
  )
}

export function StarConfetti(props: StarConfettiProps) {
  return <StarConfettiRound key={JSON.stringify([props.runId, props.guideAudioUrl])} {...props} />
}

function StarConfettiRound({ progress, guideAudioUrl, music, paused = false, onHome, onToggleMusic }: StarConfettiProps) {
  const portrait = useIsPortrait()
  const [hidden, setHidden] = useState(document.hidden)
  const [spent, setSpent] = useState<ReadonlySet<number>>(() => new Set())
  const [bursts, setBursts] = useState<readonly number[]>([])
  const [hint, setHint] = useState<number>()
  const idle = useRef({ target: 0, remaining: 2000 })
  const contact = useRef<{ pointer: number; index: number } | undefined>(undefined)
  const stopped = paused || portrait || hidden
  const retryGuide = useStarConfettiGuide(guideAudioUrl, music && !stopped)

  useEffect(() => {
    const sync = () => setHidden(document.hidden)
    document.addEventListener('visibilitychange', sync)
    return () => document.removeEventListener('visibilitychange', sync)
  }, [])

  useEffect(() => {
    if (stopped) {
      contact.current = undefined
      setBursts([])
    }
    setHint(undefined)
    if (stopped || spent.size > 0) return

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
  }, [stopped, spent])

  const pop = (index: number) => {
    if (stopped || spent.has(index)) return
    retryGuide.current?.()
    setSpent(previous => new Set(previous).add(index))
    setBursts(previous => [...previous, index])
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
          <img alt="" src={art('music.svg')} />
          {!music && <span className="absolute left-[18px] top-[39px] h-[10px] w-[53px] -rotate-32 rounded-sm border-2 border-[#ab7646] bg-[#fff1cc]" />}
        </button>
        <div className="absolute inset-x-0 top-[146px] h-[476px] overflow-hidden">
          {sparkles.map(([x, y, size], index) => (
            <img key={x} alt="" src={art('sparkle.png')} className={`pointer-events-none absolute -translate-1/2 ${hint === 7 && (index === 3 || index === 4) ? 'w14-hint' : ''}`}
              style={{ left: x, top: y, width: size }} />
          ))}
          {targets.map((name, index) => (
            <div key={index} className="absolute grid size-[180px] -translate-1/2 place-items-center"
              style={{ left: 165 + (index % 4) * 288, top: index < 4 ? 118 : 352 }}>
              {spent.has(index) ? !stopped && bursts.includes(index) && (
                <Burst name={name} onEnd={() => setBursts(previous => previous.filter(value => value !== index))} />
              ) : (
                <button type="button" aria-label={name.startsWith('star') ? '종이별 터뜨리기' : '색종이 터뜨리기'}
                  className={`w14-target ${hint === index ? 'w14-hint' : ''}`} onPointerDown={event => {
                    if (!stopped && event.isPrimary && event.button === 0) {
                      contact.current = { pointer: event.pointerId, index }
                    }
                  }}
                  onPointerUp={event => release(event, index)}
                  onPointerCancel={event => {
                    if (contact.current?.pointer === event.pointerId) contact.current = undefined
                  }}
                  onClick={event => { if (event.detail === 0) pop(index) }}>
                  <img src={art(`${name}.png`)} alt="" draggable={false}
                    style={{ width: artWidths[index], rotate: name === 'paper-red' ? '11deg' : index === 0 ? '-10deg' : index === 7 ? '9deg' : undefined }} />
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
