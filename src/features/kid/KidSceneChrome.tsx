import { kidAsset, type SpeechLines } from './sceneQuestionSample'

const FRAME_LAYERS = [
  ['frame-top-paper-shadow.svg', 'h-[66.9px] top-[-20px]', 'inset-[-17.94%_-0.98%]'],
  ['frame-top-torn-paper.svg', 'h-[54.9px] top-[-20px]', 'inset-[-1.82%_-0.65%_-20.04%_-0.33%]'],
  ['frame-top-kraft-paper.svg', 'h-[40px] top-[-20px]', 'inset-[-7.5%_-0.49%_-22.5%_-0.49%]'],
  ['frame-bottom-paper-shadow.svg', 'h-[81.6px] top-[763.43px]', 'inset-[-14.71%_-0.98%]'],
  ['frame-bottom-torn-paper.svg', 'h-[72.6px] top-[772.43px]', 'inset-[-1.38%_-0.65%_-15.15%_-0.33%]'],
  ['frame-bottom-kraft-paper.svg', 'h-[55.4px] top-[789.57px]', 'inset-[-5.42%_-0.49%_-16.25%_-0.49%]'],
] as const
const SPEECH_FOLDS = [
  ['speech-fold-right.svg', 'h-[190px] left-[430px] top-0 w-[160px]', '-404px 13px'],
  ['speech-fold-top-right.svg', 'h-[60px] left-[640px] top-0 w-[120px]', '-614px 13px'],
  ['speech-fold-bottom-left.svg', 'h-[70px] left-[20px] top-[120px] w-[110px]', '6px -107px'],
] as const
const RIBBON_BG = [
  ['progress-cardboard-edge.svg', 'inset-[11.11%_0.75%_5.56%_0.75%]', 'inset-[-4.17%_-0.48%]'],
  ['progress-cream-cutout-border.svg', 'inset-[5.56%_0.75%_11.11%_0.75%]', 'inset-[-4.17%_-0.48%]'],
  ['progress-brown-paper-face.svg', 'inset-[8.89%_2.72%_14.44%_2.72%]', 'inset-0'],
] as const
const REMAINING_STARS = [1, 2, 3] as const
const SPEECH_MASK = `url("${kidAsset('speech-paper-fold-mask.svg')}")`
const TAG_MASK = `url("${kidAsset('speaker-tag-fold-mask.svg')}")`
const maskStyle = (img: string, size: string, position: string) => ({
  maskImage: img, WebkitMaskImage: img, maskRepeat: 'no-repeat', WebkitMaskRepeat: 'no-repeat',
  maskSize: size, WebkitMaskSize: size, maskPosition: position, WebkitMaskPosition: position,
})

export function KidPaperFrame() {
  return (
    <div className="pointer-events-none absolute inset-0" aria-hidden="true">
      {FRAME_LAYERS.map(([file, box, bleed]) => (
        <div key={file} className={`absolute left-[-16px] w-[1230px] ${box}`}><div className={`absolute ${bleed}`}><img alt="" className="block size-full max-w-none" src={kidAsset(file)} /></div></div>
      ))}
      <img alt="" className="absolute left-0 top-0 h-[834px] w-[14px] max-w-none" src={kidAsset('frame-side-cardboard.svg')} />
      <img alt="" className="absolute left-[1180px] top-0 h-[834px] w-[14px] max-w-none" src={kidAsset('frame-side-cardboard.svg')} />
    </div>
  )
}

export function KidSoundButton({ interactive, onClick }: { interactive?: boolean; onClick?: () => void }) {
  const icon = <span className="absolute inset-[0_-0.78%_-9.38%_-1.56%] block"><img alt="" className="block size-full max-w-none" src={kidAsset('music-button-composite.svg')} /></span>
  if (!interactive) return <div className="relative size-[88px] shrink-0" aria-hidden="true">{icon}</div>
  return <button type="button" aria-label="질문 다시 듣기" onClick={onClick} className="relative size-[88px] min-h-16 min-w-16 shrink-0 cursor-pointer border-0 bg-transparent p-0">{icon}</button>
}

