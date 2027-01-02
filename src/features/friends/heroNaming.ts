// 그린 주인공과 친구의 이름 짓기: 녹음을 서버에 보내 이름을 알아듣는다(createHeroNaming). 말이 없거나 못 알아들으면 한 번만 다시 묻고, 또 안 되면 있던 이름을 두거나 그림에 가장 많은 색으로 짓는다(createNaming). 녹음과 이름은 저장하지 않는다.
import { ApiError } from '../../api/request'
import { hearPlay } from '../../api/playClient'
import { hearStart } from '../../api/storyClient'
import { FRIEND_PAPER, HERO_PAPER, LAYER, NO_CHILD } from '../../figma/ids'
import type { Vars } from '../../screen-player/expr'
import type { Hot, ScreenDef } from '../../screen-player/types'
import { FRIEND_DRAW } from '../drawing'
import { CAN_NAME, nameIn, namingOf, SPOKE, withHeroName } from './heroName'
import { BY_COLOR, NEW_COLOR, NEW_NAME } from './picks'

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
        if (audio?.size) name = nameIn(await (child() === NO_CHILD ? hearPlay(audio, request.signal, true) : hearStart(child(), audio, request.signal)) ?? '')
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

export type NamingHost = Pick<HeroNamingOptions, 'child' | 'record'> & {
  cur(): string | null
  /** 내 친구에서 그린 친구의 이름과 색은 변수에 있다 */
  vars(): Vars
  setVars(some: Vars): void
  /** 이젤에서 그린 주인공 */
  hero(): { name?: string; color: string } | undefined
  nameHero(name: string | undefined, byColor: boolean): void
  go(id: string): void
}

/** 이름을 언제 묻고, 무엇으로 짓고, 언제 지우는지 정한다. 바뀐 화면과 누른 것은 app이 알려 준다 */
export function createNaming({ child, record, cur, vars, setVars, hero, nameHero, go }: NamingHost) {
  /** 지금 이름을 짓는 차례. 이젤의 주인공이나 내 친구에서 그린 친구다 */
  const paper = () => namingOf(cur() ?? '')
  const isAt = (step: 'hello' | 'turn' | 'talking' | 'named') => cur() === paper()?.[step]
  /** 말로 이름을 붙일 수 있는지. 아이를 골랐으면 로그인과 AI 동의는 마친 것이다 */
  const canName = () => !!child() && navigator.onLine
  /** 이름이 붙은 화면에 "바꿀래!"가 있는지. 들어올 때 정해, 보는 동안 인터넷이 끊기거나 이어져도 버튼이 사라지거나 나타나지 않는다 */
  let renames = false
  const nameOf = (at = paper()) => (at === FRIEND_PAPER ? String(vars()[NEW_NAME]) : hero()?.name)
  const keepName = (name?: string, byColor = false, at = paper()) => (at === FRIEND_PAPER ? setVars({ [NEW_NAME]: name ?? '', [BY_COLOR]: byColor }) : nameHero(name, byColor))
  /** 말로 붙이지 못했으면 있던 이름을 그대로 두고, 아직 없으면 그림에 가장 많은 색으로 짓는다. 이것도 새 종이를 쓸 때까지 다시 묻지 않는다 */
  const keep = (name?: string) => {
    if (!name && nameOf()) return
    keepName(name ?? (paper() === FRIEND_PAPER ? String(vars()[NEW_COLOR]) : hero()?.color), !name)
  }
  const { again, listen, cancel, entered } = createHeroNaming({ child, record, keep, go: (step) => go(paper()![step]) })
  return {
    paper,
    isAt,
    keep,
    listen,
    cancel,
    entered(id: string, from: string | null) {
      entered(id)
      // 새 종이에 그리면 이름을 다시 짓는다. 친구는 그릴 때마다 새 종이다
      if (id === HERO_PAPER.wiped) keepName(undefined, false, HERO_PAPER)
      if (id === FRIEND_DRAW.wiped || (id === FRIEND_DRAW.blank && from !== FRIEND_DRAW.drawn)) keepName(undefined, false, FRIEND_PAPER)
      if (id === namingOf(id)?.named) renames = canName()
    },
    /** 화면에 지금 이름을 쓴다 */
    dress: (def: ScreenDef) => withHeroName(def, nameOf(namingOf(def.id)), again(), isAt('named') ? renames : canName()),
    pressed(hot: Hot) {
      // 이름을 물을 수 없으면 색으로 짓는다
      if (isAt('hello') && hot.n.startsWith('다 그렸어!') && !canName()) keep()
      setVars({ [CAN_NAME]: canName() })
    },
    hides: (hot: Hot) => hot.id === LAYER.rename && !renames,
    reads: (id: string) => id === namingOf(id)?.talking,
    /** 말을 마치고 이름이 붙은 화면으로 가려는 것이면 먼저 듣는다. 다 들으면 스스로 간다 */
    hears(to: string, from: string | null, tapped: boolean) {
      const at = namingOf(to)
      if (!at || to !== at.named || from !== at.talking) return false
      void listen(!tapped && !vars()[SPOKE])
      return true
    },
    /** 이미 지은 이름이 있으면 다시 묻지 않고 바로 갈 화면 */
    skips(to: string, from: string | null) {
      const at = namingOf(to)
      return at && to === at.turn && from === at.hello && nameOf(at) ? at.named : undefined
    },
  }
}
