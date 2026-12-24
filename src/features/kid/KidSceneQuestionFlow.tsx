import { useEffect, useRef, useState } from 'react'
import { KidPaperFrame, KidSoundButton, KidSpeechBubble, KidTopBar } from './KidSceneChrome'
import { dinosaurRiverScene, kidAsset, sceneQuestionDoubles, type KidStageScreen, type KidStoryScene } from './sceneQuestionSample'

export interface KidSceneQuestionFlowProps {
  scene?: KidStoryScene
  onReplayQuestion?: (question: string) => void
  onRequestSceneGeneration?: (sceneId: string) => void
  onGoHome?: () => void
}

const CANVAS_W = 1194
const CANVAS_H = 834
const CHOICE_CARDS = [
  { screen: 'W-12', label: '그릴래!', paper: 'draw-button-green-paper.svg', paperBleed: 'inset-[-0.14%_-2.58%_-3.95%_-1.1%]', icon: 'draw-crayon-and-stroke.svg', iconBleed: 'inset-0' },
  { screen: 'W-13', label: '말할래!', paper: 'voice-button-yellow-paper.svg', paperBleed: 'inset-[-0.1%_-2.63%_-3.93%_-1.14%]', icon: 'voice-microphone.svg', iconBleed: 'inset-[0_0_-1.93%_0]' },
] as const
const ENTRY_DOUBLES = {
  'W-12': { testId: 'drawing-entry-double', cancelLabel: '그림 입력 취소', lines: { lead: '그림판 준비 중', highlight: '여기서 공룡 친구를 그려요!' }, card: CHOICE_CARDS[0] },
  'W-13': { testId: 'voice-entry-double', cancelLabel: '음성 입력 취소', lines: { lead: '마이크 준비 중', highlight: '여기서 목소리로 들려줘요!' }, card: CHOICE_CARDS[1] },
} as const

function ChoiceCardFace({ card }: { card: (typeof CHOICE_CARDS)[number] }) {
  return (
    <>
      <span className="pointer-events-none absolute inset-[0_0_-0.43px_0] block"><span className={`absolute block ${card.paperBleed}`}><img alt="" className="block size-full max-w-none" src={kidAsset(card.paper)} /></span></span>
      <span className="relative block size-[194.286px] shrink-0"><span className={`absolute block ${card.iconBleed}`}><img alt="" className="block size-full max-w-none" src={kidAsset(card.icon)} /></span></span>
    </>
  )
}

function OutlinedText({ text, size, lineHeight, stroke, strokeColor = 'var(--border-scenery)', className = '' }: { text: string; size: number; lineHeight: number; stroke: number; strokeColor?: string; className?: string }) {
  const pad = Math.ceil(stroke)
  const w = Math.ceil(size * text.length * 0.92) + pad * 2
  return (
    <svg role="img" aria-label={text} width={w} height={lineHeight + pad * 2} className={`pointer-events-none block overflow-visible ${className}`} style={{ margin: -pad }}>
      <text x="50%" y={pad + lineHeight * 0.5} textAnchor="middle" dominantBaseline="central" fontSize={size} fill="var(--text-primary)" stroke={strokeColor} strokeWidth={stroke * 2} className="kid-outline-text">{text}</text>
    </svg>
  )
}

