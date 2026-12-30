// 인터넷이 끊겼을 때(W-27, SCR-38·39) 하던 화면 위에 띄우는 구름. 언제 띄우고 걷는지는 api/offline.ts의 createKeep이 정한다.
import { useEffect, useEffectEvent, useMemo, useRef, useState, type CSSProperties } from 'react'
import { AWAKE_MS, type Cloud } from '../api/offline'
import type { Command } from '../drawing-engine'
import { bubbleUrl, type HomeFriend } from '../features/friends'
import { LEAVE } from '../features/story'
import { LAYER_BASE } from '../figma/assets'
import { SAME_SPOT_MS } from '../screen-player/guide'
import { bindInput } from '../screen-player/input'
import { tagSize } from '../screen-player/say'

/** 이만큼(ms) 쉬면 어른을 부르자고 한다 */
export const LONG_MS = 30_000
/** 구름이 하품하는 시간(ms) */
const YAWN_MS = 1600

type Face = 'sleep' | 'yawn' | 'awake'
const file = (name: string) => `${LAYER_BASE}${name}.webp`
const FACES: Face[] = ['sleep', 'yawn', 'awake']
const HOME = file('p35b5988ce3')
const BACK = file('p24e179c50e')
/** 잠방울: 가운데 x, 가운데 y, 반지름 */
const BUBBLES: Record<Face, [x: number, y: number, r: number][]> = {
  sleep: [[725, 281, 14], [761, 242, 22], [809, 194, 34]],
  yawn: [[721, 286, 16], [737, 234, 25], [798, 206, 18], [834, 140, 38], [700, 186, 15]],
  awake: [],
}
/** 줄이면 바느질 테두리가 사라져서 작은 방울은 그림이 따로 있다 */
const bubble = (r: number) => file(r < 20 ? 'cloud-bubble-small' : 'cloud-bubble')

/** 정한 친구가 그려진 대화창. 그린 친구("mine~번호")는 빈 대화창에 그림을 얹는다 */
const paperOf = (key: string) => file(['say-bubble', key.split('~')[0]].filter(Boolean).join('-'))

