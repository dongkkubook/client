// 그림 층 위에 얹는 React UI: 누를 수 있는 곳, 준비 글, 알림
import { isEaselLocked } from '../features/story'
import { labelOf } from '../features/friends'
import { usePlay } from './store'
import { calm } from '../screen-player/calm'
import { readingOrder } from '../screen-player/input'
import { isHomeLocked } from '../features/home'

/** 누를 수 있는 곳. 누르기와 손길은 무대가 받아(screen-player/input.ts) data-hot·data-layer로 어디인지 안다 */
export function HotSpots() {
  const hots = usePlay((s) => s.hots)
  const cur = usePlay((s) => s.cur)
  const music = usePlay((s) => s.music)
  const vars = usePlay((s) => s.vars)
  return (
    <div className="pointer-events-none absolute inset-0 isolate">
      {readingOrder(hots).map(({ index, name, box: [left, top, width, height], layer }) => {
        const locked = isHomeLocked(name) || (!!cur && isEaselLocked(cur, name))
        return (
          <button
            key={name}
            type="button"
            data-hot={index}
            data-layer={layer}
            aria-label={labelOf(name, vars)}
            aria-pressed={name === '음악' ? music : undefined}
            className={`kid-hot ${calm && !locked ? 'kid-hot-calm' : ''} ${locked ? 'cursor-default' : 'cursor-pointer'} pointer-events-auto absolute rounded-[var(--paper-radius-btn)]`}
            // 겹친 곳은 Figma 순서대로 나중 것이 위에 온다
            style={{ left, top, width, height, zIndex: index }}
          />
        )
      })}
    </div>
  )
}

const card =
  'pointer-events-none absolute left-1/2 z-10 -translate-x-1/2 rounded-[14px] border-2 border-[var(--paper-stitch)] bg-[var(--paper-cushion)] px-5 py-3 text-[17px] font-bold whitespace-nowrap'

/** 로딩 막대조차 늦게 올 때만 보이는 안내. 곧바로 뜨면 막대로 바뀌며 깜빡이므로 조금 늦게 나타난다 */
export function Waiting() {
  const cur = usePlay((s) => s.cur)
  return cur ? null : <p role="status" className={`${card} kid-late bottom-1/2`}>조금만 기다려요!</p>
}

/** 알림. 아래쪽 버튼을 가리지 않게 위에서 살짝 내려온다 */
export function Toast() {
  const text = usePlay((s) => s.toast)
  const on = usePlay((s) => s.toastOn)
  const motion = calm ? '' : `transition-[opacity,translate] duration-250 ease-out ${on ? '' : '-translate-y-3'}`
  return (
    <div role="status" className={`${card} top-[22px] shadow-[0_4px_12px_var(--bg-dim)] ${motion} ${on ? 'opacity-100' : 'opacity-0'}`}>
      {text}
    </div>
  )
}
