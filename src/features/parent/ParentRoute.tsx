import { lazy, Suspense, useEffect, useState } from 'react'
import { currentProvider, endSession, sessionRevision, startSession, subscribeToSessionEnd } from '../../api/access'
import { forgetBooks, markBookRemoved, setPendingBookDelete, setPendingProfileDelete, setPendingSafety, useSession } from '../../stores/session'
import { BookReader } from './BookReader'
import type { ChildProfile } from './ChildProfiles'
import { ParentGateLoginFlow } from './ParentGateLoginFlow'
import { ParentOnboarding } from './ParentOnboarding'
import { defaultSettingsClient } from './settings'
import { voiceClient } from './voiceClient'
import type { ParentLoginClient } from './loginClient'

const ParentMain = lazy(() => import('./ParentMain').then(module => ({ default: module.ParentMain })))

type Props = {
  onExitToKidMode: () => void
  onPreviewStory: () => void
  loginClient?: ParentLoginClient
}
type Entry = { screen: 'gate' | 'login' | 'onboarding' }
  | { screen: 'main'; profiles: readonly ChildProfile[]; first: boolean }
const providerNames = { kakao: '카카오', google: 'Google', naver: '네이버' }

function forgetChild(id: string) {
  setPendingProfileDelete(id, false)
  setPendingBookDelete(id, null)
  forgetBooks(id)
  setPendingSafety(id, null)
}

export function ParentRoute({ onExitToKidMode, onPreviewStory, loginClient }: Props) {
  const [entry, setEntry] = useState<Entry>({ screen: 'gate' })
  const previous = useSession(s => (s.profile as ChildProfile | null)?.id)
  const gate = () => setEntry({ screen: 'gate' })
  const onboarding = () => setEntry({ screen: 'onboarding' })

  useEffect(() => subscribeToSessionEnd(() => {
    setEntry({ screen: 'login' })
  }), [])

  if (entry.screen === 'onboarding') {
    return <ParentOnboarding previousChildId={previous} onBack={gate} onPreview={onPreviewStory}
      onReady={(destination, profiles) => {
        const { pendingProfileDeletes, pendingSafety } = useSession.getState()
        for (const id of pendingProfileDeletes) {
          if (!profiles.some(child => child.id === id)) forgetChild(id)
        }
        const profile = destination.screen === 'W-21' && !pendingProfileDeletes.has(destination.childId)
          ? profiles.find(child => child.id === destination.childId) ?? null : null
        if (profile && profile.filterLevel === pendingSafety.get(profile.id)) setPendingSafety(profile.id, null)
        useSession.setState({ profile, safetyMode: profile?.filterLevel ?? null })
        setEntry({ screen: 'main', profiles, first: destination.screen === 'W-20' })
      }} />
  }

  const provider = currentProvider()
  const revision = sessionRevision()
  // 서버 로그아웃 연동 전에는 확인창이 닫히고 미리듣기 자원이 정리된 뒤 기기 세션만 끝낸다.
  const signOut = () => endSession(revision)
  if (entry.screen === 'main' && provider) {
    return <Suspense fallback={<p role="status">부모 화면을 열고 있어요.</p>}>
      <ParentMain profiles={entry.profiles} provider={provider} voiceClient={voiceClient}
        settingsClient={{ ...defaultSettingsClient, localOnly: true }}
        onLoggedOut={signOut} onAccountDeleted={signOut}
        firstRegistration={entry.first} onSkipRegistration={onExitToKidMode}
        onProfilesChange={profiles => setEntry({ screen: 'main', profiles, first: false })}
        BookReader={BookReader} onBookDeleted={markBookRemoved} onDeleted={forgetChild}
        onExitToKidMode={onExitToKidMode} />
    </Suspense>
  }

  return <ParentGateLoginFlow key={entry.screen} initialScreen={entry.screen === 'login' ? 'W-19' : 'W-18'}
    onVerified={provider ? onboarding : undefined} loginClient={loginClient}
    onPreviewStory={onPreviewStory} onExitToKidMode={onExitToKidMode}
    onLoginSuccess={({ accessToken, provider }) => {
      if (!startSession(accessToken, providerNames[provider])) return gate()
      onboarding()
    }} />
}
