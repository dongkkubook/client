import { create } from 'zustand'
import type { StageProps } from '../stages/story/StoryStage'
import type { Command } from '../drawing-engine'
import { createKeep, type Cloud } from '../api/offline'
import { setFriendList, setFriendPick, useSession } from '../stores/session'
import { screenData } from './screenData'
import { demoFriends, firstFriends, FRIEND_PICK, friendIds, friendVars, isDrawn, NAME_AT } from '../features/friends'
import { demoTale, TALE } from '../features/shelf'
import { initialGuideState, type GuideState } from '../screen-player/guide'

/** 아이 화면만 쓰는 상태. 여러 모드가 함께 쓰는 값은 stores/session.ts에 있다 */
export type PlayState = GuideState & {
  /** 음악을 켰는지. 소리는 아직 없고 버튼 모습만 바뀐다 */
  music: boolean
  /** 알림 글과, 지금 보이는지 */
  toast: string
  toastOn: boolean
  /** 인터넷이 끊겨 하던 화면 위에 띄운 구름 (app/RestingCloud.tsx) */
  cloud: Cloud | null
  /** 구름에서 홈으로 가는 중이면 그때의 구름. 홈의 그림을 기다리는 동안에도 덮고 있어, 하던 화면이 드러나 눌리지 않는다 */
  leaving: Cloud | null
  /** 화면 층 뒤에 까는 이야기 무대(stages/story). features/story/stageControl.ts가 정한다 */
  stage: StageProps | null
  /** 직접 그린 친구의 그림. 친구의 고유 번호 → 그리기 명령 */
  drawings: ReadonlyMap<string, readonly Command[]>
  /** 이젤에서 그려 오려 낸 주인공. 그 이야기에만 나와, 내 친구에 넣지도 아이의 것으로 기억하지도 않는다. color는 그림에 가장 많은 색의 이름, name은 아이가 말로 붙였거나 색으로 지은 이름이고, byColor면 색으로 지은 것이다 */
  hero?: { id: string; commands: readonly Command[]; color: string; name?: string; byColor?: boolean }
  /** 앱이 스스로 이어 고른 아이 (app/useSavedChild.ts) */
  resumed?: string
}

const first = () => ({ ...initialGuideState(screenData.flow), toast: '', toastOn: false, cloud: null, leaving: null, stage: null, drawings: new Map(), hero: undefined, resumed: undefined })

/** 고른 아이. 고르기 전이면 빈 글 */
export const childId = () => (useSession.getState().profile as { id: string } | null)?.id ?? ''

/** 아이 모드에 들어올 때마다 새로 시작하는 값. 음악은 그대로 두고, 친구는 지금 아이의 것을 꺼낸다 */
export const freshState = () => {
  const fresh = first()
  const { friendPicks, friendLists } = useSession.getState()
  const list = friendLists.get(childId())
  const pick = friendPicks.get(childId()) ?? fresh.vars[FRIEND_PICK]
  const friends = { ...friendVars(list?.ids ?? firstFriends(demoFriends(window.location.search, import.meta.env.DEV)), list?.names), [FRIEND_PICK]: pick }
  return { ...fresh, drawings: list?.drawings ?? fresh.drawings, vars: { ...fresh.vars, ...friends, [TALE]: demoTale(window.location.search, import.meta.env.DEV) } }
}

// 엔진은 getState·setState로 읽고 쓰고, React는 필요한 값만 골라 읽는다
export const usePlay = create<PlayState>(() => ({ ...first(), music: true }))

/** 인터넷이 끊기면 구름을 띄우고 될 때까지 다시 한다 */
export const keep = createKeep((cloud) => usePlay.setState({ cloud }))

/** 개발용: 지금 아이의 친구를 처음부터 있던 count명으로 되돌린다 */
export const resetFriends = (count: number) => setFriendList(childId(), { ids: firstFriends(count), drawings: new Map() })
/** 개발용: 버튼으로 고른 목록만 지운다. 아이가 그린 친구가 있는 목록은 남긴다 */
export const dropDemoFriends = () => useSession.setState(({ friendLists }) => ({ friendLists: new Map([...friendLists].filter(([, { ids }]) => ids.some(isDrawn))) }))

// 친구를 정하거나 그리면 지금 아이의 것으로 기억한다. 로그아웃과 탈퇴 때 세션과 함께 비워진다
usePlay.subscribe(({ vars, drawings }, before) => {
  if (vars[FRIEND_PICK] !== before.vars[FRIEND_PICK]) setFriendPick(childId(), String(vars[FRIEND_PICK]))
  // 액자에서 빠진 친구의 그림은 남기지 않는다
  const ids = friendIds(vars)
  if (ids.some(isDrawn) && ids.join() !== friendIds(before.vars).join()) setFriendList(childId(), { ids, names: NAME_AT.map((at) => String(vars[at])), drawings: new Map([...drawings].filter(([id]) => ids.includes(id))) })
})

// 개발 중에 자료나 상태 파일을 고치면 새 상태가 만들어져, 돌고 있던 엔진과 React가 서로 다른 상태를 본다. 그때는 화면을 새로 연다
import.meta.hot?.accept(() => window.location.reload())
