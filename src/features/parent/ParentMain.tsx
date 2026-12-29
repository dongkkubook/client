import { profileClient, safetyClient, type ChildProfile, type ProfileClient } from '../../api/profileClient'
import { useClearContents, type createContentSession } from './settings/useClearContents'
import { useEffect, useEffectEvent, useState, type ComponentType } from 'react'
import { PaperModal, PaperPanel, PaperShell } from '../../components/paper'
import { clearPendingBookDelete, setPendingSafety, useSession } from '../../stores/session'
import { booksClient, type BooksClient } from '../../api/booksClient'
import { ChildProfiles } from './profile/ChildProfiles'
import { ChildAvatar } from './profile/ProfileViews'
import { StageBackdrop } from './ParentSurface'
import { BookShelf, type ReaderProps } from './books/BookShelf'
import type { OverviewClient } from './ParentPanels'
import { ParentSettings } from './settings/ParentSettings'
import { SafetySettings } from './settings/SafetySettings'
import type { SettingsClient } from './settings/settings'
import { VoiceManagement } from './voice/VoiceManagement'
import type { VoiceClient, VoiceLibrary } from './voice/voice'

const tabs = { 'W-21': '목소리', 'W-23': '안전 설정', 'W-24': '책장' }
type Tab = keyof typeof tabs

type SettingsExitProps =
  | Partial<Record<'settingsClient' | 'onLoggedOut' | 'onAccountDeleted', never>>
  | ({ settingsClient: SettingsClient } & Record<'onLoggedOut' | 'onAccountDeleted', () => void>)

type Props = SettingsExitProps & {
  contentSession?: ReturnType<typeof createContentSession>
  profiles: readonly ChildProfile[]
  /** 아이를 고르면 부모 모드에 머물지 않고 아이 모드로 간다 */
  toKid?: boolean
  client?: ProfileClient
  overview?: BooksClient | OverviewClient
  BookReader?: ComponentType<ReaderProps>
  onBookDeleted?: (childId: string, bookId: string) => void
  provider: string
  initialLibrary?: VoiceLibrary
  voiceClient?: VoiceClient
  initialTab?: Tab
  onProfilesChange: (profiles: readonly ChildProfile[]) => void
  onDeleted?: (id: string) => void
  /** 등록하거나 고른 아이가 없으면 profile은 null이다 */
  onExitToKidMode: (profile: ChildProfile | null, voiceId: string | null) => void
}

export function ParentMain(props: Props) {
  return <SessionMain key={props.contentSession?.key} {...props} />
}

