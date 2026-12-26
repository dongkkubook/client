import { useLayoutEffect, useRef, useState } from 'react'
import { createStore, useStore } from 'zustand'
import { ApiError } from '../../../api/request'
import { useSession } from '../../../stores/session'
import { createId } from '../createId'
import { profileRequest } from '../profileRequest'
import type { SettingsClient } from './settings'

type Phase = 'idle' | 'sending' | 'checking' | 'unknown' | 'retry' | 'ready' | 'empty' | 'done' | 'failed'
type State = { phase: Phase; confirmed: boolean; cleared: boolean; reconfirm: boolean }
/** 같은 인증 세션에서 화면을 다시 열어도 삭제 상태는 유지한다. */
export function createContentSession(accountId: string, signal: AbortSignal) {
  const store = createStore<State>(() => ({ phase: 'idle', confirmed: false, cleared: false, reconfirm: false }))
  return Object.freeze({ accountId, signal, store, key: createId() })
}

export function useClearContents(client?: SettingsClient, owner?: ReturnType<typeof createContentSession>,
  refresh?: (signal: AbortSignal) => Promise<boolean>, invalidate?: () => void) {
  const [local] = useState(() => createContentSession('', new AbortController().signal))
  const session = (owner ?? local).store
  const snapshot = useStore(session)
  const { phase, confirmed, cleared, reconfirm } = snapshot
  const lifetime = useRef<AbortController | null>(null)
  useLayoutEffect(() => {
    const controller = new AbortController()
    lifetime.current = controller
    return () => controller.abort()
  }, [session])

  const pending = phase === 'sending' || phase === 'checking'
  const connected = !!(client?.clearContents && owner?.accountId.trim() && !owner.signal.aborted && refresh && invalidate)
  const canDelete = connected && (phase === 'idle' || phase === 'failed' || phase === 'done' || phase === 'ready')
  const canRefresh = phase === 'unknown' || phase === 'empty' || phase === 'retry'
  const update = (phase: Phase) => session.setState({ phase })

  async function run(action: 'delete' | 'refresh', reconfirmed = false) {
    if (session.getState() !== snapshot || !owner || !lifetime.current || !refresh) return
    if (action === 'delete' ? !canDelete || reconfirm !== reconfirmed : !canRefresh) return
    const signal = AbortSignal.any([lifetime.current.signal, owner.signal])
    if (signal.aborted) return
    if (action === 'delete') {
      if (!client?.clearContents || !invalidate) return
      const { clearContents } = client
      session.setState({ phase: 'sending', confirmed: false })
      try {
        const result = await profileRequest(signal, s => clearContents.call(client, s))
        if (signal.aborted) return update('unknown')
        if (result === 'notApplied') return update('failed')
        if (result !== undefined) return update('unknown')
      } catch (error) {
        const rejected = error instanceof ApiError && [400, 401, 403, 404, 422, 429].includes(error.status)
        const unsent = error instanceof ApiError && error.status === 0 &&
          (error.code === 'LOGIN_REQUIRED' || error.code === 'INVALID_API_URL')
        return update(!signal.aborted && (rejected || unsent) ? 'failed' : 'unknown')
      }
      session.setState({ confirmed: true, cleared: true, reconfirm: false })
      useSession.setState({ voiceId: null })
    }
    update('checking')
    try {
      if (action === 'delete') invalidate?.()
      const remaining = await profileRequest(signal, refresh)
      if (signal.aborted) return update('retry')
      if (session.getState().confirmed) update('done')
      else if (remaining) session.setState({ phase: 'ready', reconfirm: true })
      else update('empty')
    } catch {
      update('retry')
    }
  }

  return { phase, confirmed, cleared, pending, connected, canDelete, canRefresh, reconfirm, run,
    dismiss: () => { if (phase === 'done') update('idle') } }
}
