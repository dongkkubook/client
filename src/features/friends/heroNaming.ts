// 그린 주인공과 친구의 이름 듣기: 녹음을 서버에 보내 이름을 알아듣는다. 말이 없거나 못 알아들으면 한 번만 다시 묻고, 또 안 되면 있던 이름을 두거나 그림에 가장 많은 색으로 짓는다. 녹음과 이름은 저장하지 않는다.
import { ApiError } from '../../api/request'
import { hearStart } from '../../api/storyClient'
import { nameIn, namingOf } from './heroName'

export type HeroNamingOptions = {
  /** 고른 아이. 없으면 빈 글이고, 서버에 묻지 않는다 */
  child: () => string
  /** 마이크를 끄고 녹음한 것을 받는다 */
  record: () => Promise<Blob>
  /** 말로 붙인 이름을 적는다. 없으면 있던 이름을 두고, 그것도 없으면 색 이름을 적는다 */
  keep: (name?: string) => void
  /** 다시 묻는 화면이나 이름이 붙은 화면으로 간다 */
  go: (step: 'turn' | 'named') => void
}

export function createHeroNaming({ child, record, keep, go }: HeroNamingOptions) {
  let hearing: AbortController | undefined
  let again = false
  return {
    /** 한 번 못 알아들어 다시 묻는 중인지 */
    again: () => again,
    /** 말을 마쳤다. silent면 목소리가 들리지 않아 서버에 보내지 않는다 */
    async listen(silent: boolean) {
      if (hearing) return
      const request = (hearing = new AbortController())
      let name: string | undefined
      /** 로그인이나 동의, 인터넷 때문이면 다시 물어도 듣지 못한다 */
      let retry = !again && !!child()
      try {
        const audio = silent || !child() ? undefined : await record()
        if (audio?.size) name = nameIn(await hearStart(child(), audio, request.signal) ?? '')
      } catch (error) {
        retry &&= error instanceof ApiError && error.code === 'NO_SPEECH'
      }
      // 화면이 바뀔 때(cancel)까지 듣는 중으로 두어, 그 사이에 또 눌러도 두 번 보내지 않는다
      if (request.signal.aborted) return
      if (!name && retry) {
        again = true
        return go('turn')
      }
      keep(name)
      go('named')
    },
    /** 화면을 떠나면 듣던 것을 그만둔다 */
    cancel() {
      hearing?.abort()
      hearing = undefined
    },
    /** 말하기 밖으로 나가면 처음부터 다시 묻는다 */
    entered(id: string) {
      const at = namingOf(id)
      if (id !== at?.turn && id !== at?.talking) again = false
    },
  }
}
