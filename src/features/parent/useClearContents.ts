import { useLayoutEffect, useRef, useState } from 'react'
import { createStore, useStore } from 'zustand'
import { useSession } from '../../stores/session'
import { createId } from './createId'
import { profileRequest } from './profileRequest'
import type { ContentSnapshot, SettingsClient } from './settings'

type Phase = 'idle' | 'sending' | 'unknown' | 'checking' | 'refreshing' | 'retry' | 'done' | 'failed' | 'offline'
type State = { phase: Phase; generation: number; books?: ContentSnapshot['books'] }
/** 호스트가 인증마다 한 번 생성한다. 재연결 시 유지하고 계정 전환·재로그인 전 signal을 중단한다. */
export function createContentSession(accountId: string, signal: AbortSignal) {
  const store = createStore<State>(() => ({ phase: 'idle', generation: 0 }))
  return Object.freeze({ accountId, signal, store, key: createId(), seen: new Map<string, number>() })
}

export function useClearContents(client?: SettingsClient, owner?: ReturnType<typeof createContentSession>,
  profiles?: readonly { id: string }[], invalidate?: () => void) {
  const [local] = useState(() => createContentSession('', new AbortController().signal))
  const { store: session, seen } = owner ?? local
  const snapshot = useStore(session)
  const { phase, generation } = snapshot
  const lifetime = useRef<AbortController | null>(null)
  useLayoutEffect(() => {
    const controller = new AbortController()
    lifetime.current = controller
    return () => controller.abort()
  }, [session, lifetime])

  const pending = phase === 'sending' || phase === 'checking' || phase === 'refreshing'
  const locked = pending || phase === 'unknown' || phase === 'retry'
  const update = (phase: Phase) => session.setState({ phase })

  async function run() {
    if (pending || session.getState() !== snapshot) return
    if (!lifetime.current || lifetime.current.signal.aborted) return
    if (!client?.clearContents || !client.onContentsCleared || !invalidate ||
      !owner?.accountId.trim() || !profiles || owner.signal.aborted) {
      if (!locked) update('offline')
      return
    }
    const signal = AbortSignal.any([lifetime.current.signal, owner.signal])
    const { clearContents, checkClearResult, onContentsCleared } = client
    if (phase !== 'retry') {
      const checking = phase === 'unknown'
      update(checking ? 'checking' : 'sending')
      try {
        const result = checking
          ? await profileRequest(signal, s => checkClearResult?.call(client, s) ?? Promise.resolve('unknown'))
          : await profileRequest(signal, s => clearContents.call(client, s))
        if (signal.aborted) return update('unknown')
        if (result === 'notApplied') return update('failed')
        if (checking ? result !== 'cleared' : result !== undefined) return update('unknown')
      } catch {
        // TIMEOUT, NETWORK_ERROR, 5xx 및 후속 인증 실패는 미적용 증거가 아니다.
        return update('unknown')
      }
      session.setState({ generation: generation + 1, phase: 'refreshing' })
      useSession.setState({ voiceId: null })
    } else update('refreshing')

    try {
      if (phase !== 'retry') invalidate()
      const next = session.getState().generation
      const data = await profileRequest(signal, s => onContentsCleared.call(client, s, next))
      const fresh = (ids: ReadonlySet<string> | undefined, childId?: string) =>
        ids instanceof Set && [...ids].every(id => !seen.has(JSON.stringify([childId, id])))
      if (signal.aborted || data?.generation !== next || !fresh(data.voices) ||
        profiles.some(child => !fresh(data.books.get(child.id), child.id))) return update('retry')
      data.voices.forEach(id => seen.set(JSON.stringify([undefined, id]), next))
      profiles.forEach(child => data.books.get(child.id)?.forEach(id => seen.set(JSON.stringify([child.id, id]), next)))
      const remaining = [...useSession.getState().pendingBookDeletes].filter(([id, pending]) =>
        data.books.get(id)?.has(pending.bookId) !== false)
      useSession.setState({ pendingBookDeletes: new Map(remaining) })
      session.setState({ phase: 'done', books: data.books })
    } catch {
      update('retry')
    }
  }

  function accept({ id }: { id: string }, childId?: string, confirmedWrite = false) {
    if (generation !== session.getState().generation || owner?.signal.aborted) return false
    if (phase === 'refreshing' || phase === 'retry') return false
    if (childId && snapshot.books?.get(childId)?.has(id) === false) return false
    const key = JSON.stringify([childId, id])
    if (!seen.has(key) && (childId !== undefined || generation === 0 || confirmedWrite)) seen.set(key, generation)
    return seen.get(key) === generation
  }

  function dismiss() {
    if (session.getState() === snapshot && !locked) update('idle')
  }

  return { phase, generation, pending, locked, run, dismiss, accept }
}
