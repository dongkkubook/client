// 길잡이: Figma 프로토타입 연결(flow.json)을 따라 화면을 옮긴다. React와 DOM을 모른다.
import type { Action, Flow, Hot, Reaction, ScreenDef, Transition } from '../data/types'
import { evaluate, type Vars } from './expr'

/** 눌림 느낌이 보인 뒤 다른 장면으로 넘어가기까지(ms) */
const TAP_DELAY = 150
/** 방금 누른 버튼이 그 자리에 남았을 때, 화면이 다 바뀐 뒤에도 더 쉬는 시간(ms) */
const REST_MARGIN = 300
/** 새로 나타난 누를 곳이 눌리지 않는 시간(ms). 앞 화면을 누르던 손가락으로 새 버튼을 잘못 누르지 않게 한다 */
export const FRESH_MS = 1000

/** 화면에 놓는 누를 곳. index는 그 화면의 hots 안 순서, layer는 눌림 느낌을 줄 층 id */
export type HotSpot = { index: number; name: string; box: number[]; layer?: string }
/** cur는 지금 화면 id. 첫 화면이 뜨기 전에는 null */
export type GuideState = { cur: string | null; vars: Vars; hots: HotSpot[] }

/** 층 대신 직접 그리는 화면(입체 홈)에 대해 길잡이가 알아야 하는 것. group이 같으면 한 화면으로 본다 */
export type GuideCustom = {
  group: string
  /** 이 상태에서는 스스로 움직이는 중이라 타이머도 누를 곳도 두지 않는다 */
  busy: (id: string) => boolean
}

/** 길잡이가 화면 쪽에 시키는 일. 화면 그리기는 layers/player.ts, 나머지는 kidApp.ts가 맡는다 */
export type GuideHost = {
  /** 화면을 바꾼다. 누르기를 모두 막을 시간(ms)을 돌려준다 */
  show(id: string, from: string | null, duration: number): number
  /** 지금 장면에서 이어 그리는 화면인지 */
  joins(id: string): boolean
  /** 그 층이 보이기 시작할 때까지 남은 시간(ms). 앞 화면에서도 보이던 층이면 null */
  appears(layer: string): number | null
  /** 직접 그리는 화면이 스스로 다음 상태에 닿았다 */
  arrive(id: string): void
  /** 화면이 자리를 잡았다. around는 한 번에 갈 수 있는 화면들 */
  settled(id: string, around: string[]): void
  pressed(hot: Hot): void
  /** 그 화면의 그림이 준비됐는지 */
  ready(id: string): boolean
  prepare(id: string): Promise<void>
  /** 글이 없으면 "아직 넣지 않은 화면" 알림 */
  toast(text?: string): void
  toggle(what: 'music'): void
  open(what: 'parentGate'): void
}

export type GuideOptions = {
  screens: Record<string, ScreenDef>
  flow: Flow
  store: { get(): GuideState; set(part: Partial<GuideState>): void }
  host: GuideHost
  custom?: Record<string, GuideCustom>
  /** 움직임 줄이기: 기다리는 시간도 줄인다 */
  calm?: boolean
}

const trigger = (hot: Hot | undefined, type: string): Reaction | undefined => hot?.on.find((on) => on.t.type === type)

/** 연결이 가는 화면 id를 조건 안쪽까지 모은다 */
const destinations = (actions: Action[]): string[] =>
  actions.flatMap((a) => ('go' in a ? [a.go] : 'if' in a ? a.if.flatMap((branch) => destinations(branch.a)) : []))

export const initialGuideState = (flow: Flow): GuideState => ({
  cur: null,
  vars: Object.fromEntries(Object.entries(flow.vars).map(([id, v]) => [id, v.def])),
  hots: [],
})

