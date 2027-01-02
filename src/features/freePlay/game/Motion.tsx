import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { PointerEvent as ReactPointerEvent } from 'react'
import type { GameKind, GameProps } from '../types'

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value))
const obstacleXs = [360, 570, 780]
const rungs = [450, 390, 330, 270, 210]

type Point = { x: number; y: number }
type MotionKind = Extract<GameKind, 'jump' | 'fly' | 'run' | 'sail' | 'ladder' | 'bounce'>

function StageImage({ src, x, y, size = 120 }: { src: string; x: number; y: number; size?: number }) {
  if (!src) return <g transform={`translate(${x} ${y})`}><ellipse cy="2" rx={size * 0.31} ry={size * 0.35} fill="#df896c" stroke="#fff0d8" strokeWidth="5"/><circle cx={-size * .1} cy={-3} r="4" fill="#493832"/><circle cx={size * .1} cy={-3} r="4" fill="#493832"/><path d={`M${-size*.08} 14q${size*.08} 9 ${size*.16} 0`} fill="none" stroke="#754640" strokeWidth="4" strokeLinecap="round"/></g>
  return <image href={src} x={x - size / 2} y={y - size / 2} width={size} height={size} preserveAspectRatio="xMidYMid meet" />
}

/** Six movement games share stage geometry, but each has a distinct input and goal. */
export function Motion(props: GameProps) {
  const { kind, seed, hero, item, friend, assisted, paused, onComplete, onProgress } = props
  const motionKind = kind as MotionKind
  const seedShift = Math.abs(seed * 43) % 100
  const goalX = 940 + seedShift
  const initialPosition = motionKind === 'ladder' ? { x: 840, y: 450 } : motionKind === 'bounce' ? { x: 230 + seedShift * .35, y: 446 } : { x: 155, y: 446 }
  const [position, setPosition] = useState<Point>(initialPosition)
  const [held, setHeld] = useState(false)
  const [jumping, setJumping] = useState(false)
  const [won, setWon] = useState(false)
  const [spark, setSpark] = useState(0)
  const [step, setStep] = useState(0)
  const svg = useRef<SVGSVGElement>(null)
  const positionRef = useRef(position)
  const progressRef = useRef(0)
  const heldRef = useRef(false)
  const startedRef = useRef(false)
  const completeRef = useRef(false)
  const touchesRef = useRef(0)
  const pointerRef = useRef<number | null>(null)
  const sailOffset = useRef<Point>({ x: 0, y: 0 })

  const publish = useCallback((next: number) => {
    const value = clamp(next, 0, 1)
    progressRef.current = value
    onProgress(value)
    if (value >= 1 && !completeRef.current) {
      completeRef.current = true
      heldRef.current = false
      setHeld(false)
      setWon(true)
      onComplete({ touches: Math.max(1, touchesRef.current), water: motionKind === 'run' || motionKind === 'sail' })
    }
  }, [motionKind, onComplete, onProgress])

  const setStagePosition = useCallback((next: Point) => {
    const bounded = { x: clamp(next.x, 75, 1125), y: clamp(next.y, 115, 500) }
    positionRef.current = bounded
    setPosition(bounded)
  }, [])

  const toStage = (e: ReactPointerEvent<SVGSVGElement>): Point => {
    const box = e.currentTarget.getBoundingClientRect()
    if (!box.width || !box.height) return { x: 0, y: 0 }
    return { x: (e.clientX - box.left) * 1200 / box.width, y: (e.clientY - box.top) * 620 / box.height }
  }

  const finish = useCallback(() => publish(1), [publish])
  useEffect(() => {
    if (!assisted || paused || won || completeRef.current) return
    const id = window.setInterval(() => {
      touchesRef.current += 1
      if (motionKind === 'sail') setStagePosition({ x: goalX, y: 318 })
      else if (motionKind === 'ladder') setStagePosition({ x: 840, y: 165 })
      else if (motionKind === 'fly') setStagePosition({ x: 860, y: 210 })
      else setStagePosition({ x: goalX, y: 445 })
      publish(Math.min(1, progressRef.current + .22))
    }, 360)
    return () => window.clearInterval(id)
  }, [assisted, goalX, motionKind, paused, publish, setStagePosition, won])

  // Hold-to-move is time based. A pointermove event cannot add progress.
  useEffect(() => {
    if (!held || paused || completeRef.current || (motionKind !== 'run' && motionKind !== 'fly')) return
    let last = performance.now()
    let frame = 0
    const tick = (now: number) => {
      const elapsed = Math.min(60, now - last)
      last = now
      if (motionKind === 'run') {
        const previousX = positionRef.current.x
        const x = Math.min(goalX, previousX + elapsed * .12)
        setStagePosition({ x, y: 446 })
        const crossed = obstacleXs.filter((obstacle) => previousX < obstacle && x >= obstacle).length
        if (crossed) {
          touchesRef.current += crossed
          setStep(x >= obstacleXs[2] ? 3 : x >= obstacleXs[1] ? 2 : 1)
        }
        publish((x - 155) / (goalX - 155))
      } else {
        const current = positionRef.current
        const x = Math.min(goalX, current.x + elapsed * .16)
        const y = Math.max(170, current.y - elapsed * .115)
        setStagePosition({ x, y })
        publish((x - 155) / (goalX - 155))
        if (x >= goalX) finish()
      }
      if (heldRef.current && !paused && !completeRef.current) frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [finish, goalX, held, motionKind, paused, publish, setStagePosition])

  useEffect(() => {
    if ((paused || assisted) && pointerRef.current !== null) {
      heldRef.current = false
      setHeld(false)
      pointerRef.current = null
    }
  }, [paused, assisted])

  // A held pause freezes a bounce or jump at its current pose and resumes the landing timer later.
  useEffect(() => {
    if (!jumping || paused) return
    const timer = window.setTimeout(() => {
      if (!completeRef.current) setStagePosition({ x: positionRef.current.x, y: 446 })
      setJumping(false)
      pointerRef.current = null
    }, motionKind === 'jump' ? 420 : 360)
    return () => window.clearTimeout(timer)
  }, [jumping, motionKind, paused, setStagePosition])

  const nearHero = (p: Point) => Math.hypot(p.x - positionRef.current.x, p.y - positionRef.current.y) < 118
  const onPointerDown = (e: ReactPointerEvent<SVGSVGElement>) => {
    if (paused || assisted || completeRef.current || pointerRef.current !== null) return
    const p = toStage(e)
    if (motionKind === 'sail') {
      const boatCenter = { x: positionRef.current.x, y: positionRef.current.y + 22 }
      if (Math.hypot(p.x - boatCenter.x, p.y - boatCenter.y) > 105) return
      pointerRef.current = e.pointerId
      sailOffset.current = { x: p.x - positionRef.current.x, y: p.y - positionRef.current.y }
      e.currentTarget.setPointerCapture(e.pointerId)
      touchesRef.current += 1
      return
    }
    if (motionKind === 'jump') {
      if (!nearHero(p)) return
      const nextObstacle = obstacleXs.find((x) => x > positionRef.current.x + 12)
      if (!nextObstacle) { finish(); return }
      const closeEnough = nextObstacle - positionRef.current.x < 245
      if (!closeEnough || jumping) return
      pointerRef.current = e.pointerId
      e.currentTarget.setPointerCapture(e.pointerId)
      touchesRef.current += 1
      setJumping(true)
      setStagePosition({ x: Math.min(goalX, nextObstacle + 80), y: 315 })
      setSpark(n => n + 1)
      const nextIndex = obstacleXs.indexOf(nextObstacle) + 1
      setStep(nextIndex)
      if (nextIndex === obstacleXs.length) setStagePosition({ x: goalX, y: 446 })
      publish(nextIndex / obstacleXs.length)
      return
    }
    if (motionKind === 'run' || motionKind === 'fly') {
      if (!nearHero(p)) return
      pointerRef.current = e.pointerId
      heldRef.current = true
      setHeld(true)
      if (!startedRef.current) { startedRef.current = true; touchesRef.current += 1 }
      e.currentTarget.setPointerCapture(e.pointerId)
      return
    }
    if (motionKind === 'ladder') {
      const nextRung = positionRef.current.y > 220 ? positionRef.current.y - 60 : 210
      if (Math.abs(p.x - 840) > 85 || Math.abs(p.y - nextRung) > 72 || positionRef.current.y < 190) return
      pointerRef.current = e.pointerId
      e.currentTarget.setPointerCapture(e.pointerId)
      touchesRef.current += 1
      const y = Math.max(165, positionRef.current.y - 62)
      setStagePosition({ x: 840, y })
      setStep(n => n + 1)
      setSpark(n => n + 1)
      publish((450 - y) / 285)
      return
    }
    if (motionKind === 'bounce') {
      if (!nearHero(p) || jumping) return
      const nextPad = step
      const padX = 320 + nextPad * 155 + seedShift * .35
      if (Math.abs(positionRef.current.x - padX) > 120) return
      pointerRef.current = e.pointerId
      e.currentTarget.setPointerCapture(e.pointerId)
      touchesRef.current += 1
      setStagePosition({ x: Math.min(goalX, padX + 118), y: 325 })
      setStep(n => n + 1)
      setSpark(n => n + 1)
      setJumping(true)
      publish((nextPad + 1) / 5)
    }
  }
  const onPointerMove = (e: ReactPointerEvent<SVGSVGElement>) => {
    if (pointerRef.current !== e.pointerId || paused || completeRef.current || motionKind !== 'sail') return
    const p = toStage(e)
    const next = { x: p.x - sailOffset.current.x, y: p.y - sailOffset.current.y }
    setStagePosition(next)
    // The item is a physical destination. Dock only when the boat reaches it.
    if (Math.hypot(next.x - goalX, next.y - 315) < 92) {
      setStagePosition({ x: goalX, y: 315 })
      finish()
    }
  }
  const stopPointer = (e: ReactPointerEvent<SVGSVGElement>) => {
    if (pointerRef.current !== e.pointerId) return
    if (motionKind === 'run' || motionKind === 'fly') {
      heldRef.current = false
      setHeld(false)
    }
    pointerRef.current = null
  }

  const pads = useMemo(() => [0, 1, 2, 3, 4].map(i => ({ x: 320 + i * 155 + seedShift * .35, y: 438 - ((i + seed) % 2) * 28 })), [seed, seedShift])
  const boat = motionKind === 'sail'
  const renderedY = position.y
  const goalY = motionKind === 'sail' ? 315 : motionKind === 'fly' ? 210 : motionKind === 'ladder' ? 165 : 446

  return <svg ref={svg} viewBox="0 0 1200 620" preserveAspectRatio="none" role="img" aria-label={`${kind} game`} onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={stopPointer} onPointerCancel={stopPointer} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', touchAction: 'none', overflow: 'hidden', cursor: paused ? 'default' : boat ? 'grab' : 'pointer' }}>
    <defs>
      <linearGradient id="water" x2="0" y2="1"><stop stopColor="#91d5dc"/><stop offset="1" stopColor="#5eafc0"/></linearGradient>
      <filter id="soft-shadow" x="-40%" y="-40%" width="180%" height="180%"><feGaussianBlur stdDeviation="7"/></filter>
    </defs>
    {motionKind === 'run' && <g aria-hidden="true"><path d="M250 493 Q400 470 550 493T850 493T1050 490V535H250Z" fill="url(#water)" opacity=".9"/><path d="M270 501q26-14 52 0t52 0m120 0q26-14 52 0t52 0m130 0q26-14 52 0t52 0" fill="none" stroke="#dcf7ef" strokeWidth="5" opacity=".8"/>{obstacleXs.map((x, i) => <g key={x}><ellipse cx={x} cy="493" rx="46" ry="15" fill="#527a66" opacity=".28"/><ellipse cx={x} cy="481" rx="42" ry="12" fill={i % 2 ? '#a8c58b' : '#c0cf91'} stroke="#fff1cc" strokeWidth="4"/></g>)}</g>}
    {motionKind === 'jump' && <g aria-hidden="true">{obstacleXs.map((x, i) => <g key={x}><ellipse cx={x} cy="484" rx="48" ry="22" fill={i === step ? '#efbd61' : '#bd976d'} stroke="#fff0cc" strokeWidth="5"/><path d={`M${x-18} 475q18-20 36 0`} fill="none" stroke="#fff6db" strokeWidth="5" strokeLinecap="round"/></g>)}</g>}
    {motionKind === 'ladder' && <g aria-hidden="true" stroke="#a76643" strokeWidth="13" strokeLinecap="round"><path d="M760 520L815 148M922 520L867 148"/>{rungs.map(y => <path key={y} d={`M${778 + (520-y)*.15} ${y}h126`}/>)}</g>}
    {motionKind === 'bounce' && <g aria-hidden="true">{pads.map((pad, i) => <g key={i}><ellipse cx={pad.x} cy={pad.y+38} rx="60" ry="18" fill={i <= step ? '#f1c86b' : '#8eb88c'} opacity={i === step ? 1 : .8} stroke="#fff2cf" strokeWidth="5"/><path d={`M${pad.x-24} ${pad.y+2}q24-25 48 0`} fill="none" stroke="#fff8dd" strokeWidth="5" strokeLinecap="round"/></g>)}</g>}
    {motionKind === 'fly' && <g aria-hidden="true"><path d={`M550 505 Q650 ${430-seedShift/3} 770 505Z`} fill="#a3bd77" opacity=".65"/><path d="M640 450q62-37 124 0" fill="none" stroke="#fff7d8" strokeWidth="6" strokeDasharray="8 13"/><circle cx="835" cy="175" r="65" fill="#fff2bf" opacity=".38"/></g>}
    {boat && <g aria-hidden="true"><path d="M70 504 Q260 487 440 504T780 502T1120 504V545H70Z" fill="url(#water)"/><path d="M120 515q34-14 68 0t68 0m140 0q34-14 68 0t68 0m140 0q34-14 68 0t68 0m140 0q34-14 68 0t68 0" fill="none" stroke="#e6fbf0" strokeWidth="5"/></g>}

    <ellipse cx={position.x} cy="505" rx="58" ry="14" fill="#4b3d32" opacity=".2" filter="url(#soft-shadow)"/>
    {boat ? <g transform={`translate(${position.x} ${position.y})`}>
      <path d="M-70 0h140l-26 43h-88z" fill="#cf7953" stroke="#83513a" strokeWidth="7" strokeLinejoin="round"/>
      <path d="M0-4v-91" stroke="#76543c" strokeWidth="7" strokeLinecap="round"/><path d="M-1-86L-1-14 -48-14Z" fill="#fff2ce" stroke="#d4a05f" strokeWidth="5"/><path d="M4-82L4-22 42-22Z" fill="#e7b77a" stroke="#a8754c" strokeWidth="4"/>
      <StageImage src={hero} x={0} y={-12} size={124}/><StageImage src={item} x={60} y={-24} size={86}/>
    </g> : <g transform={`translate(${position.x} ${renderedY})`} style={{ transition: held ? 'none' : 'transform 335ms cubic-bezier(.25,.72,.35,1)' }}>
      {motionKind === 'fly' && <g transform="translate(-47 -3) rotate(-12)"><path d="M4 8Q-58-50-68-29Q-65 1-22 22Z" fill="#f8eac9" stroke="#b98c61" strokeWidth="4"/><path d="M3 14Q-36 2-49 34Q-34 44-7 28Z" fill="#e7bf87" stroke="#b98c61" strokeWidth="4"/><StageImage src={item} x={-32} y={-12} size={125}/></g>}
      {motionKind === 'jump' && item && <StageImage src={item} x={-53} y={-27} size={100}/>}
      <StageImage src={hero} x={0} y={0} size={153}/>
      {motionKind === 'ladder' && <StageImage src={item} x={57} y={5} size={82}/>}
      {(motionKind === 'run' || motionKind === 'bounce') && <StageImage src={item} x={54} y={13} size={87}/>}
    </g>}

    {motionKind === 'sail' ? <g pointerEvents="none"><circle cx={goalX} cy={goalY} r="70" fill="#fff2b2" opacity=".26"/><StageImage src="/assets/kid/layers/hint-star.webp" x={goalX} y={goalY} size={96}/><StageImage src={friend} x={goalX+83} y={goalY+72} size={82}/><path d={`M${position.x+80} ${position.y-30}Q${goalX-80} ${position.y-80} ${goalX} ${goalY-75}`} fill="none" stroke="#fff4d4" strokeWidth="5" strokeDasharray="6 14" strokeLinecap="round"/></g> : <g pointerEvents="none"><circle cx={goalX} cy={goalY} r="75" fill="#fff2b2" opacity=".22"/><StageImage src="/assets/kid/layers/hint-star.webp" x={goalX} y={goalY - 70} size={69}/><StageImage src={friend} x={motionKind === 'ladder' ? 1030 : goalX+92} y={goalY} size={133}/></g>}
    {motionKind === 'run' && <g pointerEvents="none">{obstacleXs.slice(step).map(x => <path key={x} d={`M${x-22} 458q22-29 44 0`} fill="none" stroke="#fff4d4" strokeWidth="5" strokeDasharray="7 8"/> )}</g>}
    {jumping && <g pointerEvents="none" key={spark}><path d={`M${position.x-82} ${position.y+25}q-38 8-46 36m56-46q-31-8-39-25`} fill="none" stroke="#fff6d7" strokeWidth="6" strokeLinecap="round"/><circle cx={position.x+65} cy={position.y-55} r="12" fill="#f3cf68"/></g>}
    {held && <g pointerEvents="none"><path d={`M${position.x-65} ${position.y-70}q-27-20-51-2`} fill="none" stroke="#fff5d5" strokeWidth="5" strokeDasharray="5 9"/><circle cx={position.x-122} cy={position.y-73} r="8" fill="#fff5d5"/></g>}
    {won && <g pointerEvents="none"><circle cx={goalX} cy={goalY} r="114" fill="#fff5cb" opacity=".22"/><path d={`M${goalX-28} 155l28-52 28 52 58 7-42 40 10 58-54-28-52 28 10-58-42-40z`} fill="#f2cc68" opacity=".86" stroke="#fff2cf" strokeWidth="6"/></g>}
  </svg>
}
