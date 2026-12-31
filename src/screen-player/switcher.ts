// 화면 바꾸기: 길잡이(guide.ts)가 시키는 대로 층을 그리고, 손길 느낌을 얹는다. 기능을 모른다. 기능이 할 일은 담당(part.ts)에게 묻고 시킨다. React를 모른다.
import { calm } from './calm'
import { imagesOf } from './cover'
import type { Guide, GuideHost, GuideOptions } from './guide'
import type { ImageCache } from './images'
import { bindFeel } from './input'
import { feelOf, kindOf, sameScene } from './kind'
import { dressMusic, musicOffImages } from './music'
import type { Appear, Desk, Move, ScreenPart } from './part'
import type { Hot, ScreenDef } from './types'
import { View, type Item } from './view'

export type SwitcherOptions = {
  screens: Record<string, ScreenDef>
  images: ImageCache
  /** 음악을 켰는지 */
  music: () => boolean
  resting: Guide['resting']
  /** 누르지 않고 다음 화면으로 간다 */
  go: (id: string, hurried?: boolean) => void
}

/** 기능을 아는 쪽(app)이 건네는 것 */
export type Staff = {
  /** 화면을 꾸미는 순서. 뒤의 것이 앞의 것이 꾸민 화면을 받는다 */
  dress: ((def: ScreenDef) => ScreenDef)[]
  /** 담당 목록. 이 순서대로 묻고 시킨다 */
  parts: ScreenPart[]
}

/** 톡 치고 바로 떼어도 눌린 모습이 이만큼(ms)은 보인다 */
const PRESS_MIN = 90
/** 새 장면이 눈에 보일 만큼 나타날 때까지(ms) 누르기를 막는다. 다 나타날 때까지 기다리지 않는다 */
const SHOW_LOCK = 100

