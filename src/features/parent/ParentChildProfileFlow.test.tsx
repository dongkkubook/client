import { act, type ReactNode } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { ParentChildProfileFlow, buildAuthHeaders, createChildProfile, createLocalChildProfileRepository, getApiBaseUrl, nextChildProfileId, parseDevProfileScreen, updateChildProfile, useGuardianSession, type ChildProfile } from './index'

let container: HTMLDivElement, root: Root
const screen = () => container.querySelector('[data-testid="parent-profile-stage"]')?.getAttribute('data-screen'), text = () => container.textContent ?? ''
const findButtons = (label: string) => Array.from(container.querySelectorAll('button')).filter((el) => el.getAttribute('aria-label') === label || el.textContent?.trim() === label)
const clickButton = (label: string) => { const target = findButtons(label)[0]; if (!target) throw new Error(`버튼 없음: ${label}`); act(() => { target.click() }) }
const setInputValue = (value: string) => { const input = container.querySelector<HTMLInputElement>('#child-nickname'); if (!input) throw new Error('애칭 입력란 없음'); const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set; act(() => { set?.call(input, value); input.dispatchEvent(new Event('input', { bubbles: true })) }) }
const renderAt = (node: ReactNode, entry = '/parent/children') => { act(() => { root.render(<MemoryRouter initialEntries={[entry]}><Routes><Route path="/" element={<div data-testid="kid-home">kid</div>} /><Route path="/parent/children" element={node} /></Routes></MemoryRouter>) }) }
const remount = (node: ReactNode, entry = '/parent/children') => { act(() => root.unmount()); root = createRoot(container); renderAt(node, entry) }
beforeEach(() => { vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true); window.sessionStorage.clear(); useGuardianSession.getState().setVerified(false); container = document.createElement('div'); document.body.append(container); root = createRoot(container) })
afterEach(() => { act(() => root.unmount()); container.remove(); window.sessionStorage.clear(); useGuardianSession.getState().setVerified(false); vi.restoreAllMocks(); vi.unstubAllGlobals() })

