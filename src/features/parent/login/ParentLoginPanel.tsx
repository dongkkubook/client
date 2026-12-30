import type { ReactNode } from 'react'
import { PaperSurface, StageBackdrop } from '../ParentSurface'

const LOGO_LAYERS = [
  ['book-logo-ribbon.svg', 'inset-[49.73%_3.75%_8.63%_3.75%]', 'inset-[-6.45%_-2.86%_-13.62%_-2.47%]'],
  ['book-logo-lettering.svg', 'inset-[7.43%_8.01%_28.95%_8.17%]', 'inset-[-4.69%_-3.36%_-9.38%_-2.94%]'],
  ['book-logo-crayon-and-book.svg', 'inset-[59.04%_30.18%_19.94%_38.84%]', 'inset-[-9.94%_-7.39%_-24.15%_-6.25%]'],
] as const

export function ParentLoginPanel({ screen, children, illustration }: { illustration?: ReactNode; screen: string; children: ReactNode }) {
  return (
    <div data-screen={screen} className="relative size-full">
      <StageBackdrop dim="var(--parent-dim-login)" />
      <div className="absolute left-[65px] top-[85px] h-[664px] w-[1064px] rounded-[var(--parent-radius-login)] shadow-[var(--parent-shadow-panel)]">
        <PaperSurface w={1064} h={664} rx={42} sw={2.5} dash="11 8" bg="var(--kids-cushion-bg)" grain="opacity-16" />
        <div className="relative left-[2.5px] top-[2.5px] size-full">
          <div className="absolute left-[17.5px] top-[17.5px] h-[624px] w-[396px] overflow-clip rounded-[30px]">
            <img alt="" className="pointer-events-none absolute left-[-29.35%] top-0 h-full w-[225.73%] max-w-none" src="/assets/parent/stage-background.webp" />
            <div className="absolute left-[34px] top-[30px] h-[193.451px] w-[328px]">
              {LOGO_LAYERS.map(([file, outer, inner]) => (
                <div key={file} className={`absolute ${outer}`}>
                  <div className={`absolute ${inner}`}>
                    <img alt="" className="block size-full max-w-none" src={`/assets/parent/${file}`} />
                  </div>
                </div>
              ))}
            </div>
            {illustration ?? <img alt="동꾸북 토끼" className="pointer-events-none absolute left-[77px] top-[227px] h-[348px] w-[242px] max-w-none object-contain" src="/assets/parent/book-rabbit.webp" />}
          </div>
          {children}
        </div>
        <div aria-hidden className="pointer-events-none absolute inset-0 rounded-[var(--parent-radius-login)] shadow-[var(--parent-shadow-inset)]" />
      </div>
    </div>
  )
}