export function KidTopBar({ dimmed, hideSoundButton, onGoHome }: { dimmed?: boolean; hideSoundButton?: boolean; onGoHome?: () => void }) {
  const home = <span className="absolute inset-[0_-0.4%_-4.62%_-1.22%] block"><img alt="" className="block size-full max-w-none" src={kidAsset('home-button-composite.svg')} /></span>
  return (
    <header className="absolute left-0 top-[26px] flex h-[120px] w-full items-center px-[36px]">
      <div className="flex h-full min-w-px flex-1 items-center pr-[8px]">
        {onGoHome && !dimmed ? <button type="button" aria-label="홈으로" onClick={onGoHome} className="relative size-[120px] shrink-0 cursor-pointer border-0 bg-transparent p-0">{home}</button> : <div className="relative size-[120px] shrink-0" aria-hidden="true">{home}</div>}
      </div>
      <div className="relative h-[72px] w-[534px] shrink-0" style={{ filter: 'drop-shadow(var(--shadow-ribbon))' }} aria-label="진행 별 4개 중 1단계">
        {RIBBON_BG.map(([file, box, bleed]) => (
          <div key={file} className={`absolute ${box}`}><div className={`absolute ${bleed}`}><img alt="" className="block size-full max-w-none" src={kidAsset(file)} /></div></div>
        ))}
        <div className="absolute left-[81px] top-0 flex items-start">
          <div className="relative size-[72px] shrink-0"><div className="absolute inset-[-34.33%_0_0_0]"><img alt="" className="block size-full max-w-none" src={kidAsset('progress-current-star-arrow.svg')} /></div></div>
          {REMAINING_STARS.map((slot) => (
            <div key={slot} className="flex items-start">
              <div className="relative h-[72px] w-[28px] shrink-0"><div className="absolute inset-[48.61%_25%_51.39%_25%]"><div className="absolute inset-[-2px_-14.29%]"><img alt="" className="block size-full max-w-none" src={kidAsset('progress-separator-dots.svg')} /></div></div></div>
              <div className="relative size-[72px] shrink-0"><div className="absolute inset-[29.17%_31.53%_35.69%_31.53%]"><div className="absolute inset-[-7.91%_-7.52%]"><img alt="" className="block size-full max-w-none" src={kidAsset('progress-empty-star.svg')} /></div></div></div>
            </div>
          ))}
        </div>
      </div>
      <div className="flex h-full min-w-px flex-1 items-center justify-end pr-[8px]">{!hideSoundButton && <KidSoundButton />}</div>
    </header>
  )
}

export function KidSpeechBubble({ speaker, lines, onAdvance }: { speaker: string; lines: SpeechLines; onAdvance?: () => void }) {
  const cls = 'relative flex h-[188px] w-[756px] shrink-0 flex-col items-start gap-[4px] border-0 bg-transparent px-[82px] pb-[38px] pt-[50px] text-left'
  const body = (
    <>
      <span className="pointer-events-none absolute left-[26px] top-[13px] block h-[164px] w-[711px]"><span className="absolute inset-[-2.44%_-1.55%_-8.54%_-0.98%] block"><img alt="" className="block size-full max-w-none" src={kidAsset('speech-cream-paper.svg')} /></span></span>
      <span className="pointer-events-none absolute inset-0 block" aria-hidden="true">
        {SPEECH_FOLDS.map(([file, pos, maskPos]) => (
          <span key={file} className={`absolute block ${pos}`} style={maskStyle(SPEECH_MASK, '711px 164px', maskPos)}><img alt="" className="absolute inset-0 block size-full max-w-none" src={kidAsset(file)} /></span>
        ))}
      </span>
      <span className="relative block shrink-0 pl-[10px] text-[length:var(--kid-dialog-size)] font-black leading-[var(--kid-dialog-line-height)] text-[var(--text-primary)] whitespace-nowrap">{lines.lead}</span>
      <span className="relative inline-flex shrink-0 items-center px-[14px]">
        <img alt="" className="pointer-events-none absolute inset-0 block size-full max-w-none" src={kidAsset('speech-yellow-highlight-tape.svg')} />
        <span className="relative text-[length:var(--kid-dialog-size)] font-black leading-[var(--kid-dialog-line-height)] text-[var(--text-primary)] whitespace-nowrap">{lines.highlight}</span>
      </span>
      <span className="pointer-events-none absolute left-[46px] top-[-7.88px] flex h-[60.368px] w-[141.341px] items-center justify-center">
        <span className="-rotate-7 relative flex flex-none items-center py-[6px] pl-[26px] pr-[25px]">
          <span className="absolute inset-[2.95%_0.62%_0.8%_0] block"><span className="absolute inset-[-7.08%_-4.41%_-21.25%_-4.41%] block"><img alt="" className="block size-full max-w-none" src={kidAsset('speaker-red-paper-tag.svg')} /></span></span>
          <span className="absolute left-[65.97px] top-[-0.03px] block h-[44px] w-[46px]" style={maskStyle(TAG_MASK, '139.075px 58.27px', '-63.275px -1.586px')}><img alt="" className="absolute inset-0 block size-full max-w-none" src={kidAsset('speaker-tag-fold.svg')} /></span>
          <span className="relative text-[length:var(--kid-label-size)] font-black leading-[var(--kid-label-line-height)] text-[var(--text-on-nametag)] whitespace-nowrap">{speaker}</span>
        </span>
      </span>
    </>
  )
  return onAdvance ? <button type="button" aria-label="다음 장면으로" onClick={onAdvance} className={`${cls} cursor-pointer`}>{body}</button> : <div className={cls}>{body}</div>
}
