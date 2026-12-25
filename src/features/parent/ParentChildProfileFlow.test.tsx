import { act, type ReactNode } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { ParentChildProfileFlow, countNicknameChars, createChildProfile, parseDevProfileScreen, updateChildProfile, useGuardianSession, type ChildProfile } from './index'

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
let container: HTMLDivElement, root: Root
const screen = () => container.querySelector('[data-testid="parent-profile-stage"]')?.getAttribute('data-screen'), text = () => container.textContent ?? ''
const findButtons = (label: string) => Array.from(container.querySelectorAll('button')).filter((el) => el.getAttribute('aria-label') === label || el.textContent?.trim() === label)
const clickButton = (label: string) => { const target = findButtons(label)[0]; if (!target) throw new Error(`버튼 없음: ${label}`); act(() => { target.click() }) }
const setInputValue = (value: string) => { const input = container.querySelector<HTMLInputElement>('#child-nickname'); if (!input) throw new Error('애칭 입력란 없음'); const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set; act(() => { set?.call(input, value); input.dispatchEvent(new Event('input', { bubbles: true })) }) }
const renderAt = (node: ReactNode, entry = '/parent/children') => { act(() => { root.render(<MemoryRouter initialEntries={[entry]}><Routes><Route path="/" element={<div data-testid="kid-home">kid</div>} /><Route path="/parent/children" element={node} /></Routes></MemoryRouter>) }) }
const remount = (node: ReactNode, entry = '/parent/children') => { act(() => root.unmount()); root = createRoot(container); renderAt(node, entry) }
beforeEach(() => { vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true); useGuardianSession.getState().setVerified(false); container = document.createElement('div'); document.body.append(container); root = createRoot(container) })
afterEach(() => { act(() => root.unmount()); container.remove(); useGuardianSession.getState().setVerified(false); vi.restoreAllMocks(); vi.unstubAllGlobals() })