function SessionMain({ contentSession, profiles, toKid, client = profileClient, overview = booksClient, BookReader, onBookDeleted, provider, voiceClient, initialLibrary, initialTab = 'W-21',
  onProfilesChange, onDeleted, onExitToKidMode, settingsClient, onLoggedOut, onAccountDeleted }: Props) {
  const [reading, setReading] = useState<Omit<ReaderProps, 'onClose'> | null>(null)
  const [removedBooks, setRemovedBooks] = useState<ReadonlySet<string>>(new Set())
  const clear = useClearContents(settingsClient, contentSession, async signal => {
    const [voices, ...books] = await Promise.all([
      voiceClient ? voiceClient.read(signal) : Promise.resolve(null), ...profiles.map(child => overview.books(child.id, signal)),
    ])
    signal.throwIfAborted()
    if (voices) setLibrary(voices)
    return (voices?.voices.length ?? 0) > 0 || books.some(list => list.length > 0)
  }, () => {
    setReading(null)
    setLibrary(null)
    const urls = new Set(library?.voices.map(v => v.preview_url))
    for (const url of urls) {
      if (url?.startsWith('blob:') && settingsClient?.ownsPreview?.(url)) URL.revokeObjectURL(url)
    }
  })
  const [library, setLibrary] = useState<VoiceLibrary | null>(() => clear.cleared ? null : initialLibrary ?? null)
  const [savingSafety, setSavingSafety] = useState(false)
  const [exitWarning, setExitWarning] = useState<string | null>(null)
  const activeId = useSession(s => (s.profile as ChildProfile | null)?.id)
  const unconfirmed = useSession(s => activeId ? s.pendingSafety.get(activeId) : undefined)
  const [recording, setRecording] = useState(false)
  const [tab, setTab] = useState<Tab>(unconfirmed ? 'W-23' : initialTab)
  const [page, setPage] = useState<'main' | 'settings' | 'profiles'>(clear.pending ? 'settings' : 'main')
  const [withdrawUnknown, setWithdrawUnknown] = useState(false)
  const [ended, setEnded] = useState<'logout' | 'withdraw' | null>(null)
  const deletingActive = useSession(s => !!activeId && s.pendingProfileDeletes.has(activeId))
  const active = deletingActive ? undefined : profiles.find(p => p.id === activeId)
  function currentChild() {
    return (useSession.getState().profile as ChildProfile | null)?.id
  }
  const back = () => setPage('main')

  function bookDeleted(childId: string, bookId: string) {
    setRemovedBooks(previous => new Set(previous).add(childId + '/' + bookId))
    onBookDeleted?.(childId, bookId)
  }

  // 책장 탭을 떠나도 미확정 삭제는 목록 조회로만 확인한다.
  async function verifyDeletion(childId: string, signal: AbortSignal) {
    const pending = useSession.getState().pendingBookDeletes.get(childId)
    if (!pending) return
    const books = await overview.books(childId, signal).catch(() => null)
    if (!books || signal.aborted) return
    for (const [bookId, token] of pending) {
      if (books.some(book => book.id === bookId)) continue
      if (clearPendingBookDelete(childId, bookId, token)) bookDeleted(childId, bookId)
    }
  }

  const visibleShelf = page === 'main' && tab === 'W-24' && !reading ? active?.id : undefined
  const reconnect = useEffectEvent((signal: AbortSignal) => {
    for (const id of useSession.getState().pendingBookDeletes.keys()) {
      if (id !== visibleShelf) void verifyDeletion(id, signal)
    }
  })
  useEffect(() => {
    const controller = new AbortController()
    const online = () => reconnect(controller.signal)
    online()
    window.addEventListener('online', online)
    return () => {
      controller.abort()
      window.removeEventListener('online', online)
    }
  }, [visibleShelf])

  function finishSettings(kind: 'logout' | 'withdraw') {
    library?.voices.forEach(v => v.preview_url?.startsWith('blob:') && URL.revokeObjectURL(v.preview_url))
    setLibrary(null)
    setRemovedBooks(new Set())
    setReading(null)
    setWithdrawUnknown(false)
    useSession.setState(useSession.getInitialState())
    setEnded(kind)
    if (kind === 'withdraw') onProfilesChange([])
    ;(kind === 'logout' ? onLoggedOut : onAccountDeleted)?.()
  }

  function enterKidMode(child: ChildProfile | null) {
    if (savingSafety || clear.pending) return
    if (child && unconfirmed && exitWarning !== child.id) {
      setExitWarning(child.id)
      return
    }
    setExitWarning(null)
    const selected = useSession.getState().voiceId
    let voiceId = typeof selected === 'string' ? selected : null
    if (library && (!library.consented || !library.voices.some(v => v.id === selected && v.status === 'ready'))) {
      voiceId = null
    }
    useSession.setState({ profile: child, safetyMode: child?.filterLevel ?? null, voiceId })
    if (child) void verifyDeletion(child.id, new AbortController().signal)
    onExitToKidMode(child, voiceId)
  }

  if (ended) return null

  if ((page === 'profiles' && !clear.pending) || !active) {
    return <ChildProfiles initialScreen={profiles.length ? undefined : 'W-20'} profiles={profiles} client={client} onProfilesChange={onProfilesChange}
      onDeleted={onDeleted} onSelectChild={toKid || !profiles.length ? enterKidMode : back} onCancelSelection={active ? back : undefined}
      onExitToKidMode={() => enterKidMode(null)} onSkipLater={() => enterKidMode(null)} />
  }

  if (!clear.pending && BookReader && reading && active.id === reading.childId) {
    return <BookReader {...reading} onClose={() => setReading(null)} />
  }

  if (page === 'settings' || clear.pending) {
    return <PaperShell><ParentSettings clear={clear} currentChild={currentChild} scope={JSON.stringify(profiles.map(p => p.id).sort())}
      child={active} provider={provider} client={settingsClient}
      withdrawUnknown={withdrawUnknown} onWithdrawUnknownChange={setWithdrawUnknown} onBack={back}
      onLoggedOut={() => finishSettings('logout')} onAccountDeleted={() => finishSettings('withdraw')} /></PaperShell>
  }

  const showWarning = exitWarning === active.id && !!unconfirmed
  return <PaperShell>
    <div data-screen={tab}
      className="relative size-full px-[48px] pt-[28px] pb-[50px] text-[var(--text-primary)]">
      <StageBackdrop dim="var(--parent-dim-login)" />
      <PaperPanel inert={showWarning} className="size-full px-[37px] pt-[17px] font-bold">
          <header inert={recording} className="relative flex h-[52px] items-center justify-between">
            <button disabled={savingSafety} className="parent-btn-cream disabled:opacity-50 h-full w-[162px] rounded-[18px] text-lg"
              onClick={() => enterKidMode(active)}>아이 모드로</button>
            <h1 className="absolute left-1/2 -translate-x-1/2 text-[28px] font-black">부모 모드</h1>
            <div className="flex h-full gap-4">
              <button className="parent-btn-cream grid size-[52px] place-items-center rounded-[18px]" aria-label="설정" onClick={() => setPage('settings')}>
                <svg aria-hidden viewBox="0 0 24 24" className="size-7" fill="currentColor" fillRule="evenodd">
                  <path d="M10 1h4l.7 2.5 2 .9 2.4-1.2 2.8 3-1.2 2.3.8 2 2.5.7v3.6l-2.7.6-.9 1.9 1.1 2.3-2.8 2.7-2.3-1.3-2 .7-.6 2.3H10l-.6-2.5-2-.9-2.3 1.2-2.8-2.9 1.2-2.3-.8-2L0 14v-4l2.6-.6.9-2-1-2.3 2.8-2.6 2.2 1.3 2-.6ZM12 8a4 4 0 1 0 0 8 4 4 0 1 0 0-8"/>
                </svg>
              </button>
              <button className="flex w-[196px] items-center gap-2 rounded-[18px] bg-[var(--parent-badge-sand)] px-4"
                aria-label={'아이 전환, ' + active.nickname + ' ' + active.age + '세'} onClick={() => setPage('profiles')}>
                <ChildAvatar avatar={active.avatar} sizeClass="size-9 shrink-0" />
                <span className="truncate">{active.nickname}</span>
                <span className="shrink-0">· {active.age}세  ›</span>
              </button>
            </div>
          </header>
          <nav inert={recording} aria-label="부모 모드 메뉴" className="mt-[18px] grid h-[62px] grid-cols-3 rounded-[22px] bg-[var(--parent-badge-sand)] p-[5px]">
            {(Object.keys(tabs) as Tab[]).map(id => <button key={id} aria-pressed={tab === id} onClick={() => setTab(id)}
              className="rounded-[18px] text-xl text-[var(--parent-subtext-muted)] aria-pressed:bg-[var(--paper-green)] aria-pressed:text-white">{tabs[id]}</button>)}
          </nav>
          {tab === 'W-21' ? (voiceClient ? <VoiceManagement client={voiceClient} library={library}
            onChange={setLibrary} recording={recording} setRecording={setRecording} />
            : <p className="pt-48 text-center text-xl text-[var(--parent-subtext-muted)]">목소리 기능은 준비 중이에요.</p>) :
            tab === 'W-23' ? <SafetySettings key={active.id} child={active} client={client}
              overview={'saveLevel' in overview ? overview : safetyClient}
              unconfirmed={unconfirmed} onBusy={setSavingSafety}
              onConfirmed={filterLevel => {
                setExitWarning(null)
                setPendingSafety(active.id, null)
                if (filterLevel === active.filterLevel) return
                const updated = { ...active, filterLevel }
                onProfilesChange(profiles.map(p => p.id === active.id ? updated : p))
                useSession.setState({ profile: updated, safetyMode: filterLevel })
              }} /> :
            <BookShelf key={active.id} child={active} client={overview}
              onRead={BookReader ? book => setReading({ book, childId: active.id, from: 'W-24' }) : undefined}
              isRemoved={id => removedBooks.has(active.id + '/' + id)}
              onRemoved={id => bookDeleted(active.id, id)} />}
      </PaperPanel>
      <PaperModal open={showWarning} title="안전 단계 저장 여부를 확인하지 못했어요"
        description="지금 나가면 기존 안전 단계로 시작해요. 안전 설정에서 저장 여부를 다시 확인할 수 있어요."
        cancelLabel="안전 설정으로" confirmLabel="기존 단계로 나가기"
        onCancel={() => { setExitWarning(null); setTab('W-23') }}
        onConfirm={() => enterKidMode(active)} />
    </div>
  </PaperShell>
}
