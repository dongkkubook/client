// 길잡이: Figma 프로토타입 연결(flow.json)을 따라 화면을 옮긴다. React와 DOM을 모른다.
import type { Action, Flow, Hot, Reaction, ScreenDef, Transition } from './types'
import { evaluate, type Vars } from './expr'
import { createTimers } from './timers'

/** 눌림 느낌이 보인 뒤 다른 장면으로 넘어가기까지(ms) */
const TAP_DELAY = 150
/** 새로 나타난 누를 곳이 눌리지 않는 시간(ms). 눈에 보이면 바로 눌리게 한다 */
export const FRESH_MS = 100
/** 다음 화면에서 방금 누른 자리를 다시 눌러도 받지 않는 시간(ms). 두 번 톡톡 누른 손가락에 다음 화면까지 넘어가지 않게 한다 */
export const SAME_SPOT_MS = 700
/** 그 자리에 있는 것이 고르기만 하는 것(책, 친구)일 때. 되돌릴 수 있으니 아주 빠른 두 번 누르기만 거른다 */
export const SAME_SPOT_PICK_MS = 200
/** 방금 누른 자리로 보는 거리(px) */
export const SAME_SPOT = 60
/** 화면을 눌러 움직임을 서둘러 끝냈을 때 쉬는 시간(ms). 어디를 연달아 누르고 있을지 몰라 모두 쉰다 */
export const MASH_MS = 1000
/** 친구를 만지며 노는 동안에는 저절로 넘어가지 않는다. 마지막으로 만진 뒤 적어도 이만큼(ms) 기다린다 */
export const PLAY_MS = 3000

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

/** 길잡이가 화면 쪽에 시키는 일. 화면 그리기는 switcher.ts(기능이 할 일은 담당), 나머지는 app/engine.ts가 맡는다 */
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
  /** 보고 있지 않은 동안(hold) 저절로 넘어가지 않을 화면 */
  holds?: (id: string) => boolean
  /** 지금은 받지 않을 버튼인지 (그림을 긋는 동안 화면을 떠나는 버튼) */
  shuts?: (hot: Hot) => boolean
  /** 지금은 보이지 않아 누를 곳을 두지 않을 버튼인지. 바뀌면 refresh를 부른다 */
  hides?: (hot: Hot) => boolean
  /** 무대가 다음 화면으로 넘겨주므로 기다리는 시간(AFTER_DELAY)을 두지 않을 화면인지 */
  leads?: (id: string) => boolean
  /** 글을 읽는 화면인지. 움직임을 줄여도 기다리는 시간은 줄이지 않는다 */
  reads?: (id: string) => boolean
  /** 연결이 가리키는 화면 대신 갈 화면. 아직 갈 수 없으면 null이고 지금 화면에 머문다. tapped는 눌러서 가는지 */
  reroute?: (to: string, from: string | null, tapped: boolean) => string | null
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

/** 손가락이 닿은 자리(무대 좌표). 키보드로 눌렀으면 없다 */
export type Point = [x: number, y: number]