test('W-20 검증·신규 등록(5세→strict, 6세/7세→balanced)·11자 에러·WebP 경로 확인', () => {
  const saved: ChildProfile[] = []
  renderAt(<ParentChildProfileFlow guardianVerified onSaveProfile={(p) => saved.push(p)} />)
  expect(screen()).toBe('W-20A')
  const srcs = Array.from(container.querySelectorAll('img')).map((img) => img.getAttribute('src') ?? '')
  expect(srcs).toContain('/assets/parent-profile/dinosaur-character.webp')
  for (const src of srcs) expect(src).toMatch(/^\/assets\/parent(?:-profile)?\/(?!paper-stage-background\.png|dinosaur-character\.png)/)
  clickButton('자녀 추가'); expect(screen()).toBe('W-20'); expect(text()).toContain('0 / 10')
  expect(container.querySelector<HTMLInputElement>('#child-nickname')?.hasAttribute('maxlength')).toBe(false)
  for (const btn of [...findButtons('프로필 이미지 변경'), ...findButtons('나중에 하기')]) { expect(btn.disabled).toBe(true); expect(btn.getAttribute('aria-disabled')).toBe('true'); expect(btn.title).toBe('후속 화면에서 연결 예정') }
  setInputValue('   '); clickButton('저장하고 시작하기'); expect(screen()).toBe('W-20'); expect(container.querySelector('[role="alert"]')?.textContent).toBe('애칭을 입력해 주세요.')
  setInputValue('가나다라마바사아자차카'); expect(text()).toContain('11 / 10'); clickButton('저장하고 시작하기')
  expect(screen()).toBe('W-20'); expect(container.querySelector('[role="alert"]')?.textContent).toBe('애칭은 10자까지 입력할 수 있어요.')
  setInputValue('가나다라마바사아자차'); expect(text()).toContain('10 / 10'); clickButton('5세'); clickButton('저장하고 시작하기')
  expect(screen()).toBe('W-20A'); expect(saved[0]).toMatchObject({ nickname: '가나다라마바사아자차', ageGroup: '5', filterLevel: 'strict' }); expect(saved[0].id).toMatch(UUID_RE)
  clickButton('자녀 추가'); setInputValue('민준이'); clickButton('6세'); clickButton('저장하고 시작하기')
  expect(saved[1]).toMatchObject({ nickname: '민준이', ageGroup: '6', filterLevel: 'balanced' }); expect(saved[1].id).toMatch(UUID_RE)
  clickButton('자녀 추가'); setInputValue('하윤이'); clickButton('7세'); clickButton('저장하고 시작하기')
  expect(saved[2]).toMatchObject({ nickname: '하윤이', ageGroup: '7', filterLevel: 'balanced' }); expect(saved[2].id).toMatch(UUID_RE)
  expect(text()).toContain('6세'); expect(text()).toContain('7세')
})
test('W-20A→W-20B→W-20 기존 자녀 수정 시 6세↔7세↔5세 변경 후 새 나이대 유지 및 filterLevel 보존', () => {
  const saved: ChildProfile[] = []
  renderAt(<ParentChildProfileFlow guardianVerified onSaveProfile={(p) => saved.push(p)} />)
  clickButton('프로필 관리'); expect(screen()).toBe('W-20B'); clickButton('도윤이 프로필 수정'); expect(screen()).toBe('W-20'); expect(text()).toContain('3 / 10')
  setInputValue('도윤'); clickButton('7세'); clickButton('저장하고 시작하기')
  expect(screen()).toBe('W-20B'); expect(text()).toContain('7세'); expect(saved[0]).toMatchObject({ id: 'child-doyun', nickname: '도윤', ageGroup: '7', filterLevel: 'balanced' })
  clickButton('도윤 프로필 수정'); clickButton('5세'); clickButton('저장하고 시작하기')
  expect(screen()).toBe('W-20B'); expect(saved[1]).toMatchObject({ id: 'child-doyun', nickname: '도윤', ageGroup: '5', filterLevel: 'balanced' })
  clickButton('서아 프로필 수정'); clickButton('6세'); clickButton('저장하고 시작하기')
  expect(saved[2]).toMatchObject({ id: 'child-seoa', ageGroup: '6', filterLevel: 'strict' })
  clickButton('서아 프로필 수정'); clickButton('7세'); clickButton('저장하고 시작하기')
  expect(saved[3]).toMatchObject({ id: 'child-seoa', ageGroup: '7', filterLevel: 'strict' })
})
test('W-20B→W-20E 취소 복귀·삭제 후 재등록 시 삭제 ID 미재사용(UUID)·마지막 자녀 삭제 시 W-20', () => {
  const saved: ChildProfile[] = []
  renderAt(<ParentChildProfileFlow guardianVerified onSaveProfile={(p) => saved.push(p)} />)
  clickButton('프로필 관리'); clickButton('도윤이 프로필 삭제'); expect(screen()).toBe('W-20E'); expect(text()).toContain('도윤이 프로필을 삭제할까요?')
  clickButton('취소'); expect(screen()).toBe('W-20B'); expect(text()).toContain('도윤이')
  clickButton('도윤이 프로필 삭제'); clickButton('프로필 삭제'); expect(screen()).toBe('W-20B'); expect(text()).not.toContain('도윤이'); expect(text()).toContain('서아')
  clickButton('＋  자녀 추가'); setInputValue('지우'); clickButton('저장하고 시작하기')
  clickButton('지우 프로필 삭제'); clickButton('프로필 삭제')
  clickButton('＋  자녀 추가'); setInputValue('현우'); clickButton('저장하고 시작하기')
  expect(saved[0].id).toMatch(UUID_RE); expect(saved[1].id).toMatch(UUID_RE); expect(saved[1].id).not.toBe(saved[0].id)
  clickButton('서아 프로필 삭제'); clickButton('프로필 삭제'); clickButton('현우 프로필 삭제'); clickButton('프로필 삭제')
  expect(screen()).toBe('W-20'); expect(text()).toContain('0 / 10')
})
test('프로덕션 미인증 차단·useGuardianSession 진입·?state 무시 검증', () => {
  renderAt(<ParentChildProfileFlow guardianVerified={false} isDevMode={false} />, '/parent/children?state=W-20')
  expect(container.querySelector('[data-testid="kid-home"]')).not.toBeNull(); expect(screen()).toBeUndefined()
  remount(<ParentChildProfileFlow isDevMode={false} />, '/parent/children?state=W-20')
  expect(container.querySelector('[data-testid="kid-home"]')).not.toBeNull(); expect(screen()).toBeUndefined()
  useGuardianSession.getState().setVerified(true); remount(<ParentChildProfileFlow isDevMode={false} />, '/parent/children?state=W-20')
  expect(screen()).toBe('W-20A'); expect(parseDevProfileScreen('?state=W-20', false)).toBeNull(); expect(parseDevProfileScreen('?state=W-20', true)).toBe('W-20')
})
test('W-20A 선택 상태·연결 콜백·5명 이상 스크롤 및 한글 10자 말줄임 검증', () => {
  const onSelectChild = vi.fn(), onRequestAvatarChange = vi.fn(), onSkipLater = vi.fn()
  renderAt(<ParentChildProfileFlow guardianVerified onSelectChild={onSelectChild} onRequestAvatarChange={onRequestAvatarChange} onSkipLater={onSkipLater} />)
  expect(findButtons('도윤이 프로필 열기')[0].getAttribute('aria-pressed')).toBe('false')
  clickButton('도윤이 프로필 열기'); expect(findButtons('도윤이 프로필 열기')[0].getAttribute('aria-pressed')).toBe('true'); expect(onSelectChild).toHaveBeenCalledWith(expect.objectContaining({ id: 'child-doyun' }))
  clickButton('자녀 추가'); for (const label of ['프로필 이미지 변경', '나중에 하기']) { expect(findButtons(label)[0].disabled).toBe(false); clickButton(label) }
  expect(onRequestAvatarChange).toHaveBeenCalledTimes(1); expect(onSkipLater).toHaveBeenCalledTimes(1)
  const ages = ['5', '6', '7'] as const
  const five = Array.from({ length: 5 }, (_, i) => ({ id: `child-${i + 1}`, nickname: i === 0 ? '가나다라마바사아자차' : `아이${i + 1}`, ageGroup: ages[i % 3], avatar: i % 2 === 0 ? 'rabbit' as const : 'dino' as const, filterLevel: 'balanced' as const }))
  remount(<ParentChildProfileFlow guardianVerified initialProfiles={five} />)
  const cardList = container.querySelector('[data-testid="profile-card-list"]'), inner = cardList?.firstElementChild
  expect(cardList?.className).toContain('overflow-x-auto'); expect(inner?.className).toMatch(/w-max.*min-w-full.*px-\[61px\]/)
  expect(Array.from(inner?.querySelectorAll('button') ?? []).every((b) => b.className.includes('shrink-0'))).toBe(true)
  expect(findButtons('가나다라마바사아자차 프로필 열기')[0].querySelector('span')?.className).toContain('truncate')
  clickButton('프로필 관리'); expect(container.querySelector('[data-testid="profile-manage-list"]')?.className).toContain('overflow-y-auto')
  expect(Array.from(container.querySelectorAll('[data-testid="profile-manage-list"] p')).find((el) => el.textContent === '가나다라마바사아자차')?.className).toContain('truncate')
})
test('기존 ChildProfile을 draft로 넘겨도 id·filterLevel이 덮어쓰이지 않고 상단 제목은 클릭을 가리지 않는다', () => {
  const existing: ChildProfile = { id: 'child-1', nickname: '하나', ageGroup: '6', avatar: 'rabbit', filterLevel: 'balanced' }
  const draftProfile: ChildProfile = { id: 'child-99', nickname: '복제', ageGroup: '5', avatar: 'dino', filterLevel: 'respect' }
  const created = createChildProfile(draftProfile)
  expect(created).toMatchObject({ nickname: '복제', ageGroup: '5', avatar: 'dino', filterLevel: 'strict' }); expect(created.id).toMatch(UUID_RE); expect(created.id).not.toBe('child-99')
  const created2 = createChildProfile(existing)
  expect(created2).toMatchObject({ nickname: '하나', ageGroup: '6', avatar: 'rabbit', filterLevel: 'balanced' }); expect(created2.id).toMatch(UUID_RE); expect(created2.id).not.toBe('child-1')
  expect(updateChildProfile(existing, draftProfile)).toEqual({ id: 'child-1', nickname: '복제', ageGroup: '5', avatar: 'dino', filterLevel: 'balanced' })
  renderAt(<ParentChildProfileFlow guardianVerified />)
  expect(Array.from(container.querySelectorAll('p')).find((el) => el.textContent === '자녀 프로필')?.className).toContain('pointer-events-none')
  clickButton('프로필 관리'); expect(Array.from(container.querySelectorAll('h1, p')).find((el) => el.textContent === '프로필 관리')?.className).toContain('pointer-events-none')
})
test('애칭 그래핌 경계 보존(ZWJ 이모지·결합 악센트) 및 Intl.Segmenter 10자 검증', () => {
  const zwj = '\u{1F469}\u200D\u{1F467}', accented = 'e\u0301', saved: ChildProfile[] = []
  renderAt(<ParentChildProfileFlow guardianVerified onSaveProfile={(p) => saved.push(p)} />)
  clickButton('자녀 추가')
  const zwjName = `가나다라마바사${zwj}`
  expect(countNicknameChars(zwjName)).toBe(8)
  setInputValue(zwjName); expect(text()).toContain('8 / 10'); clickButton('저장하고 시작하기')
  expect(screen()).toBe('W-20A'); expect(saved[0].nickname).toBe(zwjName)
  clickButton('자녀 추가')
  const accentedName = `가나다라마바사아자${accented}`
  setInputValue(accentedName); expect(text()).toContain('10 / 10'); clickButton('저장하고 시작하기')
  expect(screen()).toBe('W-20A'); expect(saved[1].nickname).toBe(accentedName)
  clickButton('자녀 추가')
  for (const overflow of [`가나다라마바사아자차${zwj}`, `가나다라마바사아자차${accented}`, '가나다라마바사아자차카']) {
    setInputValue(overflow); expect(text()).toContain('11 / 10'); clickButton('저장하고 시작하기')
    expect(screen()).toBe('W-20'); expect(container.querySelector('[role="alert"]')?.textContent).toBe('애칭은 10자까지 입력할 수 있어요.')
  }
  expect(saved).toHaveLength(2)
})