test('W-20 빈 애칭 차단·신규 등록(5세→strict, 6~7세→balanced, 10자 카운터)·미연결 슬롯 비활성 검증', () => {
  const saved: ChildProfile[] = []
  renderAt(<ParentChildProfileFlow guardianVerified onSaveProfile={(p) => saved.push(p)} />)
  expect(screen()).toBe('W-20A'); clickButton('자녀 추가'); expect(screen()).toBe('W-20'); expect(text()).toContain('0 / 10')
  for (const btn of [...findButtons('프로필 이미지 변경'), ...findButtons('나중에 하기')]) { expect(btn.disabled).toBe(true); expect(btn.getAttribute('aria-disabled')).toBe('true'); expect(btn.title).toBe('후속 화면에서 연결 예정') }
  setInputValue('   '); clickButton('저장하고 시작하기'); expect(screen()).toBe('W-20'); expect(container.querySelector('[role="alert"]')?.textContent).toBe('애칭을 입력해 주세요.')
  setInputValue('가나다라마바사아자차카타'); expect(text()).toContain('10 / 10'); clickButton('5세'); clickButton('저장하고 시작하기')
  expect(screen()).toBe('W-20A'); expect(saved[0]).toMatchObject({ nickname: '가나다라마바사아자차', ageGroup: '5', filterLevel: 'strict' })
  clickButton('자녀 추가'); setInputValue('민준이'); clickButton('6~7세'); clickButton('저장하고 시작하기')
  expect(saved[1]).toMatchObject({ nickname: '민준이', ageGroup: '6-7', filterLevel: 'balanced' })
  for (const img of Array.from(container.querySelectorAll('img'))) expect(img.getAttribute('src')).toMatch(/^\/assets\/parent(?:-profile)?\/(?!paper-stage-background\.png)/)
})
test('W-20A→W-20B→W-20 기존 자녀 수정 시 나이대를 바꿔도 기존 filterLevel을 유지한다', () => {
  const saved: ChildProfile[] = []
  renderAt(<ParentChildProfileFlow guardianVerified onSaveProfile={(p) => saved.push(p)} />)
  clickButton('프로필 관리'); expect(screen()).toBe('W-20B'); clickButton('도윤이 프로필 수정'); expect(screen()).toBe('W-20'); expect(text()).toContain('3 / 10')
  setInputValue('도윤'); clickButton('5세'); clickButton('저장하고 시작하기')
  expect(screen()).toBe('W-20B'); expect(text()).toContain('도윤'); expect(saved[0]).toMatchObject({ id: 'child-doyun', nickname: '도윤', ageGroup: '5', filterLevel: 'balanced' })
  clickButton('서아 프로필 수정'); clickButton('6~7세'); clickButton('저장하고 시작하기'); expect(saved[1]).toMatchObject({ id: 'child-seoa', ageGroup: '6-7', filterLevel: 'strict' })
})
test('W-20B→W-20E 취소 복귀 및 삭제(잔여 자녀 W-20B, 마지막 자녀 W-20)를 검증한다', () => {
  renderAt(<ParentChildProfileFlow guardianVerified />)
  clickButton('프로필 관리'); clickButton('도윤이 프로필 삭제'); expect(screen()).toBe('W-20E'); expect(text()).toContain('도윤이 프로필을 삭제할까요?')
  clickButton('취소'); expect(screen()).toBe('W-20B'); expect(text()).toContain('도윤이')
  clickButton('도윤이 프로필 삭제'); clickButton('프로필 삭제'); expect(screen()).toBe('W-20B'); expect(text()).not.toContain('도윤이'); expect(text()).toContain('서아')
  clickButton('서아 프로필 삭제'); clickButton('프로필 삭제'); expect(screen()).toBe('W-20'); expect(text()).toContain('0 / 10')
})
test('프로덕션 sessionStorage 우회 차단·스토리지 예외·?state 무시·API 헤더·로컬 저장소 고유 ID 검증', async () => {
  renderAt(<ParentChildProfileFlow guardianVerified={false} isDevMode={false} />, '/parent/children?state=W-20')
  expect(container.querySelector('[data-testid="kid-home"]')).not.toBeNull(); expect(screen()).toBeUndefined()
  window.sessionStorage.setItem('dongkkubook.parentGate.verified', 'true')
  remount(<ParentChildProfileFlow isDevMode={false} />, '/parent/children?state=W-20')
  expect(container.querySelector('[data-testid="kid-home"]')).not.toBeNull(); expect(screen()).toBeUndefined()
  vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('blocked') })
  remount(<ParentChildProfileFlow isDevMode={false} />, '/parent/children?state=W-20'); expect(container.querySelector('[data-testid="kid-home"]')).not.toBeNull()
  useGuardianSession.getState().setVerified(true); remount(<ParentChildProfileFlow isDevMode={false} />, '/parent/children?state=W-20')
  expect(screen()).toBe('W-20A'); expect(parseDevProfileScreen('?state=W-20', false)).toBeNull(); expect(parseDevProfileScreen('?state=W-20', true)).toBe('W-20')
  expect(buildAuthHeaders('token-123')).toEqual({ Authorization: 'Bearer token-123' }); expect(buildAuthHeaders('   ')).toEqual({})
  expect(getApiBaseUrl({ VITE_API_BASE_URL: 'https://api.dongkkubook.test///' })).toBe('https://api.dongkkubook.test')
  const repo = createLocalChildProfileRepository([{ id: 'child-1', nickname: '하나', ageGroup: '6-7', avatar: 'rabbit', filterLevel: 'balanced' }, { id: 'child-2', nickname: '둘째', ageGroup: '5', avatar: 'dino', filterLevel: 'strict' }])
  expect((await repo.update('child-1', { nickname: '하나수정', ageGroup: '5', avatar: 'rabbit' })).filterLevel).toBe('balanced')
  await repo.remove('child-1'); const created = await repo.create({ nickname: '셋째', ageGroup: '5', avatar: 'dino' })
  expect(created).toMatchObject({ id: 'child-3', filterLevel: 'strict' }); await repo.remove('child-2'); expect((await repo.list()).map((p) => p.id)).toEqual(['child-3'])
})
test('고유 ID 비충돌·W-20A 선택 상태·연결 콜백·5명 이상 스크롤 및 한글 10자 말줄임 검증', () => {
  const saved: ChildProfile[] = [], onSelectChild = vi.fn(), onRequestAvatarChange = vi.fn(), onSkipLater = vi.fn()
  const seed: ChildProfile[] = [{ id: 'child-1', nickname: '하나', ageGroup: '6-7', avatar: 'rabbit', filterLevel: 'balanced' }, { id: 'child-2', nickname: '둘째', ageGroup: '5', avatar: 'dino', filterLevel: 'strict' }]
  renderAt(<ParentChildProfileFlow guardianVerified initialProfiles={seed} onSaveProfile={(p) => saved.push(p)} />)
  clickButton('프로필 관리'); clickButton('하나 프로필 삭제'); clickButton('프로필 삭제'); clickButton('＋  자녀 추가'); setInputValue('셋째'); clickButton('저장하고 시작하기')
  expect(saved[0].id).toBe('child-3'); clickButton('둘째 프로필 삭제'); clickButton('프로필 삭제'); expect(text()).toContain('셋째')
  remount(<ParentChildProfileFlow guardianVerified onSelectChild={onSelectChild} onRequestAvatarChange={onRequestAvatarChange} onSkipLater={onSkipLater} />)
  expect(findButtons('도윤이 프로필 열기')[0].getAttribute('aria-pressed')).toBe('false')
  clickButton('도윤이 프로필 열기'); expect(findButtons('도윤이 프로필 열기')[0].getAttribute('aria-pressed')).toBe('true'); expect(onSelectChild).toHaveBeenCalledWith(expect.objectContaining({ id: 'child-doyun' }))
  clickButton('자녀 추가'); for (const label of ['프로필 이미지 변경', '나중에 하기']) { expect(findButtons(label)[0].disabled).toBe(false); clickButton(label) }
  expect(onRequestAvatarChange).toHaveBeenCalledTimes(1); expect(onSkipLater).toHaveBeenCalledTimes(1)
  const five = Array.from({ length: 5 }, (_, i) => ({ id: `child-${i + 1}`, nickname: i === 0 ? '가나다라마바사아자차' : `아이${i + 1}`, ageGroup: i % 2 === 0 ? '6-7' as const : '5' as const, avatar: i % 2 === 0 ? 'rabbit' as const : 'dino' as const, filterLevel: 'balanced' as const }))
  remount(<ParentChildProfileFlow guardianVerified initialProfiles={five} />)
  const cardList = container.querySelector('[data-testid="profile-card-list"]'), inner = cardList?.firstElementChild
  expect(cardList?.className).toContain('overflow-x-auto'); expect(inner?.className).toMatch(/w-max.*min-w-full.*px-\[61px\]/)
  expect(Array.from(inner?.querySelectorAll('button') ?? []).every((b) => b.className.includes('shrink-0'))).toBe(true)
  expect(findButtons('가나다라마바사아자차 프로필 열기')[0].querySelector('span')?.className).toContain('truncate')
  clickButton('프로필 관리'); expect(container.querySelector('[data-testid="profile-manage-list"]')?.className).toContain('overflow-y-auto')
  expect(Array.from(container.querySelectorAll('[data-testid="profile-manage-list"] p')).find((el) => el.textContent === '가나다라마바사아자차')?.className).toContain('truncate')
})
test('기존 ChildProfile을 draft로 넘겨도 id·filterLevel이 덮어쓰이지 않고 상단 제목은 클릭을 가리지 않는다', async () => {
  const existing: ChildProfile = { id: 'child-1', nickname: '하나', ageGroup: '6-7', avatar: 'rabbit', filterLevel: 'balanced' }
  const draftProfile: ChildProfile = { id: 'child-99', nickname: '복제', ageGroup: '5', avatar: 'dino', filterLevel: 'respect' }
  expect(createChildProfile(draftProfile, [existing])).toEqual({ id: 'child-2', nickname: '복제', ageGroup: '5', avatar: 'dino', filterLevel: 'strict' })
  expect(createChildProfile(existing, [existing])).toEqual({ id: 'child-2', nickname: '하나', ageGroup: '6-7', avatar: 'rabbit', filterLevel: 'balanced' })
  expect(updateChildProfile(existing, draftProfile)).toEqual({ id: 'child-1', nickname: '복제', ageGroup: '5', avatar: 'dino', filterLevel: 'balanced' })
  const repo = createLocalChildProfileRepository([existing])
  expect(await repo.create(draftProfile)).toEqual({ id: 'child-2', nickname: '복제', ageGroup: '5', avatar: 'dino', filterLevel: 'strict' })
  expect(await repo.update('child-1', draftProfile)).toEqual({ id: 'child-1', nickname: '복제', ageGroup: '5', avatar: 'dino', filterLevel: 'balanced' })
  renderAt(<ParentChildProfileFlow guardianVerified />)
  expect(Array.from(container.querySelectorAll('p')).find((el) => el.textContent === '자녀 프로필')?.className).toContain('pointer-events-none')
  clickButton('프로필 관리'); expect(Array.from(container.querySelectorAll('h1, p')).find((el) => el.textContent === '프로필 관리')?.className).toContain('pointer-events-none')
})
test('nextChildProfileId는 안전 정수 경계와 초대형 숫자 ID에서도 무한 루프 없이 단조 증가한다', () => {
  expect(nextChildProfileId([{ id: 'child-9007199254740991' }])).toBe('child-9007199254740992')
  expect(nextChildProfileId([{ id: 'child-9007199254740992' }])).toBe('child-9007199254740993')
  expect(nextChildProfileId([{ id: 'child-9007199254740990' }, { id: 'child-9007199254740991' }])).toBe('child-9007199254740992')
  expect(nextChildProfileId([{ id: 'child-99999999999999999999999999999999' }])).toBe('child-100000000000000000000000000000000')
  expect(nextChildProfileId([{ id: `child-${'9'.repeat(320)}` }])).toBe(`child-1${'0'.repeat(320)}`)
})
