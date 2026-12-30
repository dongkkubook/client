import type { CSSProperties } from 'react'

const paperAsset = (file: string) => `/assets/paper/${file}`
const PANEL_MASK = `url("${paperAsset('dialog-panel-mask.svg')}")`
const TAG_MASK = `url("${paperAsset('rabbit-nametag-mask.svg')}")`
const DIALOG_FOLDS = [
  ['dialog-fold-center.svg', 'left-[430px] top-0 h-[190px] w-[160px]', '-404px 13px'],
  ['dialog-fold-upper-right.svg', 'left-[640px] top-0 h-[60px] w-[120px]', '-614px 13px'],
  ['dialog-fold-lower-left.svg', 'left-[20px] top-[120px] h-[70px] w-[110px]', '6px -107px'],
] as const
const maskStyle = (maskImage: string, maskSize: string, maskPosition: string): CSSProperties => ({
  maskImage, WebkitMaskImage: maskImage, maskRepeat: 'no-repeat', WebkitMaskRepeat: 'no-repeat',
  maskSize, WebkitMaskSize: maskSize, maskPosition, WebkitMaskPosition: maskPosition,
})
const TEXT_CLS = 'm-0 shrink-0 whitespace-nowrap text-[length:var(--kid-dialog-size)] font-black leading-[var(--kid-dialog-line-height)] text-[var(--text-primary)]'

/** 아이가 고른 친구. 이름표에 이름이 적히고, 대화창 오른쪽에 온몸이 선다 */
export interface PaperFriend { name: string; image: string }

export interface PaperSpeechBubbleProps {
  friend?: PaperFriend
  lead: string; highlight: string; trailing?: string; speaker?: string; className?: string; onClick?: () => void
}

/** Figma 종이/말풍선(756×188) 원본 SVG와 구김 마스크·이름표를 렌더링한다. */
export function PaperSpeechBubble({ lead, highlight, trailing, friend, speaker = friend?.name ?? '토끼 친구', className = '', onClick }: PaperSpeechBubbleProps) {
  const cls = `relative flex h-[188px] w-[756px] shrink-0 flex-col items-start gap-[4px] px-[82px] pb-[38px] pt-[50px] ${className}`
  const body = (
    <>
      <span aria-hidden="true" className="pointer-events-none absolute left-[26px] top-[13px] block h-[164px] w-[711px]">
        <span className="absolute inset-[-2.44%_-1.55%_-8.54%_-0.98%] block"><img alt="" className="block size-full max-w-none" src={paperAsset('dialog-cream-panel.svg')} /></span>
      </span>
      <span aria-hidden="true" className="pointer-events-none absolute inset-0 block">
        {DIALOG_FOLDS.map(([file, pos, maskPos]) => (
          <span key={file} className={`absolute block ${pos}`} style={maskStyle(PANEL_MASK, '711px 164px', maskPos)}>
            <img alt="" className="absolute inset-0 block size-full max-w-none" src={paperAsset(file)} />
          </span>
        ))}
      </span>
      <span className="relative flex shrink-0 items-start overflow-clip pl-[10px]"><span className={TEXT_CLS}>{lead}</span></span>
      <span className="relative flex shrink-0 items-center gap-[12px] overflow-clip">
        <span className="relative flex shrink-0 items-center overflow-clip px-[14px]">
          <img alt="" className="pointer-events-none absolute inset-0 block size-full max-w-none" src={paperAsset('dialog-highlight-tape.svg')} />
          <span className={`relative ${TEXT_CLS}`}>{highlight}</span>
        </span>
        {trailing ? <span className={TEXT_CLS}>{trailing}</span> : null}
      </span>
      <span className="pointer-events-none absolute left-[46px] top-[-7.88px] flex h-[60.368px] w-[141.341px] items-center justify-start">
        <span className="-rotate-7 relative flex flex-none items-center py-[6px] pl-[26px] pr-[25px]">
          <span aria-hidden="true" className="absolute inset-[2.95%_0.62%_0.8%_0] block">
            <span className="absolute inset-[-7.08%_-4.41%_-21.25%_-4.41%] block"><img alt="" className="block size-full max-w-none" src={paperAsset('rabbit-red-nametag.svg')} /></span>
          </span>
          {/* 접힌 자국은 "토끼 친구" 이름표의 폭에 맞춘 그림이라 다른 이름에는 넣지 않는다 */}
          {friend ? null : (
            <span aria-hidden="true" className="absolute left-[65.97px] top-[-0.03px] block h-[44px] w-[46px]" style={maskStyle(TAG_MASK, '139.075px 58.27px', '-63.275px -1.586px')}>
              <img alt="" className="absolute inset-0 block size-full max-w-none" src={paperAsset('rabbit-nametag-fold.svg')} />
            </span>
          )}
          <span className="relative shrink-0 whitespace-nowrap text-[length:var(--kid-label-size)] font-black leading-[var(--kid-label-line-height)] text-[var(--text-on-nametag)]">{speaker}</span>
        </span>
      </span>
      {friend ? <img alt="" className="pointer-events-none absolute left-[532px] top-[-56px] h-auto w-[185px] max-w-none drop-shadow-[0_4px_0_var(--paper-brown)]" src={friend.image} /> : null}
    </>
  )
  return onClick
    ? <button type="button" onClick={onClick} className={`${cls} cursor-pointer border-0 bg-transparent text-left`}>{body}</button>
    : <div className={cls}>{body}</div>
}