export function createGuide({ screens, flow, store, host, custom = {}, holds = () => false, shuts = () => false, hides = () => false, leads = () => false, reads = () => false, reroute = (to) => to, calm = false }: GuideOptions) {
  let lockUntil = 0
  /** 누른 것을 따라가기까지 기다리는 중이다(TAP_DELAY) */
  let following = false
  /** 누를 곳(HotSpot.index)마다 눌리기 시작하는 때 */
  let pressableFrom = new Map<number, number>()
  /** 마지막으로 누른 자리와, 그 자리를 다시 눌러도 받지 않는 곳들. box는 같은 장면에 머물 때 방금 누른 버튼의 자리 */
  let finger: Point | undefined
  let again: { since: number; rests: Map<number, number>; box?: number[] } = { since: 0, rests: new Map() }
  const timers = createTimers()
  /** 화면을 보고 있지 않다 */
  let away = false
  let disposed = false
  /** 그림을 기다리는 이동의 차례. 더 늦게 시작한 이동이 이긴다 */
  let waitId = 0
  /** 눌러서 다른 장면으로 옮기려고 그림을 기다리는 이동의 차례. 없으면 0 */
  let promised = 0
  /** 눌렀지만 아직 갈 수 없어 머문 곳(HotSpot.index). 나중에 옮길 때 방금 누른 자리로 친다 */
  let owed: number | undefined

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

  // 액션을 차례로 한다. 화면을 옮기거나 알림을 띄우면 거기서 멈춘다. pushed는 누른 곳(HotSpot.index)이고, 저절로 옮길 때는 없다
  const exec = (actions: Action[], pushed?: number): boolean => {
    for (const a of actions) {
      if ('set' in a) store.set({ vars: { ...store.get().vars, [a.set]: evaluate(a.v, store.get().vars) } })
      else if ('if' in a) {
        const { vars } = store.get()
        const branch = a.if.find(({ c }) => c === null || evaluate(c, vars))
        if (branch && exec(branch.a, pushed)) return true
      } else if ('go' in a) {
        const to = reroute(a.go, cur(), pushed !== undefined)
        if (to) go(to, a.tr, pushed)
        else owed = pushed ?? owed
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
      : hotsOf(id).flatMap((hot, index) => (hot.box && trigger(hot, 'ON_CLICK') && !hides(hot) ? [{ index, name: hot.n, box: hot.box, layer: hot.layer }] : []))

  // 새로 나타난 누를 곳은 보이기 시작한 때부터 rest 동안 눌리지 않는다. 앞 화면에서도 그 자리에 있던 것은 그대로 이어 쓰고,
  // 그림은 줄곧 보였는데 누를 곳만 돌아온 것(방금 내려놓은 책)은 바로 눌린다.
  // 방금 누른 버튼이 그대로 남았거나(뒤로), 방금 누른 자리를 다시 누르면 SAME_SPOT_MS 동안 받지 않는다.
  // 고르기만 하는 것(책, 친구)은 되돌릴 수 있어 새 장면에서는 잠깐만, 같은 장면에 머물 때(stays)는 아예 막지 않는다.
  // 같은 장면이어도 누른 자리에 다른 버튼이 새로 나타났으면(말할래! → 큰 마이크, 뒤로 → 홈) 고르는 것이 아니다.
  // 이때는 방금 누른 버튼의 안쪽이 모두 같은 자리다. 큰 버튼은 두 번 누르는 사이에 손가락이 SAME_SPOT보다 멀리 밀린다
  const freshen = (id: string, pushed?: number, rest = FRESH_MS, stays = false) => {
    const { hots } = store.get()
    const picks = (index: number) => {
      const actions = hotsOf(id)[index].on.flatMap((on) => on.a)
      return destinations(actions).every(host.joins) && !actions.some((a) => 'toast' in a || 'open' in a)
    }
    const restOf = (index: number, layer?: string) => {
      if (!picks(index) || (stays && layer && host.appears(layer) !== null)) return SAME_SPOT_MS
      return stays ? 0 : SAME_SPOT_PICK_MS
    }
    again = { since: now(), rests: new Map(pushed === undefined ? [] : hotSpots(id).map(({ index, layer }) => [index, restOf(index, layer)])), box: stays ? hots.find((h) => h.index === pushed)?.box : undefined }
    pressableFrom = new Map(
      hotSpots(id).map(({ index, name, box, layer }) => {
        const same = hots.find((h) => h.name === name && h.box.join() === box.join())
        if (same && same.index !== pushed) return [index, pressableFrom.get(same.index) ?? 0]
        if (same) return [index, now() + SAME_SPOT_MS]
        const wait = layer ? host.appears(layer) : 0
        if (wait === null) return [index, 0]
        return [index, now() + wait + rest]
      }),
    )
  }
  /** 방금 누른 자리인지 */
  const sameSpot = ([x, y]: Point) => {
    if (!finger) return false
    const [left, top, width, height] = again.box ?? [0, 0, 0, 0]
    return Math.hypot(x - finger[0], y - finger[1]) < SAME_SPOT || (x >= left && x < left + width && y >= top && y < top + height)
  }
  /** 새로 나타났거나 방금 누른 자리라 아직 눌리지 않는지. when은 손가락이 닿은 때 */
  const resting = (index: number, at?: Point, when = now()) =>
    when < (pressableFrom.get(index) ?? 0) ||
    (!!at && when < again.since + (again.rests.get(index) ?? 0) && sameSpot(at))

  // 기다리는 시간(AFTER_DELAY)은 Figma처럼 화면이 다 바뀐 뒤(wait)부터 센다
  const settle = (id: string, wait = 0) => {
    store.set({ hots: hotSpots(id) })
    timers.hold(away && holds(id))
    if (!custom[id]?.busy(id) && !leads(id)) {
      for (const { t, a } of hotsOf(id).flatMap((hot) => hot.on)) {
        if (t.type !== 'AFTER_DELAY') continue
        const ms = (t.delay ?? 0) * 1000 + wait
        timers.after(calm && !reads(id) ? Math.min(ms, 60) : ms, () => { if (cur() === id) exec(a) })
      }
    }
    const next = hotsOf(id).flatMap((hot) => hot.on).flatMap((on) => destinations(on.a))
    const group = custom[id]?.group
    host.settled(id, [...new Set(next)].filter((to) => has(to) && !(group && custom[to]?.group === group)))
  }

  /** 직접 그리는 화면이 스스로 다음 상태에 닿았을 때. hurried는 화면을 눌러 서둘러 끝냈다는 뜻. 그 사이에 다른 곳으로 떠났으면 따르지 않는다 */
  const arrive = (id: string, hurried = false) => {
    if (disposed || custom[id]?.group !== custom[cur() ?? '']?.group) return
    timers.clear()
    store.set({ cur: id })
    host.arrive(id)
    freshen(id, undefined, hurried ? MASH_MS : FRESH_MS)
    settle(id)
  }

  /** rest는 새 화면의 버튼이 쉬는 시간(ms) */
  const go = (id: string, tr?: Transition, pushed = owed, rest = FRESH_MS) => {
    owed = undefined
    if (disposed) return
    if (!has(id)) return host.toast()
    const from = cur()
    // 버튼을 누르고 화면이 바뀌기를 기다리는 사이에 다시 긋기 시작했으면 그리기에 남는다
    if (pushed !== undefined && shuts(hotsOf(from)[pushed])) return
    const mine = ++waitId
    // 그림이 다 올 때까지 지금 화면에 머문다. 빈 화면이 깜빡이지 않게 한다
    if (!host.ready(id)) {
      // 눌러서 가는 중이면, 그림을 기다리는 사이에 화면이 저절로 넘어가 버리지 않게 한다
      if (pushed !== undefined) timers.clear()
      if (pushed !== undefined && !host.joins(id)) promised = mine
      host.prepare(id).then(() => {
        if (promised === mine) promised = 0
        if (!disposed && mine === waitId && still(from)) go(id, tr, pushed, rest)
      })
      return
    }
    timers.clear()
    const stays = host.joins(id)
    store.set({ cur: id })
    const duration = !tr || tr.type === 'INSTANT' ? 0 : Math.round((tr.d ?? 0.3) * 1000)
    lockFor(host.show(id, from, duration))
    // 앞 화면이 없으면 누르던 손가락도 없다
    if (from) freshen(id, pushed, rest, stays)
    settle(id, duration)
  }

  /** 누를 곳을 눌렀다. index는 HotSpot.index */
  const tap = (index: number, point?: Point) => {
    if (following || now() < lockUntil || resting(index, point)) return
    const at = cur()
    const hot = hotsOf(at)[index]
    const on = trigger(hot, 'ON_CLICK')
    if (!on || shuts(hot)) return
    const next = destinations(on.a)
    /** 같은 장면 안에서 고르기만 하는 것(책, 인형) */
    const picks = next.length > 0 && next.every(host.joins)
    // 앞에 누른 것이 새 화면의 그림을 기다리는 동안, 고르기가 그 이동을 가로채지 않게 한다
    if (picks && promised && promised === waitId) return
    finger = point
    host.pressed(hot)
    // 누르면 화면은 그대로이고 친구가 움직이는 곳
    if (!on.a.length) timers.atLeast(PLAY_MS)
    // 켜고 끄는 버튼과 아직 없는 화면으로 가는 버튼은 화면을 옮기지 않으므로 기다리지 않고, 다음 누르기도 막지 않는다
    if (on.a.every((a) => 'toggle' in a) || (next.length && !next.some(has))) {
      exec(on.a)
      return
    }
    const follow = () => {
      following = false
      // 그 사이에 다시 긋기 시작했으면 연결(reroute)도 묻지 않는다. 그리던 것이 빠진 채 답이 나간다
      if (!disposed && still(at) && !shuts(hot)) exec(on.a, index)
    }
    // 고르는 것은 바로 따라간다. 아무리 빠르게 바꿔 눌러도 놓치지 않는다
    if (picks) return follow()
    // 화면을 옮기면 새 화면이 뜬 뒤부터는 새 화면의 규칙(freshen)을 따른다
    // 따라가기 직전에 들어온 누르기가 앞에 누른 것을 가로채지 않게, 시간이 아니라 따라갔는지로 막는다
    following = true
    if (!next.length) lockFor(300)
    // 위에 뜨는 팝업(open)은 뒤에서 눌린 느낌이 그대로 보이므로 기다리지 않는다
    setTimeout(follow, calm || on.a.some((a) => 'open' in a) ? 0 : TAP_DELAY)
  }

  return {
    go,
    /** 누르지 않고 연결을 따라간다 (구름을 다 걷었을 때, 강을 다 건넜을 때, 다 오렸을 때). hurried는 화면을 눌러 서둘러 끝냈다는 뜻 */
    follow(id: string, tr?: Transition, hurried = false) {
      const to = reroute(id, cur(), false)
      if (to) go(to, tr, undefined, hurried ? MASH_MS : FRESH_MS)
    },
    /** 그림을 기다리던 이동을 그만두고 지금 화면에 머문다. 로딩창을 띄울 때, 앞에 누른 화면이 뒤에서 열리지 않게 한다 */
    stay() {
      waitId++
      promised = 0
    },
    arrive,
    tap,
    resting,
    /** 숨기는 버튼이 달라졌다. 새로 나온 버튼은 바로 눌린다 */
    refresh() {
      const id = cur()
      if (id) store.set({ hots: hotSpots(id) })
    },
    /** 화면을 보고 있지 않은 동안(true) 저절로 넘어가는 시간을 멈춘다 */
    hold(on: boolean) {
      away = on
      timers.hold(on && holds(cur() ?? ''))
    },
    dispose() {
      disposed = true
      timers.clear()
    },
  }
}

export type Guide = ReturnType<typeof createGuide>
