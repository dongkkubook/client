import { profileClient } from './profileClient'
import { profileRequest } from '../profileRequest'
import { createId as createProfileId } from '../createId'
import { useEffect, useEffectEvent, useRef, useState } from 'react'
import { PaperShell } from '../../../components/paper'
import { setFriendPick, setPendingBookDelete, setPendingProfileDelete, setPendingSafety, useSession, type SafetyLevel } from '../../../stores/session'
import { ProfileEditor, ProfileList } from './ProfileViews'

/** 화면 모델. API 연동 시 filter_level을 filterLevel로 매핑하고, 아바타가 없으면 기본 토끼를 표시한다. */
export interface ChildProfile {
  readonly id: string
  readonly nickname: string
  readonly age: 5 | 6 | 7
  readonly avatar?: 'rabbit' | 'dino'
  readonly filterLevel: SafetyLevel
}
type Fields = Pick<ChildProfile, 'nickname' | 'age'>
export interface ProfileClient {
  list(signal: AbortSignal): Promise<readonly ChildProfile[]>
  create(input: Fields & { id: string }, signal: AbortSignal): Promise<ChildProfile>
  update(id: string, input: Fields & { applyAgeDefault?: true }, signal: AbortSignal): Promise<ChildProfile>
  /** 전송 전 오류와 명확한 거절은 failed로 반환하고, 처리 결과가 불확실하면 예외를 던진다. */
  remove(id: string, signal: AbortSignal): Promise<'deleted' | 'failed'>
}

interface Props {
  profiles: readonly ChildProfile[]
  client?: ProfileClient
  listState?: { status: 'loading' } | { status: 'error'; retry: () => void }
  initialScreen?: 'W-20' | 'W-20A' | 'W-20E'
  onProfilesChange: (profiles: readonly ChildProfile[]) => void
  onSelectChild: (child: ChildProfile) => void
  onExitToKidMode?: () => void
  onCancelSelection?: () => void
  onSkipLater: () => void
  onDeleted?: (id: string) => void
}

type Operation = 'save' | 'delete' | 'retry' | 'verify'
type Editor = { child?: ChildProfile; first?: boolean; deleting?: boolean }

