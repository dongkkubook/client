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
  create(input: Fields & { id: string }, signal: AbortSignal): Promise<ChildProfile>
  update(id: string, input: Fields, signal: AbortSignal): Promise<ChildProfile>
  remove(id: string, signal: AbortSignal): Promise<void>
}
interface Props {
  profiles: readonly ChildProfile[]
  client: ProfileClient
  listState?: { status: 'loading' } | { status: 'error'; retry: () => void }
  initialScreen?: 'W-20' | 'W-20A' | 'W-20E'
  onProfilesChange: (profiles: readonly ChildProfile[]) => void
  onSelectChild: (child: ChildProfile) => void
  onExitToKidMode: () => void
  onSkipLater: () => void
  onDeleted: (id: string) => void
}

type Editor = { child?: ChildProfile; first?: boolean; deleting?: boolean }

export function ChildProfiles({ profiles, listState, initialScreen, client, onProfilesChange, onSelectChild,
  onExitToKidMode, onSkipLater, onDeleted }: Props) {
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
    createId.current = null
  }

  function select(profile: ChildProfile) {
    useSession.setState({ profile, safetyMode: profile.filterLevel })
    onSelectChild(profile)
  }

  async function submit(fields?: Fields) {
    if (!editor || request.current) return
    const { child, deleting, first } = editor
    const controller = new AbortController()
    const { signal } = controller
    request.current = controller
    setPending(true)
    setFailed(false)
    try {
      if (child && deleting) {
        await client.remove(child.id, signal)
        if (signal.aborted) return
        if (child.id === activeId) useSession.setState({ profile: null, safetyMode: null })
        onDeleted(child.id)
        onProfilesChange(profiles.filter(p => p.id !== child.id))
      } else if (fields) {
        const saved = child
          ? await client.update(child.id, fields, signal)
          : await client.create({ ...fields, id: createId.current ??= crypto.randomUUID() }, signal)
        if (signal.aborted) return
        onProfilesChange(child ? profiles.map(p => p.id === child.id ? saved : p) : [...profiles, saved])
        if (saved.id === activeId) useSession.setState({ profile: saved })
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
      onBack={editor.first ? onExitToKidMode : () => changeEditor(null)} onSkip={onSkipLater}
      onDeletePrompt={deleting => changeEditor({ ...editor, deleting })} onSubmit={submit} />
      : <ProfileList profiles={profiles} onSelect={select} onEdit={child => changeEditor({ child })}
          onExit={onExitToKidMode} />}
  </PaperShell>
}
