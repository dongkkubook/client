export type KidStageScreen = 'SCR-27' | 'SCR-28' | 'SCR-03' | 'W-12' | 'W-13'
export interface SpeechLines { readonly lead: string; readonly highlight: string }
export interface KidStoryScene {
  readonly id: string
  readonly title: string
  readonly narrator: string
  readonly mascot: { readonly name: string; readonly description: string }
  readonly script: { readonly intro: string; readonly narration: string; readonly question: string }
  readonly beats: Record<'SCR-27' | 'SCR-28' | 'SCR-03', SpeechLines>
}
export const dinosaurRiverScene: KidStoryScene = {
  id: 'dinosaur-river',
  title: '강 앞의 공룡',
  narrator: '토끼 친구',
  mascot: { name: '공룡', description: '강 앞에 멈춘 초록 공룡' },
  script: { intro: '작은 마을에 공룡이 살았어요!', narration: '어? 다리가 없어졌어요!', question: '누가 공룡을 도와줄까요?' },
  beats: {
    'SCR-27': { lead: '작은 마을에', highlight: '공룡이 살았어요!' },
    'SCR-28': { lead: '어? 다리가', highlight: '없어졌어요!' },
    'SCR-03': { lead: '누가 공룡을', highlight: '도와줄까요?' },
  },
}
export interface SceneQuestionCallbacks { onReplayQuestion: (question: string) => void; onRequestSceneGeneration: (sceneId: string) => void }
export const sceneQuestionDoubles: SceneQuestionCallbacks = { onReplayQuestion: () => {}, onRequestSceneGeneration: () => {} }
export const kidAsset = (name: string) => `/assets/kid/${name}`
