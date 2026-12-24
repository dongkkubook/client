import { useEffect, useRef, useState } from 'react'
import { Navigate, useLocation } from 'react-router-dom'
import { ProfileDeleteView, ProfileFormView, ProfileManageView, ProfileSelectView } from './ParentChildProfileViews'
import { INITIAL_CHILD_PROFILES, createChildProfile, parseDevProfileScreen, updateChildProfile, useGuardianSession, validateNickname, type ChildAgeGroup, type ChildAvatarId, type ChildProfile, type ParentProfileScreen } from './childProfileModel'

const CANVAS_W = 1194, CANVAS_H = 834
export interface ParentChildProfileFlowProps {
  guardianVerified?: boolean; isDevMode?: boolean; initialScreen?: ParentProfileScreen; initialProfiles?: readonly ChildProfile[]; onExitToKidMode?: () => void
  onSelectChild?: (profile: ChildProfile) => void; onSelectProfile?: (profile: ChildProfile) => void; onSaveProfile?: (profile: ChildProfile) => void; onDeleteProfile?: (profile: ChildProfile) => void; onRequestAvatarChange?: () => void; onSkipLater?: () => void
}
export function ParentChildProfileFlow({
  guardianVerified, isDevMode, initialScreen, initialProfiles = INITIAL_CHILD_PROFILES,
  onExitToKidMode, onSelectChild, onSelectProfile, onSaveProfile, onDeleteProfile, onRequestAvatarChange, onSkipLater,
}: ParentChildProfileFlowProps) {
  const location = useLocation(), devMode = isDevMode ?? import.meta.env.DEV, sessionVerified = useGuardianSession((state) => state.verified)
  const verified = guardianVerified ?? (devMode || sessionVerified)
  const initScreen = initialScreen ?? parseDevProfileScreen(location.search, devMode) ?? (initialProfiles.length > 0 ? 'W-20A' : 'W-20')
  const seed = initScreen === 'W-20' ? initialProfiles[0] : undefined, viewportRef = useRef<HTMLDivElement>(null)
  const [scale, setScale] = useState(1), [profiles, setProfiles] = useState<readonly ChildProfile[]>(initialProfiles)
  const [screen, setScreen] = useState<ParentProfileScreen>(initScreen), [returnScreen, setReturnScreen] = useState<'W-20A' | 'W-20B'>('W-20A')
  const [editingId, setEditingId] = useState<string | null>(seed?.id ?? null), [selectedChildId, setSelectedChildId] = useState<string | null>(null)
  const [deleteTargetId, setDeleteTargetId] = useState<string | null>(initScreen === 'W-20E' ? (initialProfiles[0]?.id ?? null) : null)
  const [nickname, setNickname] = useState(seed?.nickname ?? ''), [ageGroup, setAgeGroup] = useState<ChildAgeGroup>(seed?.ageGroup ?? '6-7')
  const [avatar, setAvatar] = useState<ChildAvatarId>(seed?.avatar ?? 'rabbit'), [nicknameError, setNicknameError] = useState<string | null>(null)
  useEffect(() => {
    const updateScale = () => {
      const box = viewportRef.current, s = box ? getComputedStyle(box) : null
      const w = (box?.clientWidth || window.innerWidth) - (parseFloat(s?.paddingLeft ?? '0') + parseFloat(s?.paddingRight ?? '0'))
      const h = (box?.clientHeight || window.innerHeight) - (parseFloat(s?.paddingTop ?? '0') + parseFloat(s?.paddingBottom ?? '0'))
      setScale(w > 0 && h > 0 ? Math.min(w / CANVAS_W, h / CANVAS_H) : 1)
    }
    updateScale(); window.addEventListener('resize', updateScale); return () => window.removeEventListener('resize', updateScale)
  }, [])
  if (!verified) return <Navigate to="/" replace />
  const handleExitToKidMode = () => { useGuardianSession.getState().setVerified(false); onExitToKidMode?.() }
  const openCreate = (from: 'W-20A' | 'W-20B') => { setEditingId(null); setNickname(''); setAgeGroup('6-7'); setAvatar('rabbit'); setNicknameError(null); setReturnScreen(from); setScreen('W-20') }
  const openEdit = (p: ChildProfile) => { setEditingId(p.id); setNickname(p.nickname); setAgeGroup(p.ageGroup); setAvatar(p.avatar); setNicknameError(null); setReturnScreen('W-20B'); setScreen('W-20') }
  const handleSave = () => {
    const res = validateNickname(nickname); if (!res.ok) { setNicknameError(res.error); return }
    const existing = editingId ? profiles.find((item) => item.id === editingId) : undefined
    const saved = existing ? updateChildProfile(existing, { nickname: res.value, ageGroup, avatar }) : createChildProfile({ nickname: res.value, ageGroup, avatar }, profiles)
    setProfiles((prev) => (existing ? prev.map((item) => (item.id === saved.id ? saved : item)) : [...prev, saved]))
    setNicknameError(null); onSaveProfile?.(saved); setScreen(returnScreen)
  }
  const handleConfirmDelete = () => {
    const target = profiles.find((item) => item.id === deleteTargetId); if (!target) { setScreen('W-20B'); return }
    const remaining = profiles.filter((item) => item.id !== target.id)
    setProfiles(remaining); setDeleteTargetId(null); if (selectedChildId === target.id) setSelectedChildId(null); onDeleteProfile?.(target)
    if (remaining.length > 0) setScreen('W-20B'); else openCreate('W-20A')
  }
  const deleteTarget = profiles.find((item) => item.id === deleteTargetId) ?? profiles[0]
  return (
    <main ref={viewportRef} className="parent-stage-viewport flex h-dvh w-screen items-center justify-center overflow-hidden">
      <div className="relative shrink-0" style={{ width: CANVAS_W * scale, height: CANVAS_H * scale }}>
        <div data-testid="parent-profile-stage" data-screen={screen} className="relative overflow-hidden bg-[var(--border-scenery)]" style={{ width: CANVAS_W, height: CANVAS_H, transform: `scale(${scale})`, transformOrigin: 'top left' }}>
          {screen === 'W-20' && <ProfileFormView nickname={nickname} ageGroup={ageGroup} avatar={avatar} error={nicknameError} onNicknameChange={(val) => { setNickname(val); if (nicknameError) setNicknameError(null) }} onAgeGroupChange={setAgeGroup} onSubmit={handleSave} onBack={() => (profiles.length > 0 ? setScreen(returnScreen) : handleExitToKidMode())} onSkipLater={onSkipLater} onRequestAvatarChange={onRequestAvatarChange} />}
          {screen === 'W-20A' && <ProfileSelectView profiles={profiles} selectedChildId={selectedChildId} onSelect={(p) => { setSelectedChildId(p.id); onSelectChild?.(p); onSelectProfile?.(p) }} onAdd={() => openCreate('W-20A')} onManage={() => setScreen('W-20B')} onExitToKidMode={handleExitToKidMode} />}
          {screen === 'W-20B' && <ProfileManageView profiles={profiles} onBack={() => setScreen('W-20A')} onAdd={() => openCreate('W-20B')} onEdit={openEdit} onDelete={(p) => { setDeleteTargetId(p.id); setScreen('W-20E') }} />}
          {screen === 'W-20E' && deleteTarget && <ProfileDeleteView profile={deleteTarget} onCancel={() => setScreen('W-20B')} onConfirm={handleConfirmDelete} />}
        </div>
      </div>
    </main>
  )
}
