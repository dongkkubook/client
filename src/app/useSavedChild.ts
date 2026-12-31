// 앱을 다시 켜면 지난번에 고른 아이로 이어 간다. 동의와 아이 목록은 서버에서 다시 확인한다.
import { useCallback, useEffect, useState } from 'react'
import { hasLogin, sessionRevision } from '../api/access'
import { passing } from '../api/offline'
import { savedChildId, useSession } from '../stores/session'
import { onboardingClient } from '../api/onboardingClient'
import { childDestination } from '../stores/childDestination'
import { usePlay } from './store'

/** 이어 갈 아이. 동의하지 않았거나 누구인지 정할 수 없으면 없다 */
async function findChild(signal: AbortSignal) {
  if (!(await onboardingClient.readConsent(signal))) return
  const children = await onboardingClient.listChildren(signal)
  const { pendingProfileDeletes } = useSession.getState()
  const left = children.filter(({ id }) => !pendingProfileDeletes.has(id))
  const to = childDestination(left.map(({ id }) => id), savedChildId())
  return to.screen === 'W-21' ? left.find(({ id }) => id === to.childId) : undefined
}
type Found = Awaited<ReturnType<typeof findChild>>

/** waiting은 아이를 아직 고르지 않았고, 골라도 하던 놀이가 끊기지 않는 때 */
export function useSavedChild(waiting: boolean) {
  /** 이어 갈 아이가 있는지 서버에서 답을 들은 로그인. 다시 로그인하면 새로 묻는다 */
  const [answered, setAnswered] = useState<number>()
  const resume = useCallback((profile: Found) => {
    setAnswered(sessionRevision())
    if (!profile) return
    // 부모가 고른 아이와 구별되게 먼저 적는다
    usePlay.setState({ resumed: profile.id })
    useSession.setState({ profile, safetyMode: profile.filterLevel })
  }, [])

  useEffect(() => {
    if (!waiting || !hasLogin()) return
    let request: AbortController | undefined
    const read = () => {
      request?.abort()
      const { signal } = (request = new AbortController())
      findChild(signal).then(
        (profile) => { if (!signal.aborted) resume(profile) },
        // 인터넷이 돌아오면 다시 읽는다
        (error) => { if (!signal.aborted && !passing(error)) setAnswered(sessionRevision()) },
      )
    }
    read()
    window.addEventListener('online', read)
    return () => {
      request?.abort()
      window.removeEventListener('online', read)
    }
  }, [waiting, resume])

  /** 로그인했는데 누가 쓰는지 아직 모른다 */
  return { unknown: hasLogin() && answered !== sessionRevision(), find: findChild, resume }
}