/** 끊긴 뒤에는 그림을 받을 수 없으므로, 띄우지 않을 때(cloud가 null)도 그림을 품고 숨어 있는다 */
export function RestingCloud({ cloud, friend: { name, key = '' }, drawing, shelf, telling, going, onHome }: { cloud: Cloud | null; friend: HomeFriend; drawing?: readonly Command[]; shelf: boolean; telling: () => boolean; going: boolean; onHome: () => void }) {
  const [long, setLong] = useState(false)
  /** 하품한 횟수. 0이면 자고 있다 */
  const [yawn, setYawn] = useState(0)
  /** 이야기를 하다가 홈을 눌러 그만 볼지 묻고 있다 */
  const [leaving, setLeaving] = useState(false)
  /** 홈과 뒤로가 같은 자리에서 바뀐 때 */
  const swapped = useRef(-Infinity)
  const drawn = useMemo(() => drawing && bubbleUrl(drawing), [drawing])
  const on = !!cloud
  useEffect(() => {
    if (!on) return
    const timer = setTimeout(setLong, LONG_MS, true)
    return () => { clearTimeout(timer); setLong(false); setYawn(0); setLeaving(false) }
  }, [on])
  useEffect(() => {
    if (!yawn) return
    const timer = setTimeout(setYawn, YAWN_MS, 0)
    return () => clearTimeout(timer)
  }, [yawn])

  const awake = cloud === 'awake'
  const root = useRef<HTMLDivElement>(null)
  /** data-hot의 순서대로 누른 일 */
  const tap = useEffectEvent((hot: number) => {
    // 누르고 있는 사이에 걷혔거나, 이미 홈으로 가는 중이다
    if (!cloud || going) return
    if (hot === 1 || (hot === 0 && telling())) {
      swapped.current = performance.now()
      setLeaving(hot === 0)
    }
    else if (hot === 3) setYawn((n) => n + 1)
    else onHome()
  })
  // 화면의 버튼과 같은 규칙으로 누른다. 펜으로 긋거나 손바닥이 닿아 있거나, 누르는 사이에 구름이 깨도 맞게 듣는다
  useEffect(() => bindInput(root.current!, { tap: (hot) => tap(hot), resting: (hot, _at, when = performance.now()) => hot < 2 && when - swapped.current < SAME_SPOT_MS }, { clickStage() {}, look() {}, wins: () => false }), [])
  // 구름을 누르고 있는 사이에 구름이 걷히면, 뗀 손가락이 뒤의 버튼을 누르지 않게 한다
  useEffect(() => {
    let mine = false
    const inside = (e: Event) => root.current!.contains(e.target as Node)
    const onDown = (e: Event) => { mine = inside(e) }
    const onClick = (e: MouseEvent) => { if (e.detail && mine && !inside(e)) e.stopPropagation() }
    window.addEventListener('pointerdown', onDown, true)
    window.addEventListener('click', onClick, true)
    return () => {
      window.removeEventListener('pointerdown', onDown, true)
      window.removeEventListener('click', onClick, true)
    }
  }, [])
  // 묻는 동안 다시 이어지면 이야기를 이어 간다
  const asking = leaving && !awake
  const face: Face = awake ? 'awake' : yawn ? 'yawn' : 'sleep'
  const [first, strong] = asking ? ['구름이 아직 쉬고 있어요', '그만 볼까요?'] : awake ? ['구름이 깼어요!', '이어서 가요!'] : long ? [`${shelf ? '책은' : '이야기는'} 그대로 있어요`, '어른을 불러 줄래요?'] : ['구름이 쉬고 있어요', '잠깐만 기다려 줄래요?']
  return (
    <div ref={root} hidden={!on} className={`kid-cloud ${face}`} data-screen={long ? 'SCR-39' : 'SCR-38'} style={{ '--awake': `${AWAKE_MS}ms` } as CSSProperties}>
      <button type="button" aria-label="홈" hidden={awake || asking} data-hot={0} className="kid-cloud-home"><img alt="" src={HOME} /></button>
      <button type="button" aria-label="뒤로" hidden={!asking} data-hot={1} className="kid-cloud-home"><img alt="" src={BACK} /></button>
      <button type="button" aria-label={LEAVE.n} hidden={!asking} data-hot={2} className="kid-cloud-pick"><img alt="" src={file(LEAVE.k!)} /></button>
      {/* 묻는 동안에는 작아져서 "그만 볼래!" 위에 앉는다 */}
      <div className={asking ? 'kid-cloud-perch' : undefined}>
        <button type="button" aria-label="쉬는 구름" disabled={awake} data-hot={3} className="kid-cloud-body">
          {/* 얼굴이 바뀔 때 깜빡이지 않게 세 장을 겹쳐 둔다 */}
          {FACES.map((one) => <img key={one} alt="" src={file(`cloud-${one}`)} style={{ visibility: one === face ? 'visible' : 'hidden' }} />)}
        </button>
        <div key={`${face}${yawn}`} aria-hidden="true">
          {BUBBLES[face].map(([x, y, r], n) => <img key={n} alt="" src={bubble(r)} className="kid-cloud-dot" style={{ left: x - r, top: y - r, width: r * 2, animationDelay: `${n * 0.28}s` }} />)}
        </div>
      </div>
      {long && !asking && cloud === 'lost' && <p role="status" className="kid-cloud-adult">보호자님, 인터넷 연결을 확인해 주세요</p>}
      <div role="status" className="kid-cloud-say">
        <div className="kid-say say-bubble">
          <img alt="" src={paperOf(key)} />
          {drawn && <img alt="" src={drawn} />}
          <b style={{ fontSize: tagSize(name) }}>{name}</b>
          <p className="kid-lines"><span>{first}</span><mark>{strong}</mark></p>
        </div>
      </div>
    </div>
  )
}
