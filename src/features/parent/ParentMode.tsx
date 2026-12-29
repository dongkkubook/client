import { useEffect, useState } from 'react'
import { logout } from '../../api/authClient'
import { ApiError, apiRequest } from '../../api/request'
import { currentProvider, endSession, sessionRevision, startSession, subscribeToSessionEnd } from '../../api/access'
import { savedChildId, setFriendPick, setPendingBookDelete, setPendingProfileDelete, setPendingSafety, useSession } from '../../stores/session'
import type { ParentLoginClient } from './login/loginClient'
import { ParentOnboarding } from './login/ParentOnboarding'
import { ParentGateLoginFlow } from './ParentGateLoginFlow'
import { ParentMain } from './ParentMain'
import type { ChildProfile } from '../../api/profileClient'
import type { SettingsClient } from './settings/settings'
import { createContentSession } from './settings/useClearContents'
import { voiceClient } from './voice/voiceClient'

export interface ParentModeProps {
  onClose: () => void
  /** 로그인하지 않고 먼저 둘러보기로 했을 때 */
  onLookAround?: () => void
  loginClient?: ParentLoginClient
}

type Entry = { screen: 'gate' | 'login' | 'onboarding' }
  | { screen: 'main'; profiles: readonly ChildProfile[] }

const providerNames = { kakao: '카카오', google: 'Google', naver: '네이버' }
// 매 렌더마다 새 객체를 만들면 설정 화면이 열린 확인창을 닫는다.
const settingsClient: SettingsClient = {
  logout,
  async clearContents(signal) {
    const result = await apiRequest('/v1/me/contents', { method: 'DELETE', signal })
    if (result !== undefined) throw new ApiError('INVALID_RESPONSE')
  },
}

let content: { revision: number; session: ReturnType<typeof createContentSession> } | undefined
/** 로그인 한 번에 하나. 팝업을 닫았다 열어도 모두 삭제의 결과 확인이 이어진다 */
function contentSessionOf(revision: number) {
  if (content?.revision === revision) return content.session
  const ended = new AbortController()
  const unsubscribe = subscribeToSessionEnd(() => {
    ended.abort()
    unsubscribe()
  })
  content = { revision, session: createContentSession(`login-${revision}`, ended.signal) }
  return content.session
}

function forgetChild(id: string) {
  setPendingProfileDelete(id, false)
  setPendingBookDelete(id, null)
  setPendingSafety(id, null)
  setFriendPick(id, null)
}

export function ParentMode({ onClose, onLookAround = onClose, loginClient }: ParentModeProps) {
  const [entry, setEntry] = useState<Entry>({ screen: 'gate' })
  const previous = useSession(s => (s.profile as ChildProfile | null)?.id) ?? savedChildId()
  const gate = () => setEntry({ screen: 'gate' })
  const onboarding = () => setEntry({ screen: 'onboarding' })

  useEffect(() => subscribeToSessionEnd(() => {
    setEntry(current => current.screen === 'gate' ? current : { screen: 'login' })
  }), [])

  if (entry.screen === 'onboarding') {
    return <ParentOnboarding previousChildId={previous} onBack={gate} onPreview={onClose}
      onReady={(destination, profiles) => {
        const { pendingProfileDeletes, pendingSafety } = useSession.getState()
        for (const id of pendingProfileDeletes) {
          if (!profiles.some(child => child.id === id)) forgetChild(id)
        }
        for (const child of profiles) {
          if (child.filterLevel === pendingSafety.get(child.id)) setPendingSafety(child.id, null)
        }
        const profile = destination.screen === 'W-21' && !pendingProfileDeletes.has(destination.childId)
          ? profiles.find(child => child.id === destination.childId) ?? null : null
        useSession.setState({ profile, safetyMode: profile?.filterLevel ?? null })
        setEntry({ screen: 'main', profiles })
      }} />
  }

  const provider = currentProvider()
  const revision = sessionRevision()
  const signOut = () => endSession(revision)
  if (entry.screen === 'main' && provider) {
    return <ParentMain profiles={entry.profiles} provider={provider} initialTab="W-23"
      settingsClient={settingsClient} contentSession={contentSessionOf(revision)} voiceClient={voiceClient} onLoggedOut={signOut} onAccountDeleted={signOut}
      onProfilesChange={profiles => setEntry({ screen: 'main', profiles })}
      onExitToKidMode={onClose} />
  }

  return <ParentGateLoginFlow key={entry.screen} initialScreen={entry.screen === 'login' ? 'W-19' : 'W-18'}
    onVerified={provider ? onboarding : undefined} loginClient={loginClient}
    onPreviewStory={onLookAround} onExitToKidMode={onClose}
    onLoginSuccess={({ accessToken, refreshToken, provider }) => {
      if (!startSession(accessToken, providerNames[provider], refreshToken)) return gate()
      onboarding()
    }} />
}
