// 한 질문에서 못 알아들은 일과 아이가 아니라고 한 말을 기억해, 한 번 더 들을지 사진을 보여 줄지 정한다.
import type { Scene } from '../../api/storyClient'
import { photosFor, sameWord } from './photoPick'

/** 물음과 사진으로 걸 보기 */
export type Question = Pick<NonNullable<Scene['question']>, 'text' | 'hints'>
type Asked = { question?: Question | null }

export function createAskBack() {
  let asked: Asked | undefined
  let missed = false
  let refused: string[] = []
  const again = () => missed || refused.length > 0
  const isRefused = (word: string) => refused.some((one) => sameWord(one, word))
  return {
    /** 지금 장면. 장면이 바뀌거나 답을 보냈으면(sent) 처음부터 센다 */
    at(scene: Asked | undefined, sent: boolean) {
      if (scene === asked && !sent) return
      asked = scene
      missed = false
      refused = []
    },
    /** 이 질문을 다시 듣는 중인지 */
    again,
    /** 못 알아들었거나 말이 없었다. 처음이면 한 번 더 듣고, 아니면 true로 사진을 보여 줄 때라고 알린다 */
    miss() {
      const due = again()
      missed = true
      return due
    },
    /** 아이가 아니라고 했다 */
    refuse(word: string) {
      refused.push(word)
    },
    /** 아이가 아니라고 한 말인지. 또 들려도 다시 묻지 않는다 */
    refused: isRefused,
    /** 두 번째로 아니라고 한 말인지. 더 듣지 않고 사진을 보여 준다 */
    stuck: (word: string) => refused.length > 1 && isRefused(word),
    /** 보여 줄 사진 두 장. 팻말에 적힌 말(sign)은 아니라고 할 수 있으므로 미리 뺀다 */
    photos: (sign?: string) => photosFor(asked?.question, sign ? [...refused, sign] : refused),
  }
}
