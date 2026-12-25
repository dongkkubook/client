import { useState, type ComponentType } from 'react'
import { PaperPanel, PaperShell } from '../../components/paper'
import { useSession } from '../../stores/session'
import { ChildProfiles, type ChildProfile, type ProfileClient } from './ChildProfiles'
import { ChildAvatar } from './ProfileViews'
import { StageBackdrop } from './ParentSurface'
import { BookShelf, type ReaderProps } from './BookShelf'
import { Settings, type OverviewClient } from './ParentPanels'
import { SafetySettings } from './SafetySettings'
import { VoiceManagement } from './VoiceManagement'
import type { VoiceClient, VoiceLibrary } from './voice'

const tabs = { 'W-21': '목소리', 'W-23': '안전 설정', 'W-24': '책장' }
type Tab = keyof typeof tabs

interface Props {
  profiles: readonly ChildProfile[]
  client: ProfileClient
  overview: OverviewClient
  BookReader: ComponentType<ReaderProps>
  onBookDeleted: (childId: string, bookId: string) => void
  provider: string
  initialLibrary?: VoiceLibrary
  voiceClient: VoiceClient
  initialTab?: Tab
  onProfilesChange: (profiles: readonly ChildProfile[]) => void
  onDeleted: (id: string) => void
  /** 등록하거나 고른 아이가 없으면 profile은 null이다 */
  onExitToKidMode: (profile: ChildProfile | null, voiceId: string | null) => void
}

export function ParentMain({ profiles, client, overview, BookReader, onBookDeleted, provider, voiceClient, initialLibrary, initialTab = 'W-21',
  onProfilesChange, onDeleted, onExitToKidMode }: Props) {
  const [reading, setReading] = useState<Omit<ReaderProps, 'onClose'> | null>(null)
  const [removedBooks, setRemovedBooks] = useState<ReadonlySet<string>>(new Set())
  const [library, setLibrary] = useState<VoiceLibrary | null>(initialLibrary ?? null)
  // 탭 이탈로 요청이 중단돼도 같은 아이의 저장 결과를 먼저 확인한다.
  const [unconfirmed, setUnconfirmed] = useState<ReadonlyMap<string, ChildProfile['filterLevel']>>(new Map())
  const [recording, setRecording] = useState(false)
  const [tab, setTab] = useState<Tab>(initialTab)
  const [page, setPage] = useState<'main' | 'settings' | 'profiles'>('main')
  const activeId = useSession(s => (s.profile as ChildProfile | null)?.id)
  const active = profiles.find(p => p.id === activeId)
  const back = () => setPage('main')

  function enterKidMode(child: ChildProfile | null) {
    const selected = useSession.getState().voiceId
    let voiceId = typeof selected === 'string' ? selected : null
    if (library && (!library.consented || !library.voices.some(v => v.id === selected && v.status === 'ready'))) {
      voiceId = null
    }
    useSession.setState({ profile: child, safetyMode: child?.filterLevel ?? null, voiceId })
    onExitToKidMode(child, voiceId)
  }

  if (page === 'profiles' || !active) {
    return <ChildProfiles profiles={profiles} client={client} onProfilesChange={onProfilesChange}
      onDeleted={onDeleted} onSelectChild={back} onCancelSelection={active ? back : undefined}
      onExitToKidMode={() => enterKidMode(null)} onSkipLater={back} />
  }

  if (reading && active.id === reading.childId) {
    return <BookReader {...reading} onClose={() => setReading(null)} />
  }

  return <PaperShell>
    <div data-screen={page === 'settings' ? 'P-28A' : tab}
      className="relative size-full px-[48px] pt-[28px] pb-[50px] text-[var(--text-primary)]">
      <StageBackdrop dim="var(--parent-dim-login)" />
      <PaperPanel className="size-full px-[37px] pt-[17px] font-bold">
        {page === 'settings' ? <Settings child={active} provider={provider} onBack={back} /> : <>
          <header inert={recording} className="relative flex h-[52px] items-center justify-between">
            <button className="parent-btn-cream h-full w-[162px] rounded-[18px] text-lg"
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
          {tab === 'W-21' ? <VoiceManagement client={voiceClient} library={library}
            onChange={setLibrary} recording={recording} setRecording={setRecording} /> :
            tab === 'W-23' ? <SafetySettings key={active.id} child={active} overview={overview} client={client}
              unconfirmed={unconfirmed.get(active.id)}
              onSaving={level => setUnconfirmed(previous => new Map(previous).set(active.id, level))}
              onConfirmed={filterLevel => {
                setUnconfirmed(previous => {
                  const next = new Map(previous)
                  next.delete(active.id)
                  return next
                })
                if (filterLevel === active.filterLevel) return
                const updated = { ...active, filterLevel }
                onProfilesChange(profiles.map(p => p.id === active.id ? updated : p))
                useSession.setState({ profile: updated, safetyMode: filterLevel })
              }} /> :
            <BookShelf key={active.id} child={active} client={overview}
              onRead={book => setReading({ book, childId: active.id, from: 'W-24' })}
              isRemoved={id => removedBooks.has(id)}
              onRemoved={id => {
                setRemovedBooks(previous => new Set(previous).add(id))
                onBookDeleted(active.id, id)
              }} />}
        </>}
      </PaperPanel>
    </div>
  </PaperShell>
}
