import { create } from 'zustand'
import { kidData } from './data'
import { initialGuideState, type GuideState } from './flow/guide'

/** 아이 화면만 쓰는 상태. 여러 모드가 함께 쓰는 값은 stores/session.ts에 있다 */
export type KidState = GuideState & {
  /** 음악을 켰는지. 소리는 아직 없고 버튼 모습만 바뀐다 */
  music: boolean
  /** 알림 글과, 지금 보이는지 */
  toast: string
  toastOn: boolean
}

/** 아이 모드에 들어올 때마다 새로 시작하는 값. 음악은 나갔다 와도 그대로 둔다 */
export const freshKidState = () => ({ ...initialGuideState(kidData.flow), toast: '', toastOn: false })

// 엔진은 getState·setState로 읽고 쓰고, React는 필요한 값만 골라 읽는다
export const useKid = create<KidState>(() => ({ ...freshKidState(), music: true }))
