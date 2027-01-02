import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { useLocation, useParams } from 'react-router-dom'
import { subscribeToSessionEnd } from '../api/access'
import { PaperShell, useIsPortrait } from '../components/paper'
import StoryStage from '../stages/story/StoryStage'
import { useSession } from '../stores/session'
import './play.css'
import { HOME_BASE } from '../figma/assets'
import { friendOf, homeFriend, standUrl } from '../features/friends'
import { DevBar } from './DevBar'
import { createEngine } from './engine'
import { HotSpots, Toast, Waiting } from './Overlay'
import { RestingCloud } from './RestingCloud'
import { TypeAnswer } from './TypeAnswer'
import { resolveScreen } from './screen'
import { keep, usePlay } from './store'
import { HOME, loadedScreen, loadingScreen, startScreen } from '../features/home'
import { BARE_SHELF, SHELF, useBooks } from '../features/shelf'
import { useSavedChild } from './useSavedChild'

/** 아직 놀이를 시작하지 않은 화면. 첫 화면이 뜨기 전은 null */
const IDLE = [null, loadingScreen, loadedScreen, startScreen, HOME]

const watchHidden = (onChange: () => void) => {
  document.addEventListener('visibilitychange', onChange)
  return () => document.removeEventListener('visibilitychange', onChange)
}

/** 정한 친구가 없는 처음 상태. 로그아웃하거나 다른 계정으로 들어오면 세션이 이것으로 돌아간다 */
const NO_PICKS = useSession.getInitialState().friendPicks

export interface PlayProps {
  /** 연결 자료의 { "open": "parentGate" }를 눌렀을 때 */
  onOpenParentGate: () => void
  /** 위에 부모 모드 팝업이 덮여 있는지 */
  covered?: boolean
}