export function KidSceneQuestionFlow({
  scene = dinosaurRiverScene,
  onReplayQuestion = sceneQuestionDoubles.onReplayQuestion,
  onRequestSceneGeneration: _onRequestSceneGeneration = sceneQuestionDoubles.onRequestSceneGeneration,
  onGoHome,
}: KidSceneQuestionFlowProps) {
  void _onRequestSceneGeneration
  const viewportRef = useRef<HTMLDivElement>(null)
  const [scale, setScale] = useState(1)
  const [screen, setScreen] = useState<KidStageScreen>('SCR-27')
  const [replayCount, setReplayCount] = useState(0)

  useEffect(() => {
    const updateScale = () => {
      const box = viewportRef.current
      const s = box ? getComputedStyle(box) : null
      const w = (box?.clientWidth || window.innerWidth) - (parseFloat(s?.paddingLeft ?? '0') + parseFloat(s?.paddingRight ?? '0'))
      const h = (box?.clientHeight || window.innerHeight) - (parseFloat(s?.paddingTop ?? '0') + parseFloat(s?.paddingBottom ?? '0'))
      setScale(w > 0 && h > 0 ? Math.min(w / CANVAS_W, h / CANVAS_H) : 1)
    }
    updateScale()
    window.addEventListener('resize', updateScale)
    return () => window.removeEventListener('resize', updateScale)
  }, [])

  const isIntro = screen === 'SCR-27'
  const isDimmed = screen === 'SCR-03' || screen === 'W-12' || screen === 'W-13'
  const entry = screen === 'W-12' || screen === 'W-13' ? ENTRY_DOUBLES[screen] : null
  const handleReplay = () => { onReplayQuestion(scene.script.question); setReplayCount((c) => c + 1) }

  return (
    <main ref={viewportRef} className="kid-stage-viewport flex h-dvh w-screen items-center justify-center overflow-hidden">
      <div className="relative shrink-0" style={{ width: CANVAS_W * scale, height: CANVAS_H * scale }}>
        <div data-testid="paper-stage-double" data-screen={screen} className="relative overflow-hidden bg-[var(--border-scenery)]" style={{ width: CANVAS_W, height: CANVAS_H, transform: `scale(${scale})`, transformOrigin: 'top left' }}>
          <img alt="" className="pointer-events-none absolute inset-0 size-full max-w-none object-cover" src={kidAsset(isIntro ? 'stage-bg-bridge-intact.png' : 'stage-bg-bridge-broken.png')} />
          <img alt="" className={`pointer-events-none absolute max-w-none object-cover ${isIntro ? 'left-[88.5px] top-[539.2px] h-[68.8px] w-[208.8px]' : 'left-[86.23px] top-[458.84px] h-[82.4px] w-[250.4px]'}`} src={kidAsset('hero-ground-shadow.png')} />
          <img alt={scene.mascot.description} className={`pointer-events-none absolute max-w-none object-cover ${isIntro ? 'left-[69.86px] top-[403.84px] h-[188.16px] w-[158.878px]' : 'left-[63.83px] top-[296.44px] h-[225.76px] w-[190.64px]'}`} style={{ filter: 'drop-shadow(var(--shadow-dino))' }} src={kidAsset(isIntro ? 'hero-dino-happy.png' : 'hero-dino-worried.png')} />
          {isIntro && (
            <p className="kid-dino-name pointer-events-none absolute left-[112.3px] top-[329.84px] m-0 flex w-[74px] justify-center whitespace-nowrap">
              <OutlinedText text={scene.mascot.name} size={40} lineHeight={50} stroke={8} />
            </p>
          )}
          <KidPaperFrame />
          <KidTopBar dimmed={isDimmed} hideSoundButton={screen === 'SCR-03'} onGoHome={onGoHome} />
          {(screen === 'SCR-27' || screen === 'SCR-28') && (
            <div className="absolute left-[219px] top-[622px]"><KidSpeechBubble speaker={scene.narrator} lines={scene.beats[screen]} onAdvance={() => setScreen(isIntro ? 'SCR-28' : 'SCR-03')} /></div>
          )}
          {isDimmed && <div className="absolute inset-0 bg-[var(--bg-dim)]" />}
          {screen === 'SCR-03' && (
            <>
              <div className="absolute left-[1062px] top-[42px]"><KidSoundButton interactive onClick={handleReplay} /></div>
              {replayCount > 0 && <p role="status" className="absolute right-[36px] top-[142px] m-0 rounded-full border-[3px] border-[var(--paper-cardboard)] bg-[var(--paper-cream)] px-4 py-1 text-[18px] font-black text-[var(--text-primary)] shadow-[var(--shadow-tag)]">질문을 다시 들려줄게요 ({replayCount}회)</p>}
              <div className="absolute left-[240px] top-[224px] flex gap-[34px]">
                {CHOICE_CARDS.map((card) => (
                  <button key={card.screen} type="button" aria-label={card.label} onClick={() => setScreen(card.screen)} className="relative flex h-[320.571px] min-h-16 min-w-16 w-[340px] shrink-0 cursor-pointer flex-col items-center gap-[6.071px] border-0 bg-transparent p-0 pt-[17px]">
                    <ChoiceCardFace card={card} />
                    <span className="relative inline-flex items-center justify-center whitespace-nowrap">
                      <span aria-hidden="true" className="kid-choice-label-shadow absolute left-0 top-[3.64px]"><OutlinedText text={card.label} size={48.571} lineHeight={60.714} stroke={9.714} strokeColor="var(--text-primary)" /></span>
                      <OutlinedText text={card.label} size={48.571} lineHeight={60.714} stroke={9.714} className="kid-choice-label relative" />
                    </span>
                  </button>
                ))}
              </div>
              <div className="absolute left-[219px] top-[622px]"><KidSpeechBubble speaker={scene.narrator} lines={scene.beats['SCR-03']} /></div>
            </>
          )}
          {entry && (
            <div data-testid={entry.testId} className="absolute inset-0">
              <div className="absolute left-[427px] top-[212px] flex h-[320.571px] w-[340px] flex-col items-center gap-[6.071px] pt-[17px]">
                <ChoiceCardFace card={entry.card} />
                <button type="button" aria-label={entry.cancelLabel} onClick={() => setScreen('SCR-03')} className="relative min-h-16 min-w-16 cursor-pointer rounded-full border-4 border-[var(--paper-cardboard)] bg-[var(--paper-cream)] px-6 text-[22px] font-black text-[var(--text-primary)] shadow-[var(--shadow-tag)]">다른 방법 고르기</button>
              </div>
              <div className="absolute left-[219px] top-[622px]"><KidSpeechBubble speaker={scene.narrator} lines={entry.lines} /></div>
            </div>
          )}
        </div>
      </div>
    </main>
  )
}
