import { create } from 'zustand'
import type { StageProps } from '../../stages/story/StoryStage'
import { setFriendPick, useSession } from '../../stores/session'
import { kidData } from './data'
import { demoFriends, FRIEND_PICK, friendVars } from './data/friendPicks'
import { demoTale, TALE } from './data/storyBook'
import { initialGuideState, type GuideState } from './flow/guide'

/** 아이 화면만 쓰는 상태. 여러 모드가 함께 쓰는 값은 stores/session.ts에 있다 */
export type KidState = GuideState & {
  /** 음악을 켰는지. 소리는 아직 없고 버튼 모습만 바뀐다 */
  music: boolean
  /** 알림 글과, 지금 보이는지 */
  toast: string
  toastOn: boolean
  /** 화면 층 뒤에 까는 이야기 무대(stages/story). layers/screens/storyStageControl.ts가 정한다 */
  stage: StageProps | null
  /** 개발용 버튼으로 바꾼 친구 목록 */
  demoList?: number
  /** 앱이 스스로 이어 고른 아이 (useSavedChild.ts) */
  resumed?: string
}

const first = () => ({ ...initialGuideState(kidData.flow), toast: '', toastOn: false, stage: null, resumed: undefined })

/** 고른 아이. 고르기 전이면 빈 글 */
export const childId = () => (useSession.getState().profile as { id: string } | null)?.id ?? ''

/** 아이 모드에 들어올 때마다 새로 시작하는 값. 음악은 그대로 두고, 친구는 지금 아이가 정한 친구를 꺼낸다 */
export const freshKidState = () => {
  const fresh = first()
  const pick = useSession.getState().friendPicks.get(childId()) ?? fresh.vars[FRIEND_PICK]
  const friends = { ...friendVars(useKid.getState().demoList ?? demoFriends(window.location.search, import.meta.env.DEV)), [FRIEND_PICK]: pick }
  return { ...fresh, vars: { ...fresh.vars, ...friends, [TALE]: demoTale(window.location.search, import.meta.env.DEV) } }
}

// 엔진은 getState·setState로 읽고 쓰고, React는 필요한 값만 골라 읽는다
export const useKid = create<KidState>(() => ({ ...first(), music: true }))

// 친구를 정하면 지금 아이의 것으로 기억한다. 로그아웃과 탈퇴 때 세션과 함께 비워진다
useKid.subscribe(({ vars }, before) => {
  if (vars[FRIEND_PICK] !== before.vars[FRIEND_PICK]) setFriendPick(childId(), String(vars[FRIEND_PICK]))
})

// 개발 중에 자료나 상태 파일을 고치면 새 상태가 만들어져, 돌고 있던 엔진과 React가 서로 다른 상태를 본다. 그때는 화면을 새로 연다
import.meta.hot?.accept(() => window.location.reload())
