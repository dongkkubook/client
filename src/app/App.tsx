import { useEffect, useRef, useState } from 'react'
import { Route, Routes, useLocation, useNavigate } from 'react-router-dom'
import { hasLogin, subscribeToSessionEnd } from '../api/access'
import { loadedScreen, loadingScreen } from '../features/home'
import StoryStage from '../stages/story/StoryStage'
import { Play } from './Play'
import { ParentMode } from '../features/parent'
import { usePlay } from './store'
import { sampleScene } from '../stages/story/scenes/sample'

const FOCUSABLE = 'a[href],button:not(:disabled),input:not(:disabled):not([type="hidden"]),select:not(:disabled),textarea:not(:disabled),[tabindex]:not([tabindex="-1"])'

const LOADING = [null, loadingScreen, loadedScreen]
/** 개발 중에는 토큰 없이도 화면을 볼 수 있게 막지 않는다 */
const mustLogin = () => !hasLogin() && !import.meta.env.DEV

export default function App() {
  const navigate = useNavigate()
  const { pathname, search, hash, state } = useLocation()
  /** 로그인할 때까지 아이 화면을 막는다 */
  const [locked, setLocked] = useState(mustLogin)
  const loaded = usePlay((play) => !LOADING.includes(play.cur))
  const opened = Boolean(state?.parent)
  const parentOpen = opened || (locked && loaded)
  const popupRef = useRef<HTMLDivElement>(null)
  const openerRef = useRef<HTMLElement | null>(null)
  const closingRef = useRef(false)

  function openParentGate() {
    if (parentOpen) return
    // Play가 inert로 바뀌며 초점이 빠지기 전에 연 버튼을 기억한다
    openerRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null
    navigate({ pathname, search, hash }, { state: { parent: true } })
  }

  function closeParentGate() {
    // 뒤로 가기는 조금 늦게 반영된다. 그사이 또 눌러도 앱 밖까지 물러나지 않게 한 번만 듣는다
    if (closingRef.current) return
    setLocked(mustLogin())
    if (!opened) return
    closingRef.current = true
    navigate(-1)
  }

  useEffect(() => subscribeToSessionEnd(() => setLocked(mustLogin())), [])

  useEffect(() => {
    closingRef.current = false
    if (!parentOpen) {
      const opener = openerRef.current
      openerRef.current = null
      if (opener?.isConnected && !opener.closest('[inert],[aria-hidden="true"]')) opener.focus()
      return
    }
    const dialog = popupRef.current
    if (!dialog) return
    const first = Array.from(dialog.querySelectorAll<HTMLElement>(FOCUSABLE)).find((el) => !el.closest('[hidden],[inert]'))
    ;(first ?? dialog).focus()
  }, [parentOpen])

  return (
    <Routes>
      {import.meta.env.DEV && (
        <Route
          path="/stage"
          element={
            <main className="flex min-h-dvh flex-col bg-[var(--border-scenery)] text-[var(--kids-ink-espresso)]">
              <StoryStage scene={sampleScene} />
            </main>
          }
        />
      )}
      <Route
        path="/*"
        element={
          <>
            <Play onOpenParentGate={openParentGate} covered={parentOpen} />
            {parentOpen && (
              <div ref={popupRef} role="dialog" aria-modal="true" aria-label="부모 모드" tabIndex={-1} className="parent-popup fixed inset-0 z-30 outline-none">
                <ParentMode loginFirst={locked} onClose={closeParentGate} />
              </div>
            )}
          </>
        }
      />
    </Routes>
  )
}
