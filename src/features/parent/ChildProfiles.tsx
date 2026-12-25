import { useEffect, useRef, useState } from 'react'
import { PaperShell } from '../../components/paper'
import { useSession } from '../../stores/session'
import { ProfileEditor, ProfileList } from './ProfileViews'

/** 화면 모델. API 연동 시 filter_level을 filterLevel로 매핑하고, 아바타가 없으면 기본 토끼를 표시한다. */
export interface ChildProfile {
  readonly id: string
  readonly nickname: string
  readonly age: 5 | 6 | 7
  readonly avatar?: 'rabbit' | 'dino'
  readonly filterLevel: 'respect_imagination' | 'balanced_protection' | 'active_protection'
}
type Fields = Pick<ChildProfile, 'nickname' | 'age'>
export interface ProfileClient {
  list(signal: AbortSignal): Promise<readonly ChildProfile[]>
  create(input: Fields & { id: string }, signal: AbortSignal): Promise<ChildProfile>
  update(id: string, input: Fields, signal: AbortSignal): Promise<ChildProfile>
  remove(id: string, signal: AbortSignal): Promise<void>
}

const LIST_TIMEOUT_MS = 9000

async function refreshProfiles(client: ProfileClient, signal: AbortSignal) {
  const timeout = new AbortController()
  const timer = setTimeout(() => timeout.abort(), LIST_TIMEOUT_MS)
  const lookup = AbortSignal.any([signal, timeout.signal])
  try {
    return await Promise.race([
      client.list(lookup),
      new Promise<never>((_, reject) => lookup.addEventListener('abort', () => reject(lookup.reason), { once: true })),
    ])
  } catch {
    return null
  } finally {
    clearTimeout(timer)
  }
}

interface Props {
  profiles: readonly ChildProfile[]
  client: ProfileClient
  listState?: { status: 'loading' } | { status: 'error'; retry: () => void }
  initialScreen?: 'W-20' | 'W-20A' | 'W-20E'
  onProfilesChange: (profiles: readonly ChildProfile[]) => void
  onSelectChild: (child: ChildProfile) => void
  onExitToKidMode?: () => void
  onCancelSelection?: () => void
  onSkipLater: () => void
  onDeleted: (id: string) => void
}

function createProfileId() {
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID()
  // HTTP로 접속한 태블릿에서는 randomUUID가 제공되지 않을 수 있다.
  const bytes = crypto.getRandomValues(new Uint8Array(16))
  bytes[6] = (bytes[6] & 0x0f) | 0x40
  bytes[8] = (bytes[8] & 0x3f) | 0x80
  const hex = Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('')
  return [hex.slice(0, 8), hex.slice(8, 12), hex.slice(12, 16), hex.slice(16, 20), hex.slice(20)].join('-')
}

type Editor = { child?: ChildProfile; first?: boolean; deleting?: boolean }

export function ChildProfiles({ profiles, listState, initialScreen, client, onProfilesChange, onSelectChild,
  onExitToKidMode, onSkipLater, onCancelSelection, onDeleted }: Props) {
  const [editor, setEditor] = useState<Editor | null>(() => {
    if (initialScreen === 'W-20E' && profiles.length) return { child: profiles[0], deleting: true }
    if (initialScreen === 'W-20') return profiles.length ? { child: profiles[0] } : { first: true }
    return null
  })
  const activeId = useSession(s => (s.profile as ChildProfile | null)?.id)
  const [pending, setPending] = useState(false)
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
    if (saved.nickname !== fields.nickname || saved.age !== fields.age) {
      return client.update(id, fields, signal)
    }
    return saved
  }

  async function submit(fields?: Fields, leave?: () => void) {
    if (!editor || request.current) return
    const { child, deleting, first } = editor
    // 등록 결과를 모르는 아이가 있다. 화면을 나가도 ID를 남겨 다음 등록 때 이어서 확인한다.
    const uncertain = !child && createId.current !== null
    if (leave && !uncertain) return leave()
    const controller = new AbortController()
    const { signal } = controller
    request.current = controller
    setPending(true)
    setFailed(false)
    try {
      // 등록 결과가 불확실하면 재시도와 화면 이탈 모두 목록 확인이 먼저다.
      const current = uncertain ? await refreshProfiles(client, signal) : profiles
      if (signal.aborted) return
      if (!current) return leave ? leave() : setFailed(true)
      if (leave) {
        onProfilesChange(current)
        createId.current = null
        leave()
        return
      }
      if (child && deleting) {
        await client.remove(child.id, signal)
        if (signal.aborted) return
        if (child.id === activeId) useSession.setState({ profile: null, safetyMode: null })
        onDeleted(child.id)
        onProfilesChange(profiles.filter(p => p.id !== child.id))
      } else if (fields) {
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
    } catch {
      if (!signal.aborted) setFailed(true)
    } finally {
      request.current = null
      if (!signal.aborted) setPending(false)
    }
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
      onBack={() => submit(undefined, editor.first && onExitToKidMode ? onExitToKidMode : () => changeEditor(null))}
      onSkip={() => submit(undefined, onSkipLater)}
      onDeletePrompt={deleting => changeEditor({ ...editor, deleting })} onSubmit={submit} />
      : <ProfileList profiles={profiles} onSelect={select} onEdit={child => changeEditor({ child })}
          onExit={onExitToKidMode} onCancel={onCancelSelection} />}
  </PaperShell>
}
