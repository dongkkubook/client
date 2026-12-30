import { useEffect, useLayoutEffect, useRef, useState, type ReactNode, type SyntheticEvent } from 'react'
import { PaperSpeechBubble, type PaperFriend } from './PaperSpeechBubble'
import './rotateGuide.css'
import { useIsPortrait } from './useIsPortrait'

const paperAsset = (file: string) => `/assets/paper/${file}`

/** 태블릿의 골판지 옆면과 앞면. 아래에 깔리는 것부터 [그림, 위에서의 자리] */
const TABLET = [
  ['rotate-tablet-side-light.webp', 298.5], ['rotate-tablet-side-dark.webp', 293], ['rotate-tablet-side-light.webp', 291.5],
  ['rotate-tablet-side-dark.webp', 286], ['rotate-tablet-side-light.webp', 284.5], ['rotate-tablet.webp', 278.5],
] as const

/** SCR-18A (W-28) 세로 회전 안내 화면 (834×1194). friend가 있으면 그 친구가, 없으면 토끼 친구가 말한다. */
export function PaperRotateGuide({ friend }: { friend?: PaperFriend }) {
  // 인터넷이 느리면 옆면이 앞면보다 먼저 보인다. 화살표 두 장과 태블릿이 다 온 뒤에 함께 보이고, 그때부터 움직인다
  // 불러오지 못한 그림은 숨기고 끝난 것으로 세어, 나머지 그림으로 돌리는 방향을 보여 준다
  const [settled, setSettled] = useState(0)
  const settle = () => setSettled((n) => n + 1)
  const picture = { onLoad: settle, onError: (e: SyntheticEvent<HTMLElement | SVGElement>) => { e.currentTarget.style.visibility = 'hidden'; settle() } }
  return (
    <div role="status" data-screen="SCR-18A" data-step="W-28" className="relative h-[1194px] w-[834px] overflow-hidden bg-[var(--border-scenery)]">
      <div aria-hidden="true" className="pointer-events-none absolute left-0 top-0 flex h-[1194px] w-[834px] items-center justify-center">
        <div className="flex-none rotate-90"><div className="relative h-[834px] w-[1194px]"><img alt="" className="absolute inset-0 block size-full max-w-none object-cover" src={paperAsset('cardboard-texture.webp')} /></div></div>
      </div>
      <img aria-hidden="true" alt="" className="pointer-events-none absolute left-0 top-0 h-[1194px] w-[834px] max-w-none" src={paperAsset('portrait-green-wall.svg')} />
      <div className="absolute inset-0 flex flex-col items-center pb-[56px] pt-[26px]">
        <div aria-hidden="true" className="h-[120px] w-full shrink-0" />
        <div role="img" aria-label="태블릿을 가로로 돌리는 안내 그림" className={`rotate-guide relative h-[804px] w-full shrink-0 ${settled >= TABLET.length + 2 ? 'is-ready' : ''}`}>
          <img alt="" className="absolute left-[84px] top-[45.5px] h-[263px] w-[676px] max-w-none" src={paperAsset('rotate-arrow-blank.webp')} {...picture} />
          <div className="rotate-guide-tablet absolute inset-0">
            {/* 빈 화살표 위에 노란 화살표를 얹고, 화살표를 따라가는 굵은 선으로 꼬리부터 드러낸다 */}
            <svg className="absolute left-[84px] top-[45.5px]" width="676" height="252">
              <mask id="rotate-guide-fill" maskUnits="userSpaceOnUse" x="0" y="0" width="676" height="252">
                <path className="rotate-guide-fill" pathLength="100" d="M20.9 215.8A372 372 0 0 1 661.3 243.7" fill="none" stroke="#fff" strokeWidth="130" />
              </mask>
              <image href={paperAsset('rotate-arrow.webp')} width="676" height="252" mask="url(#rotate-guide-fill)" {...picture} />
            </svg>
            {TABLET.map(([file, top]) => <img key={top} alt="" style={{ top }} src={paperAsset(file)} {...picture} />)}
          </div>
        </div>
        <PaperSpeechBubble lead="태블릿을 옆으로" highlight="돌려 봐요!" friend={friend} />
      </div>
    </div>
  )
}

export interface PaperSoundGuideProps { onEnableSound?: () => void }

