// "다 했어요!"를 보여 줄지 정한다. 무엇을 그렸는지 알아볼 수 있을 때 보여 주고, 알아볼 수 없게 되면 다시 숨긴다.
// 알아보는 일은 나중에 AI가 한다. AI를 붙일 때는 enoughInk 대신 Recognizer 하나를 만들어 createJudge에 넘기면 된다.
import { inkOf, type Drawing } from '../../../../drawing-engine'

/** 그림을 보고 무엇인지 알아볼 수 있으면 true. 판단하지 못했으면(연결 끊김 등) 실패시킨다 */
export type Recognizer = (art: HTMLCanvasElement) => Promise<boolean>

/** 손을 떼고 이만큼(ms) 쉬면 판단한다. 이어서 긋는 선마다 AI를 부르지 않게 한다 */
export const REST_MS = 700
/** 버튼이 숨은 채 이만큼(ms) 지나면 알아보지 못했어도 보여 준다. 다 그린 아이가 갇히지 않게 한다. 임시 값이라 팀과 정한다 */
export const GIVE_UP_MS = 20_000
/** AI가 붙기 전까지의 임시 기준: 도화지에서 자국이 차지하는 넓이. 보통 굵기로 도화지 폭의 12%쯤 그은 양이다 */
export const ENOUGH = 0.0025
const enoughInk: Recognizer = async (art) => {
  const ink = inkOf(art)
  if (ink === null) throw new Error('그림을 읽을 수 없음')
  return ink >= ENOUGH
}

/** 그림 한 장을 지켜본다. 보여 줄지가 바뀌면 changed를 부른다 */
export function createJudge(doc: Drawing, art: () => HTMLCanvasElement, changed: () => void, ask: Recognizer = enoughInk) {
  let ready = false
  let timer: ReturnType<typeof setTimeout> | undefined
  /** 판단의 차례. 그사이에 그림이 바뀌었으면 늦게 온 답은 버린다 */
  let turn = 0
  /** 오래 기다리는 시간을 재는 중인지, 다 기다려서 그냥 보여 주기로 했는지 */
  let patience: ReturnType<typeof setTimeout> | undefined
  let gaveUp = false
  /** 버튼이 보이던 그림을 지웠을 때의 명령 수 → 다 기다려서 나온 버튼이었는지. 되돌려서 그 수가 되면 버튼도 바로 돌아온다 */
  const wiped = new Map<number, boolean>()

  const set = (next: boolean) => {
    if (next === ready) return
    ready = next
    changed()
  }
  const rest = () => {
    clearTimeout(patience)
    patience = undefined
  }
  const wait = () => {
    patience ??= setTimeout(() => {
      gaveUp = true
      set(true)
    }, GIVE_UP_MS)
  }
  const judge = async () => {
    const mine = turn
    // 판단하지 못했으면 보여 준다
    const ok = await ask(art()).catch(() => true)
    if (mine !== turn) return
    if (ok) {
      rest()
      set(true)
    } else if (!gaveUp) {
      // 한번 기다려서 나온 버튼은 다시 숨기지 않는다
      set(false)
      wait()
    }
  }
  const unsubscribe = doc.subscribe((change) => {
    if (change === 'tools') return
    clearTimeout(timer)
    turn++
    const count = doc.commands.length
    if (!doc.inked) {
      if (ready && (change === 'clear' || change === 'commit')) wiped.set(count - 1, gaveUp)
      rest()
      gaveUp = false
      return set(false)
    }
    // 긋는 동안에는 앞에서 판단한 것을 그대로 둔다
    if (change === 'begin') return
    timer = setTimeout(judge, REST_MS)
    const was = change === 'undo' ? wiped.get(count) : undefined
    if (was !== undefined) {
      wiped.delete(count)
      rest()
      gaveUp = was
      set(true)
    }
    if (!ready) wait()
  })

  return {
    get ready() {
      return ready
    },
    stop() {
      unsubscribe()
      clearTimeout(timer)
      turn++
      rest()
    },
  }
}