/** 아이 화면 엔진(engine)을 감싸는 얇은 컴포넌트. 비율 맞춤과 세로 회전 안내는 PaperShell이 맡는다. */
export function Play({ onOpenParentGate, covered = false }: PlayProps) {
  const stageRef = useRef<HTMLDivElement>(null)
  const viewsRef = useRef<HTMLDivElement>(null)
  const appRef = useRef<ReturnType<typeof createEngine> | null>(null)
  const openGateRef = useRef(onOpenParentGate)
  // 세로 안내에서도 홈에 서 있는 친구가 말한다. 친구 자료가 생겨 친구가 없을 수 있게 되면, 그때는 비워 토끼 친구가 말하게 한다
  const speaker = friendOf(usePlay((s) => homeFriend(s.vars).id), usePlay((s) => homeFriend(s.vars).name))
  const { id, name: friend, key } = speaker
  /** 구름에서 홈으로 가는 중이다. 그사이 온 책이 책장으로 데려가지 않게 읽기를 미룬다 */
  const leaving = usePlay((s) => s.leaving)
  const cloud = usePlay((s) => s.leaving ?? s.cloud)
  const drawing = usePlay((s) => s.drawings.get(id))
  const hidden = useSyncExternalStore(watchHidden, () => document.hidden)
  /** 태블릿을 세워 들었거나 다른 앱으로 나가 화면을 보고 있지 않다 */
  const portrait = useIsPortrait()
  const away = portrait || hidden
  const name = useParams()['*']
  const { search } = useLocation()
  const dev = import.meta.env.DEV && new URLSearchParams(search).get('dev') === '1'
  /** 개발용 버튼으로 바꾼 횟수. 바꾸면 홈부터 다시 연다 */
  const [changes, setChanges] = useState(0)
  const child = useSession((state) => (state.profile as { id: string } | null)?.id)
  const resumed = usePlay((state) => state.resumed)
  /** 아이가 바뀌어 화면을 새로 연 횟수 */
  const [turn, setTurn] = useState(0)
  const [lastChild, setLastChild] = useState(child)
  if (child !== lastChild) {
    setLastChild(child)
    // 앱이 지난번 아이를 늦게 찾은 것이면 보던 화면을 그대로 둔다
    if (lastChild || child !== resumed) setTurn((n) => n + 1)
  }
  /** 세션이 비워진 횟수. 고른 아이가 없으면 아이 번호만으로는 로그아웃을 알 수 없다 */
  const [resets, setResets] = useState(0)
  const story = usePlay((state) => state.stage)
  const screen = resolveScreen(name, import.meta.env.DEV)
  // 버튼을 누른 뒤 주소의 화면이 바뀌거나 미리보기를 벗어나면, 홈이 아니라 주소의 화면을 연다
  const place = `${screen} ${dev}`
  const [lastPlace, setLastPlace] = useState(place)
  if (place !== lastPlace) {
    setLastPlace(place)
    setChanges(0)
  }
  const idle = usePlay((state) => IDLE.includes(state.cur))
  const saved = useSavedChild(idle && !child && !covered)
  const books = useBooks(child, saved, covered || !!leaving, usePlay((state) => state.cur === HOME), usePlay((state) => state.cur === BARE_SHELF), keep)

  useEffect(() => {
    openGateRef.current = onOpenParentGate
  }, [onOpenParentGate])

  useEffect(() => {
    const reset = () => setResets((n) => n + 1)
    const offEnd = subscribeToSessionEnd(reset)
    const offClear = useSession.subscribe((now, before) => {
      if (now.friendPicks === NO_PICKS && before.friendPicks !== NO_PICKS) reset()
    })
    return () => {
      offEnd()
      offClear()
    }
  }, [])

  useEffect(() => {
    const stage = stageRef.current
    const views = viewsRef.current
    if (!stage || !views) return
    const app = createEngine({
      stage,
      views,
      onOpenParentGate: () => openGateRef.current(),
    })
    appRef.current = app
    app.open(changes ? HOME : screen)
    return app.dispose
    // 아이 화면을 연 채 아이가 바뀌거나 로그아웃하면 새로 열어, 앞 아이의 친구와 그림이 남지 않게 한다
  }, [screen, turn, resets, changes])

  // 앱을 새로 만든 뒤에도 알려야 하므로 위의 효과보다 뒤에 둔다
  useEffect(() => appRef.current?.hold(away), [away, screen, turn, resets, changes])
  useEffect(() => appRef.current?.setBooks(books), [books, screen, turn, resets, changes])

  const file = `${HOME_BASE}friend${key ? `-${key}` : ''}.webp`
  const image = useMemo(() => (drawing ? portrait ? standUrl(drawing) : '' : file), [drawing, portrait, file])

  return (
    <div aria-hidden={covered || undefined} inert={covered}>
      <PaperShell friend={image ? { name: friend, image } : undefined}>
        <div ref={stageRef} data-testid="kid-stage" inert={!!cloud} className={`absolute inset-0 touch-none overflow-hidden text-[var(--text-primary)] select-none ${cloud ? 'kid-asleep' : ''}`}>
          {story && <div className="absolute inset-0 flex"><StoryStage {...story} /></div>}
          <div ref={viewsRef} className="absolute inset-0" />
          <HotSpots />
          <Waiting />
          <Toast />
        </div>
        {/* 무대 밖에 두어 누른 것이 뒤의 화면에 전해지지 않게 한다 */}
        <RestingCloud cloud={cloud} friend={speaker} drawing={drawing} shelf={usePlay((s) => s.cur === SHELF || s.cur === BARE_SHELF)} telling={() => !!appRef.current?.telling()} going={!!leaving} onHome={() => appRef.current?.goHome()} />
      </PaperShell>
      {import.meta.env.DEV && <TypeAnswer onAnswer={(text) => appRef.current?.type(text)} />}
      {dev && <DevBar onChange={() => setChanges((n) => n + 1)} />}
    </div>
  )
}