export function createGuide({ screens, flow, store, host, custom = {}, calm = false }: GuideOptions) {
  let lockUntil = 0
  /** 누를 곳(HotSpot.index)마다 눌리기 시작하는 때 */
  let pressableFrom = new Map<number, number>()
  let timers: ReturnType<typeof setTimeout>[] = []
  let disposed = false
  /** 그림을 기다리는 이동의 차례. 더 늦게 시작한 이동이 이긴다 */
  let waitId = 0

  const now = () => performance.now()
  const cur = () => store.get().cur
  /** 아직 그 화면인지. 직접 그리는 화면이 스스로 상태를 바꾼 것은 옮긴 것으로 치지 않는다 */
  const still = (id: string | null) => {
    const at = cur()
    return at === id || !!(at && id && custom[id] && custom[id].group === custom[at]?.group)
  }
  const has = (id: string) => !!(custom[id] || screens[id]?.layers.length)
  const hotsOf = (id: string | null): Hot[] => (id ? flow.screens[id]?.hots ?? [] : [])
  const lockFor = (ms: number) => { lockUntil = Math.max(lockUntil, now() + ms) }
  const after = (ms: number, fn: () => void) => { timers.push(setTimeout(fn, ms)) }
  const clearTimers = () => { timers.forEach(clearTimeout); timers = [] }

  // 액션을 차례로 한다. 화면을 옮기거나 알림을 띄우면 거기서 멈춘다. pushed는 누른 곳(HotSpot.index)이고, 저절로 옮길 때는 없다
  const exec = (actions: Action[], pushed?: number): boolean => {
    for (const a of actions) {
      if ('set' in a) store.set({ vars: { ...store.get().vars, [a.set]: evaluate(a.v, store.get().vars) } })
      else if ('if' in a) {
        const { vars } = store.get()
        const branch = a.if.find(({ c }) => c === null || evaluate(c, vars))
        if (branch && exec(branch.a, pushed)) return true
      } else if ('go' in a) {
        go(a.go, a.tr, pushed)
        return true
      } else if ('toast' in a) {
        host.toast(a.toast)
        return true
      } else if ('open' in a) {
        host.open(a.open)
        return true
      } else if ('toggle' in a) host.toggle(a.toggle)
    }
    return false
  }

  const hotSpots = (id: string): HotSpot[] =>
    custom[id]?.busy(id)
      ? []
      : hotsOf(id).flatMap((hot, index) => (hot.box && trigger(hot, 'ON_CLICK') ? [{ index, name: hot.n, box: hot.box, layer: hot.layer }] : []))

  // 새로 나타난 누를 곳은 보이기 시작한 때부터 FRESH_MS 동안 눌리지 않는다. 앞 화면에서도 그 자리에 있던 것은 그대로 이어 쓰고,
  // 그림은 줄곧 보였는데 누를 곳만 돌아온 것(방금 내려놓은 책)은 바로 눌린다. quick은 화면이 다 바뀔 때까지만 쉰다.
  // 방금 누른 것이 그 자리에 그대로 있으면(뒤로) 화면이 다 바뀔 때까지 쉰다. 연달아 눌러 두 화면을 한꺼번에 돌아가지 않게 한다
  const freshen = (id: string, duration = 0, pushed?: number) => {
    const { hots } = store.get()
    pressableFrom = new Map(
      hotSpots(id).map(({ index, name, box, layer }) => {
        const same = hots.find((h) => h.name === name && h.box.join() === box.join())
        if (same) return [index, same.index === pushed ? now() + duration + REST_MARGIN : (pressableFrom.get(same.index) ?? 0)]
        const wait = layer ? host.appears(layer) : 0
        return [index, wait === null ? 0 : now() + wait + (hotsOf(id)[index].quick ? duration : FRESH_MS)]
      }),
    )
  }
  /** 새로 나타나 아직 눌리지 않는 곳인지 */
  const resting = (index: number) => now() < (pressableFrom.get(index) ?? 0)

  // 기다리는 시간(AFTER_DELAY)은 Figma처럼 화면이 다 바뀐 뒤(wait)부터 센다
  const settle = (id: string, wait = 0) => {
    store.set({ hots: hotSpots(id) })
    if (!custom[id]?.busy(id)) {
      for (const { t, a } of hotsOf(id).flatMap((hot) => hot.on)) {
        if (t.type !== 'AFTER_DELAY') continue
        const ms = (t.delay ?? 0) * 1000 + wait
        after(calm ? Math.min(ms, 60) : ms, () => { if (cur() === id) exec(a) })
      }
    }
    const next = hotsOf(id).flatMap((hot) => hot.on).flatMap((on) => destinations(on.a))
    const group = custom[id]?.group
    host.settled(id, [...new Set(next)].filter((to) => has(to) && !(group && custom[to]?.group === group)))
  }

  /** 직접 그리는 화면이 스스로 다음 상태에 닿았을 때. 그 사이에 다른 곳으로 떠났으면 따르지 않는다 */
  const arrive = (id: string) => {
    if (disposed || custom[id]?.group !== custom[cur() ?? '']?.group) return
    clearTimers()
    store.set({ cur: id })
    host.arrive(id)
    freshen(id)
    settle(id)
  }

  const go = (id: string, tr?: Transition, pushed?: number) => {
    if (disposed) return
    if (!has(id)) return host.toast()
    const from = cur()
    const mine = ++waitId
    // 그림이 다 올 때까지 지금 화면에 머문다. 빈 화면이 깜빡이지 않게 한다
    if (!host.ready(id)) {
      host.prepare(id).then(() => { if (!disposed && mine === waitId && still(from)) go(id, tr, pushed) })
      return
    }
    clearTimers()
    store.set({ cur: id })
    const duration = !tr || tr.type === 'INSTANT' ? 0 : Math.round((tr.d ?? 0.3) * 1000)
    lockFor(host.show(id, from, duration))
    // 앞 화면이 없으면 누르던 손가락도 없다
    if (from) freshen(id, duration, pushed)
    settle(id, duration)
  }

  /** 누를 곳을 눌렀다. index는 HotSpot.index */
  const tap = (index: number) => {
    if (now() < lockUntil || resting(index)) return
    const at = cur()
    const hot = hotsOf(at)[index]
    const on = trigger(hot, 'ON_CLICK')
    if (!on) return
    host.pressed(hot)
    // 켜고 끄는 버튼은 화면을 옮기지 않으므로 기다리지 않는다
    if (on.a.every((a) => 'toggle' in a)) {
      exec(on.a)
      return
    }
    const follow = () => {
      if (!disposed && still(at)) exec(on.a, index)
    }
    // 같은 장면 안에서 고르는 것(책, 인형)은 바로 따라간다. 아무리 빠르게 바꿔 눌러도 놓치지 않는다
    const next = destinations(on.a)
    if (next.length && next.every(host.joins)) return follow()
    lockFor(300)
    setTimeout(follow, calm ? 0 : TAP_DELAY)
  }

  return {
    go,
    arrive,
    tap,
    resting,
    dispose() {
      disposed = true
      clearTimers()
    },
  }
}

export type Guide = ReturnType<typeof createGuide>
