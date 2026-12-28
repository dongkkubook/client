// 앱을 다시 켜면 지난번에 고른 아이로 이어 간다. 동의와 아이 목록은 서버에서 다시 확인한다.
import { useEffect } from 'react'
import { currentAccess } from '../../api/access'
import { savedChildId, useSession } from '../../stores/session'
import { onboardingClient } from '../parent/login/onboardingClient'
import { childDestination } from '../parent/login/ParentOnboarding'
import { useKid } from './kidStore'

/** waiting은 아이를 아직 고르지 않았고, 골라도 하던 놀이가 끊기지 않는 때 */
export function useSavedChild(waiting: boolean) {
  useEffect(() => {
    if (!waiting || !currentAccess()) return
    let request: AbortController | undefined
    const read = async () => {
      request?.abort()
      const { signal } = (request = new AbortController())
      try {
        if (!(await onboardingClient.readConsent(signal))) return
        const children = await onboardingClient.listChildren(signal)
        if (signal.aborted) return
        const { pendingProfileDeletes } = useSession.getState()
        const left = children.filter(({ id }) => !pendingProfileDeletes.has(id))
        const to = childDestination(left.map(({ id }) => id), savedChildId())
        const profile = to.screen === 'W-21' && left.find(({ id }) => id === to.childId)
        if (!profile) return
        // 부모가 고른 아이와 구별되게 먼저 적는다
        useKid.setState({ resumed: profile.id })
        useSession.setState({ profile, safetyMode: profile.filterLevel })
      } catch {
        // 인터넷이 돌아오면 다시 읽는다
      }
    }
    void read()
    window.addEventListener('online', read)
    return () => {
      request?.abort()
      window.removeEventListener('online', read)
    }
  }, [waiting])
}