export function createSwitcher(root: HTMLElement, { screens, images, music, resting, go }: SwitcherOptions) {
  let view: View | null = null
  let id = ''
  let disposed = false
  /** 스스로 움직이는 화면이 움직이는 동안에만 있다. 부르면 빨라진다 */
  let hurry: (() => void) | null = null
  let hurried = false
  /** start가 받아 온다 */
  let dress: Staff['dress'] = []
  let parts: ScreenPart[] = []
  /** 담당이 화면 바꾸는 쪽에 묻거나 시키는 것 */
  const desk: Desk = {
    root, screens, images, id: () => id, view: () => view, def: (one) => defOf(one), needs: (one) => needs(one), waits: (one) => waitsFor(one), go,
    live: (one = id) => !disposed && id === one,
    plays(play) {
      hurried = false
      hurry = play(() => {
        hurry = null
        return hurried
      })
    },
  }
  /** 답이 있는 첫 담당의 답 */
  const ask = <T>(of: (part: ScreenPart) => T | undefined) => {
    for (const part of parts) {
      const said = of(part)
      if (said !== undefined) return said
    }
  }
  /** 꾸민 화면 */
  const defOf = (screenId: string) => dress.reduce((def, step) => step(def), screens[screenId])
  /** 층으로 그릴 것. 담당이 스스로 그리는 층은 뺀다 */
  const drawn = (screenId: string): ScreenDef => parts.reduce((def, part) => part.trim?.(def) ?? def, defOf(screenId))

  /** 그 화면을 그리는 데 드는 그림 키 */
  const needs = (screenId: string, required = false): string[] => {
    const own = ask((part) => part.needs?.(screenId))
    if (own) return own
    const parents = (ask((part) => part.group?.(screenId)) ?? [screenId]).flatMap((one) => drawn(one).layers)
    // 조각에 부모 경로가 없어도 같은 공개 조건을 따른다.
    const selected = required ? parents.filter(layer => ask(part => part.requiredLayer?.(layer, screenId)) ?? true) : parents
    const layers = selected.flatMap(layer => [layer, ...(layer.parts ?? [])])
    const keys = layers.flatMap(layer => layer.k ? imagesOf(layer.k) : [])
    if (required) return [...keys, ...parts.flatMap(part => part.requiredImages?.(layers, screenId) ?? [])]
    return [...keys, ...musicOffImages(layers), ...parts.flatMap(part => part.images?.(layers, screenId) ?? [])]
  }

  /** 화면을 띄우기 전에 다 와 있어야 하는 그림. 화면마다 따로 센다 */
  const waitsFor = (screenId: string): string[][] => ask((part) => part.waits?.(screenId)) ?? [needs(screenId)]
  /** 그림을 못 받으면 준비되지 않은 것으로 볼 화면인지 */
  const strict = (screenId: string) => parts.some((part) => part.strict?.(screenId))

  // 손길 느낌은 층의 겉에 scale·translate로 건다. transform은 등장 움직임이 쓰므로 서로 부딪히지 않는다 (app/play.css의 .kid-feel)
  let hovered: Item | undefined
  let pressed: { layer: string; o?: Item; at: number } | null = null
  const feelable = (layer: string | null): Item | undefined => {
    const o = layer && !calm ? view?.find(layer) : undefined
    if (!o || o.g.hasAttribute('data-off') || parts.some((part) => part.inert?.(o.L.n))) return undefined
    const feel = feelOf(o.L)
    o.g.classList.add('kid-feel')
    o.g.style.setProperty('--kid-press', feel.press.toFixed(3))
    o.g.style.setProperty('--kid-hover', feel.hover.toFixed(3))
    o.g.style.setProperty('--kid-lift', String(feel.lift))
    o.g.style.setProperty('--kid-sink', String(feel.sink))
    return o
  }
  const letGo = () => {
    if (!pressed) return
    const was = pressed
    pressed = null
    const up = () => {
      if (disposed) return
      if (pressed?.o !== was.o) was.o?.g.classList.remove('kid-down')
      if (!pressed) for (const part of parts) part.hold?.(null)
    }
    const left = PRESS_MIN - (performance.now() - was.at)
    if (left > 0) setTimeout(up, left)
    else up()
  }
  const pushDown = (layer: string) => {
    letGo()
    for (const part of parts) part.hold?.(layer)
    pressed = { layer, o: feelable(layer), at: performance.now() }
    pressed.o?.g.classList.add('kid-down')
  }
  const hover = (layer: string | null) => {
    for (const part of parts) part.hover?.(layer)
    const o = feelable(layer)
    if (o === hovered) return
    hovered?.g.classList.remove('kid-hover')
    hovered = o
    o?.g.classList.add('kid-hover')
  }

  const joins = (next: string) => !!view && !parts.some((part) => part.alone?.(next, id)) && !!screens[id] && !!screens[next] && sameScene(screens[id], screens[next])

  /** 담당 목록과 꾸미는 순서를 받아, 길잡이가 시킬 일을 맡는다. 손길은 담당을 만든 뒤인 여기서 듣기 시작한다. 같은 곳의 손길은 먼저 건 쪽이 먼저 듣는다 */
  const start = (staff: Staff) => {
    dress = staff.dress
    parts = staff.parts
    const feel = bindFeel(root.parentElement ?? root, { hover, press: (layer) => (layer ? pushDown(layer) : letGo()), resting })
    return {
      joins,
      show(next: string, from: string | null, duration: number) {
        const before = view
        id = next
        for (const part of parts) part.enter?.(next, from)
        const def = parts.reduce((def, part) => part.shown?.(def, from) ?? def, drawn(next))
        const move: Move = { next, from, def, duration }
        const how: Appear = Object.assign({}, ...parts.map((part) => part.appear?.(move)))
        const same = !!before && !!from && !parts.some((part) => part.alone?.(next, from) || part.redraws?.(move, before)) && sameScene(screens[from], screens[next])
        // 담당이 뒤에서 스스로 그리는 것은 이 바탕 뒤에 있다. 그것을 떠날 때는 새 화면이 다 덮은 뒤에 칠한다
        const paint = () => {
          root.style.background = how.behind ? '' : (def.bg ?? '')
          for (const part of parts) part.painted?.(next)
        }
        if (!how.leaves) paint()
        if (before && from && (same || parts.some((part) => part.follows?.(move)))) {
          const sound = before.named('음악')?.L.k
          // 이어 그리는 법이 따로 있는 담당이 없으면 그대로 바꿔 그린다
          if (!parts.some((part) => part.join?.(before, move))) before.morph(def, duration)
          for (const part of parts) part.attach?.(before, next, false)
          // 숨었다가 다시 나왔거나 그림이 바뀐 음악 버튼도 꺼진 모습으로 보인다
          if (!music() && before.named('음악')?.L.k !== sound) dressMusic(before, false, false)
          // 이어 그리는 화면은 바뀌는 중에도 누를 수 있다. 빠르게 바꿔 눌러도 놓치지 않는다
          return 0
        }
        // 다른 장면: 새 화면이 겹쳐 나타난 뒤에 앞 화면을 치운다
        const fresh = (view = new View(root, images.take))
        if (!parts.some((part) => part.mount?.(fresh, move))) fresh.fill(def)
        for (const part of parts) part.attach?.(fresh, next, true)
        if (!music()) dressMusic(fresh, false, false)
        const fade = calm ? 0 : (how.fade ?? Math.max(duration, 280))
        const done = () => {
          before?.destroy()
          if (view === fresh) paint()
        }
        // 뒤에서 그리는 화면은 앞 화면이 걷혀야 보인다
        if (before && fade && how.behind) before.root.animate([{ opacity: 1 }, { opacity: 0 }], { duration: fade, fill: 'forwards' })
        if (before && fade) fresh.root.animate([{ opacity: how.whole ? 1 : 0 }, { opacity: 1 }], { duration: fade, easing: 'ease-out' }).finished.then(done, done)
        else done()
        return Math.min(fade, SHOW_LOCK)
      },
      /** 스스로 움직이는 중인지. 그동안에는 누를 곳이 없다 */
      opening: () => !!hurry,
      hurry() {
        hurried = true
        hurry?.()
      },
      /** 화면을 보고 있지 않은 동안(true) 멈춘다 */
      hold(on: boolean) {
        for (const part of parts) part.pause?.(on)
      },
      setMusic(on: boolean) {
        if (view) dressMusic(view, on, true)
      },
      appears: (layer) => {
        const o = view?.find(layer)
        // 담당이 스스로 그리는 것은 층이 없다
        return o?.kept ? null : (o?.wait ?? screens[id]?.layers.find((L) => L.id === layer)?.after ?? 0)
      },
      arrive(next) {
        id = next
      },
      settled(now, around) {
        const near = [now, ...around].filter((one) => !parts.some((part) => part.skips?.(one)))
        const later = parts.flatMap((part) => part.settled?.(now, near, !!hurry) ?? [])
        images.keep(near.flatMap(one => needs(one)))
        // 한꺼번에 받으면 서로 늦어지므로, 지금 화면부터 누를 곳의 순서대로 받는다. 화면이 바뀌면 남은 것은 부르지 않는다
        void (async () => {
          for (const one of near) {
            if (disposed || id !== now) return
            await images.ensure(needs(one))
          }
        })()
        setTimeout(() => {
          if (disposed || id !== now) return
          // 누를 곳이 새로 놓인 다음에, 멈춰 있는 마우스 아래에 무엇이 있는지 다시 본다
          feel.refresh()
          for (const run of later) run()
        }, 0)
      },
      pressed(hot: Hot) {
        // 손가락과 마우스는 누르는 순간(bindFeel) 이미 눌렸다. 키보드로 눌렀을 때만 여기서 눌렀다 뗀다
        if (hot.layer && !feel.touched()) {
          pushDown(hot.layer)
          letGo()
        }
        for (const part of parts) part.press?.(hot)
      },
      /** 문지르기를 받지 않는 위쪽 버튼인지 */
      isTop: (layer?: string) => {
        const o = layer ? view?.find(layer) : undefined
        return !!o && kindOf(o.L) === 'top'
      },
      shuts: (hot: Hot) => parts.some((part) => part.shuts?.(hot)),
      hides: (hot: Hot) => parts.some((part) => part.hides?.(hot)),
      ready: (one, required = false) => parts.every((part) => part.ready?.(one) ?? true) && (required && !strict(one) ? images.ready(needs(one, true), true) : waitsFor(one).every(keys => images.ready(keys, strict(one)))),
      async prepare(one, required = false) {
        const at = id
        let pictures: Promise<unknown> | undefined
        /** 그림을 받기 시작한다. 여러 번 불러도 한 번만 받는다 */
        const essential = required && !strict(one)
        const load = () => {
          pictures ??= Promise.all(waitsFor(one).map(images.ensure))
          // 무대 준비 전후에 정적 대체 그림이 달라질 수 있다.
          return essential ? images.ensure(needs(one, true)) : pictures
        }
        for (const part of parts) {
          const went = part.prepare?.(one, load)
          // 기다릴 것이 없으면 바로 다음으로 간다. 그림을 부르는 때가 늦어지지 않는다
          if ((went instanceof Promise ? await went : went) === false) return
        }
        await load()
        // 실패를 준비 완료로 보지 않는 화면은, 길잡이가 아직 기다리는 경우에만 다시 준비한다
        if ((required || strict(one)) && !disposed && id === at) await images.retryFailed(needs(one, required && !strict(one)))
      },
      dispose() {
        disposed = true
        for (const part of parts) part.dispose?.()
        feel.dispose()
        view?.destroy()
        root.replaceChildren()
        images.clear()
      },
    } satisfies Omit<GuideHost, 'toast' | 'toggle' | 'open'> & Pick<GuideOptions, 'shuts' | 'hides'> & { isTop(layer?: string): boolean; opening(): boolean; hurry(): void; hold(on: boolean): void; setMusic(on: boolean): void; dispose(): void }
  }

  return { desk, start }
}
