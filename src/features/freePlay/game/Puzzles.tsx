import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { PointerEvent as ReactPointerEvent } from 'react'
import type { GameKind, GameProps } from '../types'

type Point = { x: number; y: number }
type PuzzleKind = Extract<GameKind, 'bridge' | 'stack' | 'rub' | 'trace' | 'spin' | 'catch' | 'aim' | 'rhythm'>
const clamp = (n: number, min: number, max: number) => Math.max(min, Math.min(max, n))

function Character({ src, x, y, size = 128 }: { src: string; x: number; y: number; size?: number }) {
  if (src) return <image href={src} x={x - size / 2} y={y - size / 2} width={size} height={size} preserveAspectRatio="xMidYMid meet" />
  return <g transform={`translate(${x} ${y})`}><circle r={size * .39} fill="#d9896b" stroke="#fff1d4" strokeWidth="5"/><circle cx={-size * .13} cy={-3} r="3.5" fill="#493832"/><circle cx={size * .13} cy={-3} r="3.5" fill="#493832"/><path d={`M${-size * .1} 10q${size * .1} 9 ${size * .2} 0`} fill="none" stroke="#754640" strokeWidth="3" strokeLinecap="round"/></g>
}

/** The eight hand-played puzzle stages. Progress is earned by completing their distinct actions. */
export function Puzzles(props: GameProps) {
  const { kind, seed, hero, friend, item, assisted, paused, onComplete, onProgress } = props
  const puzzle = kind as PuzzleKind
  const seedNumber = Number.isFinite(seed) ? Math.trunc(seed) : 0
  const salt = Math.abs((seedNumber * 43 + seedNumber * seedNumber * 17) % 97)
  const traceStartX = 165 + salt % 25
  const tracePath = useMemo(() => Array.from({ length: 41 }, (_, i) => {
    const t = i / 40
    const x = traceStartX + 850 * t
    const y = 396 - Math.sin(t * Math.PI * 2.2) * 66
    return `${i === 0 ? 'M' : 'L'}${x} ${y}`
  }).join(' '), [traceStartX])
  const rhythmPoints = useMemo(() => {
    const order = [0, 1, 2, 3]
    let random = (salt + 1) * 2654435761
    for (let i = order.length - 1; i > 0; i -= 1) {
      random = (random * 1664525 + 1013904223) >>> 0
      const j = random % (i + 1)
      const value = order[i]
      order[i] = order[j]
      order[j] = value
    }
    return [0, 1, 2, 3].map(i => ({ x: 365 + order[i] * 155 + (salt % 17), y: 188 + ((order[i] * 37 + salt) % 48) }))
  }, [salt])
  const [step, setStep] = useState(0)
  const [won, setWon] = useState(false)
  const [drag, setDrag] = useState<Point | null>(null)
  const [rubbed, setRubbed] = useState<Point[]>([])
  const [basketX, setBasketX] = useState(600)
  const [stars, setStars] = useState<Point[]>([{ x: 320 + salt * 2, y: 160 }, { x: 620 + salt, y: 120 }, { x: 900 - salt, y: 180 }])
  const starsRef = useRef(stars)
  starsRef.current = stars
  const [rotation, setRotation] = useState(0)
  const [traceAt, setTraceAt] = useState(0)
  const [aimPoint, setAimPoint] = useState<Point>({ x: 220, y: 422 })
  const [shotControl, setShotControl] = useState<Point>({ x: 100, y: 447 })
  const [plankPlaced, setPlankPlaced] = useState(false)
  const svg = useRef<SVGSVGElement>(null)
  const pointer = useRef<number | null>(null)
  const last = useRef<Point>({ x: 0, y: 0 })
  const completed = useRef(false)
  const touches = useRef(0)
  const progress = useRef(0)
  const basketRef = useRef(600)
  const caughtStars = useRef(0)

  const publish = useCallback((value: number) => {
    const ratio = clamp(value, 0, 1)
    if (ratio > progress.current) { progress.current = ratio; onProgress(ratio) }
    if (ratio >= 1 && !completed.current) {
      completed.current = true
      setWon(true)
      pointer.current = null
      onComplete({ touches: Math.max(1, touches.current), water: puzzle === 'bridge' })
    }
  }, [onComplete, onProgress, puzzle])

  const toStage = (e: ReactPointerEvent<SVGSVGElement>): Point => {
    const box = e.currentTarget.getBoundingClientRect()
    return box.width && box.height ? { x: (e.clientX - box.left) * 1200 / box.width, y: (e.clientY - box.top) * 620 / box.height } : { x: 0, y: 0 }
  }
  useEffect(() => {
    if (!assisted || paused || won || completed.current) return
    const timer = window.setInterval(() => {
      touches.current += 1
      setStep(n => Math.min(4, n + 1))
      if (puzzle === 'bridge') setPlankPlaced(true)
      if (puzzle === 'trace') setTraceAt(Math.min(1, progress.current + .25))
      if (puzzle === 'spin') setRotation(turn => turn + 75)
      if (puzzle === 'catch') setStars([])
      publish(Math.min(1, progress.current + .25))
    }, 430)
    return () => window.clearInterval(timer)
  }, [assisted, paused, puzzle, publish, won])

  useEffect(() => {
    if (puzzle !== 'catch' || paused || won || completed.current || assisted) return
    const timer = window.setInterval(() => {
      let caught = 0
      const nextStars = starsRef.current.map((star, index) => {
        const nextY = star.y + 10
        if (nextY >= 425 && nextY <= 490 && Math.abs(star.x - basketRef.current) < 82) {
          caught += 1
          return { x: 190 + ((salt * 19 + index * 317 + caughtStars.current * 131) % 820), y: 118 - index * 28 }
        }
        return nextY > 535 ? { x: 190 + ((salt * 19 + index * 317 + caughtStars.current * 131) % 820), y: 118 - index * 28 } : { ...star, y: nextY }
      })
      starsRef.current = nextStars
      setStars(nextStars)
      if (caught) {
        caughtStars.current = Math.min(3, caughtStars.current + caught)
        setStep(caughtStars.current)
        publish(caughtStars.current / 3)
      }
    }, 90)
    return () => window.clearInterval(timer)
  }, [assisted, paused, puzzle, publish, salt, won])

  useEffect(() => {
    if (paused && pointer.current !== null) { pointer.current = null; setDrag(null) }
  }, [paused])

  const begin = (e: ReactPointerEvent<SVGSVGElement>) => {
    if (paused || assisted || completed.current || pointer.current !== null) return
    const p = toStage(e)
    const near = (x: number, y: number, radius: number) => Math.hypot(p.x - x, p.y - y) < radius
    const targets: Record<PuzzleKind, () => boolean> = {
      bridge: () => Math.abs(p.x - 185) < 138 && Math.abs(p.y - 403) < 77,
      stack: () => near(200, 420, 86),
      rub: () => Math.hypot((p.x - 600) / 1.15, p.y - 340) < 165,
      trace: () => near(traceStartX + traceAt * 850, 396 - Math.sin(traceAt * Math.PI * 2.2) * 66, 64),
      spin: () => near(600, 350, 176),
      catch: () => near(basketX, 441, 113),
      aim: () => near(220, 422, 80),
      rhythm: () => near(rhythmPoints[step].x, rhythmPoints[step].y, 61),
    }
    if (!targets[puzzle]()) return
    pointer.current = e.pointerId
    last.current = p
    e.currentTarget.setPointerCapture(e.pointerId)
    touches.current += 1
    if (puzzle === 'rub') setRubbed([p])
    if (puzzle === 'aim') setAimPoint(p)
    if (puzzle === 'rhythm') { const next = step + 1; setStep(next); publish(next / rhythmPoints.length) }
  }

  const move = (e: ReactPointerEvent<SVGSVGElement>) => {
    if (pointer.current !== e.pointerId || paused || completed.current) return
    const p = toStage(e)
    if (puzzle === 'bridge' || puzzle === 'stack' || puzzle === 'aim') setDrag(p)
    if (puzzle === 'aim') setAimPoint(p)
    if (puzzle === 'catch') {
      const nextX = clamp(p.x, 100, 1100)
      basketRef.current = nextX
      setBasketX(nextX)
    }
    if (puzzle === 'rub') {
      const distance = Math.hypot(p.x - last.current.x, p.y - last.current.y)
      if (distance > 3 && Math.hypot((p.x - 600) / 1.15, p.y - 340) < 165) {
        setRubbed(current => [...current.slice(-28), p])
        const next = Math.min(1, progress.current + distance / 2050)
        publish(next)
      }
    }
    if (puzzle === 'trace') {
      const t = clamp((p.x - traceStartX) / 850, 0, 1)
      const expectedY = 396 - Math.sin(t * Math.PI * 2.2) * 66
      if (t <= traceAt + .08 && t >= traceAt - .015 && Math.abs(p.y - expectedY) < 42 && p.x >= last.current.x - 8) {
        setTraceAt(t)
        publish(t)
      }
    }
    if (puzzle === 'spin') {
      if (Math.hypot(p.x - 600, p.y - 350) > 155) return
      const a = Math.atan2(p.y - 350, p.x - 600)
      const b = Math.atan2(last.current.y - 350, last.current.x - 600)
      const delta = Math.atan2(Math.sin(a - b), Math.cos(a - b))
      setRotation(r => r + delta * 180 / Math.PI)
      publish(Math.min(1, progress.current + Math.abs(delta) / (Math.PI * 8)))
    }
    last.current = p
  }

  const end = (e: ReactPointerEvent<SVGSVGElement>) => {
    if (pointer.current !== e.pointerId) return
    const p = toStage(e)
    if (puzzle === 'bridge' && p.x > 412 && p.x < 726 && p.y > 380 && p.y < 494) {
      setPlankPlaced(true)
      publish(1)
    }
    if (puzzle === 'stack' && step < 3) {
      const target = { x: 595, y: 434 - step * 78 }
      if (Math.hypot(p.x - target.x, p.y - target.y) < 58) {
        const next = step + 1; setStep(next); publish(next / 3)
      }
    }
    if (puzzle === 'aim') {
      const dx = 220 - p.x
      const dy = 422 - p.y
      const impact = { x: 220 + dx * 4.8, y: 422 + dy * 4.8 }
      if (dx > 30 && Math.hypot(impact.x - aimGoal.x, impact.y - aimGoal.y) < aimGoal.radius) {
        setShotControl(p)
        publish(1)
      }
      else setAimPoint({ x: 220, y: 422 })
    }
    pointer.current = null
    setDrag(null)
  }

  const targetBlocks = [0, 1, 2].map(i => ({ x: 550, y: 398 - i * 78 }))
  const displayAim = drag && puzzle === 'aim' ? drag : aimPoint
  const aimGoal = { x: 890, y: 302, radius: 64 }
  const projectedAim = {
    x: 220 + (220 - displayAim.x) * 4.8,
    y: 422 + (422 - displayAim.y) * 4.8,
  }
  return (
    <svg
      ref={svg}
      viewBox="0 0 1200 620"
      preserveAspectRatio="none"
      role="img"
      aria-label={`${kind} puzzle`}
      onPointerDown={begin}
      onPointerMove={move}
      onPointerUp={end}
      onPointerCancel={() => {
        pointer.current = null
        setDrag(null)
        setAimPoint({ x: 220, y: 422 })
      }}
      style={{
        position: 'absolute', inset: 0, width: '100%', height: '100%',
        touchAction: 'none', overflow: 'hidden', cursor: paused ? 'default' : 'grab',
      }}
    >
      {puzzle === 'bridge' && <g>
        <path d="M0 470h1200v150H0z" fill="#65b8c7" opacity=".75" />
        <path d="M0 468h420m280 0h500" stroke="#c8b181" strokeWidth="34" />
        <path d="M405 448h310" stroke="#e8d6ad" strokeWidth="12" strokeDasharray="15 15" />
        <g transform={plankPlaced ? 'translate(570 448)' : drag ? `translate(${drag.x} ${drag.y}) rotate(-5)` : 'translate(185 405) rotate(-5)'}>
          <rect x={plankPlaced ? -170 : -110} y="-21" width={plankPlaced ? 340 : 220} height="42" rx="7" fill="#b77a4c" stroke="#754b37" strokeWidth="6" />
          <path d="M-90-7h180m-140 17h100" stroke="#d9a16d" strokeWidth="4" />
          {plankPlaced && <Character src={item} x={0} y={0} size={72} />}
        </g>
        <Character src={hero} x={plankPlaced ? 862 : 326} y={438} size={142} />
        <Character src={friend} x={1010} y={423} size={142} />
        {!plankPlaced && <Character src={item} x={185} y={358} size={78} />}
      </g>}

      {puzzle === 'stack' && <g>
        <path d="M80 470h230m610 0h200" stroke="#c8b181" strokeWidth="34" />
        <rect x="500" y="470" width="235" height="12" rx="6" fill="#f9efcf" stroke="#b79868" strokeWidth="4" />
        <rect x="550" y={398 - step * 78} width="90" height="72" rx="12" fill="#fff0c8" opacity=".42" stroke="#fff5db" strokeWidth="4" strokeDasharray="8 8" />
        {targetBlocks.slice(0, step).map((block, index) => <g key={index}>
          <rect x={block.x} y={block.y} width="90" height="72" rx="12" fill="#cf9562" stroke="#80583e" strokeWidth="5" />
          {index === step - 1 && <Character src={item} x={595} y={block.y + 36} size={62} />}
        </g>)}
        <rect x="155" y="397" width="92" height="72" rx="12" fill="#cf9562" stroke="#80583e" strokeWidth="5" />
        {drag && <rect x={drag.x - 45} y={drag.y - 36} width="90" height="72" rx="12" fill="#e4ae70" stroke="#80583e" strokeWidth="5" />}
        <Character src={hero} x={328} y={420} size={140} />
        <Character src={friend} x={880} y={423} size={140} />
        {step === 0 && <Character src={item} x={200} y={360} size={78} />}
      </g>}

      {puzzle === 'rub' && <g>
        <defs>
          <mask id="rub-fog-mask">
            <rect width="1200" height="620" fill="white" />
            {rubbed.map((point, index) => <circle key={index} cx={point.x} cy={point.y} r="35" fill="black" />)}
          </mask>
        </defs>
        <Character src={friend} x={600} y={360} size={152} />
        <g mask="url(#rub-fog-mask)" opacity={Math.max(.12, 1 - progress.current)}>
          <ellipse cx="600" cy="365" rx="190" ry="130" fill="#93856d" />
          <path d="M430 355q170-145 340 0q-170 142-340 0" fill="#b6a47e" />
          <path d="M423 324l-37-32m394 32l37-32M423 397l-38 28m392-28l38 28" stroke="#ead9ad" strokeWidth="18" strokeLinecap="round" />
        </g>
        <Character src={hero} x={342} y={425} size={140} />
        <Character src={item} x={422} y={390} size={82} />
      </g>}

      {puzzle === 'trace' && <g>
        <path d={tracePath} fill="none" stroke="#9d8060" strokeWidth="22" strokeLinecap="round" opacity=".18" />
        <path d={tracePath} fill="none" stroke="#fff5d6" strokeWidth="10" strokeLinecap="round" strokeDasharray="4 22" />
        <path d={tracePath} fill="none" stroke="#d8a45e" strokeWidth="6" strokeLinecap="round" strokeDasharray={`${traceAt * 1100} 1100`} />
        {[0, .33, .66, 1].map(t => {
          const x = traceStartX + 850 * t
          const y = 396 - Math.sin(t * Math.PI * 2.2) * 66
          return <circle key={t} cx={x} cy={y} r="17" fill={traceAt >= t ? '#e4b75f' : '#fff4d5'} stroke="#9b7852" strokeWidth="4" />
        })}
        <Character src={hero} x={traceStartX + traceAt * 850 - 52} y={396 - Math.sin(traceAt * Math.PI * 2.2) * 66} size={140} />
        <Character src={item} x={traceStartX + traceAt * 850} y={396 - Math.sin(traceAt * Math.PI * 2.2) * 66} size={78} />
        <Character src={friend} x={1080} y={424} size={140} />
      </g>}

      {puzzle === 'spin' && <g>
        <circle cx="600" cy="350" r="155" fill="#f1dba9" opacity=".3" stroke="#fff5d6" strokeWidth="8" strokeDasharray="7 15" />
        <g transform={`rotate(${rotation} 600 350)`}>
          <path d="M600 350L600 180Q720 210 690 325Z" fill="#d79b65" stroke="#86583e" strokeWidth="6" />
          <path d="M600 350L750 430Q690 510 600 470Z" fill="#f0c774" stroke="#9b7045" strokeWidth="6" />
          <path d="M600 350L450 430Q420 315 500 250Z" fill="#8bb9a0" stroke="#557962" strokeWidth="6" />
          <Character src={item} x={635} y={286} size={84} />
          <Character src={item} x={650} y={422} size={84} />
          <Character src={item} x={493} y={363} size={84} />
        </g>
        <circle cx="600" cy="350" r="51" fill="#f8e9c4" stroke="#896b4d" strokeWidth="6" />
        <Character src={hero} x={600} y={350} size={135} />
        <Character src={friend} x={930} y={417} size={140} />
      </g>}

      {puzzle === 'catch' && <g>
        {stars.map((star, index) => <path key={index} d={`M${star.x} ${star.y - 25}l8 18 19 3-14 13 4 19-17-10-17 10 4-19-14-13 19-3z`} fill="#f7d36d" stroke="#fff0bd" strokeWidth="4" />)}
        <path d={`M${basketX - 76} 441q76 40 152 0l-20 50h-112z`} fill="#b9794d" stroke="#704b39" strokeWidth="7" />
        <path d={`M${basketX - 47} 443q47-80 94 0`} fill="none" stroke="#e6bd7a" strokeWidth="9" />
        <Character src={hero} x={basketX} y={411} size={142} />
        <Character src={item} x={basketX - 43} y={470} size={76} />
        <Character src={friend} x={1060} y={420} size={140} />
      </g>}

      {puzzle === 'aim' && <g>
        <circle cx={aimGoal.x} cy={aimGoal.y} r="96" fill="#f0d785" opacity=".18" />
        <circle cx={aimGoal.x} cy={aimGoal.y} r={aimGoal.radius} fill="none" stroke="#fff1c4" strokeWidth="10" strokeDasharray="8 12" />
        <circle cx={aimGoal.x} cy={aimGoal.y} r="30" fill="none" stroke="#d59a54" strokeWidth="8" />
        <path d="M220 422L180 330M220 422L180 510" stroke="#76543a" strokeWidth="19" strokeLinecap="round" />
        <path d={`M180 330Q${displayAim.x} ${displayAim.y} 180 510`} fill="none" stroke="#d59b68" strokeWidth="6" />
        {drag && !won && <path d={`M220 422Q${(220 + projectedAim.x) / 2} ${(422 + projectedAim.y) / 2 - 90} ${projectedAim.x} ${projectedAim.y}`} fill="none" stroke="#fff1bd" strokeWidth="5" strokeDasharray="5 10" />}
        {drag && !won && <circle cx={projectedAim.x} cy={projectedAim.y} r="19" fill="#fff1bd" opacity=".78" />}
        <Character src={hero} x={290} y={430} size={140} />
        <Character src={friend} x={1000} y={400} size={140} />
        {!won && <Character src={item} x={displayAim.x} y={displayAim.y} size={90} />}
        {won && <g>
          <animateMotion dur="0.55s" path={`M220 422 Q${(220 + aimGoal.x) / 2 + (220 - shotControl.x) * .25} ${(422 + aimGoal.y) / 2 - 80 + (422 - shotControl.y) * .25} ${aimGoal.x} ${aimGoal.y}`} fill="freeze" />
          <Character src={item} x={0} y={0} size={90} />
        </g>}
      </g>}

      {puzzle === 'rhythm' && <g>
        {rhythmPoints.map((point, index) => <g key={index} opacity={index < step ? .42 : 1}>
          <circle cx={point.x} cy={point.y} r={index === step ? 58 : 42} fill={index === step ? '#f5d575' : '#fff0c8'} opacity={index === step ? .75 : .45} />
          <path d={`M${point.x} ${point.y - 26}l8 18 20 2-15 13 4 20-17-10-18 10 4-20-15-13 20-2z`} fill={index < step ? '#d2aa66' : '#fff4cc'} stroke="#9a744d" strokeWidth="4" />
          {index === step && <Character src={item} x={point.x} y={point.y} size={82} />}
        </g>)}
        <Character src={hero} x={220} y={407} size={140} />
        <Character src={friend} x={1010} y={411} size={140} />
      </g>}

      {won && <g pointerEvents="none">
        <circle cx="1000" cy="210" r="108" fill="#fff3c7" opacity=".28" />
        <path d="M1000 145l22 43 48 7-35 34 8 48-43-23-43 23 8-48-35-34 48-7z" fill="#f0c85f" stroke="#fff1c8" strokeWidth="6" />
      </g>}
    </svg>
  )
}