/** SCR-18B (W-28) 가로 소리 켜기 안내 화면 (1194×834). */
export function PaperSoundGuide({ onEnableSound }: PaperSoundGuideProps) {
  return (
    <div data-screen="SCR-18B" data-step="W-28" className="relative h-[834px] w-[1194px] overflow-hidden bg-[var(--border-scenery)]">
      <img aria-hidden="true" alt="" className="pointer-events-none absolute left-0 top-0 h-[834px] w-[1194px] max-w-none object-cover" src={paperAsset('cardboard-texture.webp')} />
      <img aria-hidden="true" alt="" className="pointer-events-none absolute left-0 top-0 h-[834px] w-[1194px] max-w-none" src={paperAsset('landscape-green-wall.svg')} />
      <div className="absolute inset-0 flex flex-col items-center pb-[24px] pt-[26px]">
        <div aria-hidden="true" className="h-[120px] w-full shrink-0" />
        <div className="flex min-h-px w-full flex-[1_0_0] items-center justify-center">
          <button type="button" aria-label="소리 켜기" onClick={onEnableSound} className="relative flex h-[386px] w-[312px] min-h-16 min-w-16 shrink-0 cursor-pointer items-center justify-center border-0 bg-transparent p-0">
            <img aria-hidden="true" alt="" className="pointer-events-none absolute left-[-37px] top-0 size-[386px] max-w-none" src={paperAsset('sound-outer-ring.svg')} />
            <img aria-hidden="true" alt="" className="pointer-events-none absolute left-[-37px] top-0 size-[386px] max-w-none" src={paperAsset('sound-inner-ring.svg')} />
            <span aria-hidden="true" className="pointer-events-none absolute left-[24px] top-[61px] block h-[274px] w-[264px]">
              <span className="absolute inset-[0_-0.27%_-2.15%_-1.06%] block"><img alt="" className="block size-full max-w-none" src={paperAsset('sound-cardboard-disc.svg')} /></span>
            </span>
            <img aria-hidden="true" alt="" className="pointer-events-none relative block size-[201.6px] shrink-0 max-w-none" src={paperAsset('sound-speaker-waves.svg')} />
          </button>
        </div>
        <PaperSpeechBubble lead="콕 누르면" highlight="소리가 나와요!" />
        <div aria-hidden="true" className="pointer-events-none absolute left-0 top-0 h-[834px] w-[1194px]">
          <div className="absolute left-[652px] top-[402px] size-[120px]">
            <img alt="" className="absolute inset-0 block size-full max-w-none" src={paperAsset('tap-guide-ring.svg')} />
            <div className="absolute inset-[0_-2.22%_-9.17%_0]"><img alt="" className="block size-full max-w-none" src={paperAsset('tap-guide-hand.svg')} /></div>
          </div>
        </div>
      </div>
    </div>
  )
}

export interface PaperShellProps {
  forceOrientation?: 'landscape' | 'portrait'; showSoundGuide?: boolean
  onEnableSound?: () => void; className?: string; children?: ReactNode
  /** 세로로 들었을 때 말하는 친구. 없으면 토끼 친구 */
  friend?: PaperFriend
}

/** 1194×834 가로 / 834×1194 세로 비율을 유지해 중앙 스케일링하는 공용 쉘. */
export function PaperShell({ forceOrientation, showSoundGuide = false, onEnableSound, className = '', children, friend }: PaperShellProps) {
  const detectedPortrait = useIsPortrait()
  const isPortrait = forceOrientation ? forceOrientation === 'portrait' : detectedPortrait
  const isBlocked = isPortrait || showSoundGuide
  const canvasW = isPortrait ? 834 : 1194, canvasH = isPortrait ? 1194 : 834
  const viewportRef = useRef<HTMLElement>(null), contentRef = useRef<HTMLDivElement>(null)
  const [scale, setScale] = useState(1)
  // 화면에 보이기 전에 배율을 맞춰, 원래 크기로 떴다가 튀지 않게 한다
  useLayoutEffect(() => {
    const updateScale = () => {
      const box = viewportRef.current, pad = box ? getComputedStyle(box) : null
      const w = (box?.clientWidth || window.innerWidth) - (parseFloat(pad?.paddingLeft ?? '0') + parseFloat(pad?.paddingRight ?? '0'))
      const h = (box?.clientHeight || window.innerHeight) - (parseFloat(pad?.paddingTop ?? '0') + parseFloat(pad?.paddingBottom ?? '0'))
      setScale(w > 0 && h > 0 ? Math.min(w / canvasW, h / canvasH) : 1)
    }
    updateScale(); window.addEventListener('resize', updateScale); window.addEventListener('orientationchange', updateScale)
    return () => { window.removeEventListener('resize', updateScale); window.removeEventListener('orientationchange', updateScale) }
  }, [canvasW, canvasH])
  useEffect(() => {
    if (!isBlocked) return
    const active = document.activeElement
    if ((active instanceof HTMLElement || active instanceof SVGElement) && contentRef.current?.contains(active)) active.blur()
  }, [isBlocked])
  return (
    <main ref={viewportRef} className="paper-stage-viewport flex h-dvh w-screen items-center justify-center overflow-hidden">
      <div className="relative shrink-0" style={{ width: canvasW * scale, height: canvasH * scale }}>
        {/* willChange가 없으면 배율이 1이 아닐 때 앱(Android WebView)이 화면을 합치는 GPU 부담이 크게 뜀 */}
        <section data-testid="paper-shell" data-orientation={isPortrait ? 'portrait' : 'landscape'} data-sound-guide={showSoundGuide}
          className="relative overflow-hidden bg-[var(--border-scenery)]"
          style={{ width: canvasW, height: canvasH, transform: `scale(${scale})`, transformOrigin: 'top left', willChange: 'transform' }}>
          {/* 첫 표시와 부모 팝업은 곧바로 보이고, 가려졌다 돌아올 때만 서서히 드러나게 한다 */}
          <div ref={contentRef} data-testid="paper-shell-content" aria-hidden={isBlocked} inert={isBlocked}
            className={`relative z-0 h-[834px] w-[1194px] ${className} ${isBlocked ? 'invisible pointer-events-none opacity-0 transition-none' : 'opacity-100 transition-opacity duration-300 ease-out'}`}>
            {children}
          </div>
          {isBlocked ? <div data-testid="paper-shell-overlay" className={`absolute inset-0 z-20 ${isPortrait ? 'rotate-guide-enter' : ''}`}>{isPortrait ? <PaperRotateGuide friend={friend} /> : <PaperSoundGuide onEnableSound={onEnableSound} />}</div> : null}
        </section>
      </div>
    </main>
  )
}