export function ChildProfiles({ profiles, listState, initialScreen, client = profileClient, onProfilesChange, onSelectChild,
  onExitToKidMode, onSkipLater, onCancelSelection, onDeleted }: Props) {
  const [editor, setEditor] = useState<Editor | null>(() => {
    if (initialScreen === 'W-20E' && profiles.length) return { child: profiles[0], deleting: true }
    if (initialScreen === 'W-20') return profiles.length ? { child: profiles[0] } : { first: true }
    return null
  })
  const activeId = useSession(s => (s.profile as ChildProfile | null)?.id)
  const pendingDeletes = useSession(s => s.pendingProfileDeletes)
  const [operation, setOperation] = useState<Operation | null>(null)
  const [listed, setListed] = useState(false)
  const pending = operation !== null
  const [failed, setFailed] = useState(false)
  const request = useRef<AbortController | null>(null)
  const createId = useRef<string | null>(null)
  useEffect(() => () => request.current?.abort(), [])

  function changeEditor(next: Editor | null) {
    setFailed(false)
    setEditor(next)
  }

  function select(profile: ChildProfile) {
    useSession.setState({ profile, safetyMode: profile.filterLevel })
    onSelectChild(profile)
  }

  async function register(fields: Fields, current: readonly ChildProfile[], signal: AbortSignal) {
    if (!createId.current) {
      createId.current = createProfileId()
      return client.create({ ...fields, id: createId.current }, signal)
    }
    const id = createId.current
    const saved = current.find(p => p.id === id) ?? await client.create({ ...fields, id }, signal)
    signal.throwIfAborted()
    // 조회 직후 첫 요청이 완료되면 같은 ID의 등록 응답에도 이전 값이 올 수 있다.
    if (saved.age !== fields.age) return client.update(id, { ...fields, applyAgeDefault: true }, signal)
    if (saved.nickname !== fields.nickname) return client.update(id, fields, signal)
    return saved
  }

  async function runRequest(kind: Operation, action: (signal: AbortSignal) => Promise<void>) {
    if (request.current) return
    const controller = new AbortController()
    const { signal } = controller
    request.current = controller
    setOperation(kind)
    setFailed(false)
    try {
      await action(signal)
    } catch {
      if (!signal.aborted) setFailed(true)
    } finally {
      request.current = null
      if (!signal.aborted) setOperation(null)
    }
  }

  function finishDeletion(id: string) {
    setPendingProfileDelete(id, false)
    if (id === (useSession.getState().profile as ChildProfile | null)?.id) useSession.setState({ profile: null, safetyMode: null })
    setPendingSafety(id, null)
    setPendingBookDelete(id, null)
    setFriendPick(id, null)
    onDeleted?.(id)
  }

  // 조회가 삭제보다 먼저 끝날 수 있으므로 목록에서 사라진 아이만 정리한다.
  async function refreshProfiles(signal: AbortSignal, leaving = false) {
    const latest = await profileRequest(signal, s => client.list(s)).catch(() => null)
    if (signal.aborted) return null
    setListed(!!latest)
    if (!latest) return null
    const remaining = new Set(latest.map(p => p.id))
    const deleted = [...useSession.getState().pendingProfileDeletes].filter(id => !remaining.has(id))
    if (leaving || deleted.length) {
      deleted.forEach(finishDeletion)
      onProfilesChange(latest)
      if (editor?.child && deleted.includes(editor.child.id)) changeEditor(null)
    }
    return latest
  }

  function verifyOnly() {
    return runRequest('verify', async signal => { await refreshProfiles(signal) })
  }

  const reconnect = useEffectEvent(() => {
    if (pendingDeletes.size && !listState && (!editor || (editor.child && pendingDeletes.has(editor.child.id)))) {
      void verifyOnly()
    }
  })
  useEffect(() => {
    const online = () => reconnect()
    window.addEventListener('online', online)
    return () => window.removeEventListener('online', online)
  }, [])

  // W-20E에서 보호자가 직접 확정했을 때만 DELETE를 보낸다.
  function removeProfile({ id }: ChildProfile) {
    const retry = useSession.getState().pendingProfileDeletes.has(id)
    return runRequest(retry ? 'retry' : 'delete', async signal => {
      const current = retry ? await refreshProfiles(signal) : profiles
      if (signal.aborted || !current?.some(p => p.id === id)) return
      if (!retry) setPendingProfileDelete(id, true)
      const result = await profileRequest(signal, s => client.remove(id, s)).catch(() => 'unknown' as const)
      if (signal.aborted) return
      if (result === 'deleted') {
        finishDeletion(id)
        onProfilesChange(current.filter(p => p.id !== id))
        changeEditor(null)
      } else if (result === 'failed' && !retry) {
        setPendingProfileDelete(id, false)
        setFailed(true)
      } else {
        // 재요청이 거절돼도 이전 요청의 처리 결과는 확실하지 않다.
        await refreshProfiles(signal)
      }
    })
  }

  function submit(fields?: Fields, leave?: () => void) {
    if (!editor || request.current) return
    const { child, deleting, first } = editor
    if (child && deleting) return removeProfile(child)
    // 등록 결과를 모르는 아이가 있다. 화면을 나가도 ID를 남겨 다음 등록 때 이어서 확인한다.
    const uncertain = !child && createId.current !== null
    if (leave && !uncertain) return leave()
    return runRequest('save', async signal => {
      // 등록 결과가 불확실하면 재시도와 화면 이탈 모두 목록 확인이 먼저다.
      const current = uncertain ? await refreshProfiles(signal, !!leave) : profiles
      if (signal.aborted) return
      if (!current) return leave ? leave() : setFailed(true)
      if (leave) {
        createId.current = null
        leave()
        return
      }
      if (fields) {
        const saved = child
          ? await client.update(child.id, fields, signal)
          : await register(fields, current, signal)
        if (signal.aborted) return
        onProfilesChange(current.some(p => p.id === saved.id)
          ? current.map(p => p.id === saved.id ? saved : p)
          : [...current, saved])
        if (saved.id === activeId) useSession.setState({ profile: saved })
        if (!child) createId.current = null
        if (first) select(saved)
      }
      changeEditor(null)
    })
  }

  if (listState) return <PaperShell>
    <div data-screen="W-20A" className="grid size-full place-content-center gap-6 text-center text-2xl font-bold">
      {listState.status === 'loading' ? <p role="status">아이 목록을 불러오고 있어요.</p> : <>
        <p role="alert" className="text-[var(--parent-danger-ink)]">! 아이 목록을 불러오지 못했어요.</p>
        <button className="parent-btn-cream rounded-2xl p-4" onClick={listState.retry}>다시 시도</button>
      </>}
    </div>
  </PaperShell>

  return <PaperShell>
    {editor ? <ProfileEditor {...editor} pending={pending} failed={failed}
      deleteUnknown={operation !== 'delete' && !!editor.child && pendingDeletes.has(editor.child.id)}
      verifying={operation === 'verify'} listed={listed}
      onVerify={verifyOnly}
      onBack={() => submit(undefined, editor.first && onExitToKidMode ? onExitToKidMode : () => changeEditor(null))}
      onSkip={() => submit(undefined, onSkipLater)}
      onDeletePrompt={deleting => changeEditor({ ...editor, deleting })} onSubmit={submit} />
      : <ProfileList profiles={profiles} onSelect={select} onEdit={child => changeEditor({ child, deleting: !!child && pendingDeletes.has(child.id) })}
          pendingDeletes={pendingDeletes} pending={pending} listed={listed} onVerify={verifyOnly}
          onExit={onExitToKidMode} onCancel={activeId && pendingDeletes.has(activeId) ? undefined : onCancelSelection} />}
  </PaperShell>
}
