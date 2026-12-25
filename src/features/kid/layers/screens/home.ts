// 홈: 책이 펼쳐지는 세 화면과 아이 홈을 three.js 무대 하나가 이어서 맡는다. 위쪽 줄은 Figma 층 그림을 얹는다.
import type { ScreenDef } from '../../data/types'
import type { HomeStage, HomeTarget } from '../../home/homeStage'
import { calm } from '../calm'
import { feelOf } from '../kind'
import { H, W } from '../motion'
import type { Item, View } from '../view'

/** 책이 펼쳐지는 동안의 Figma 화면 */
export const HOME_OPENING = ['685:19319', '685:19321', '685:19323']
export const HOME = '685:17038'
/** 앞 화면이 겹쳐 사라진 뒤 책을 펼치기 시작한다(ms) */
const OPEN_DELAY = 650
/** 화면이 가려져 그리기가 멈춰도 이 시간(ms) 뒤에는 다 펼친다 */
const OPEN_TIMEOUT = 9000
/** 입체 홈의 코드와 조각 그림이 이 시간(ms) 안에 준비되지 않으면 그림으로 보여 준다 */
const PREPARE_TIMEOUT = OPEN_TIMEOUT
const MUSIC_OFF = 'music-off-home'
const MUSIC_FADE = 180

/** 아직 구현하지 않아 잠가 둔 물건. 흐리게 하고 자물쇠를 붙이며, 누르면 알림만 뜬다(data/flow.patch.json) */
const HOME_LOCKED: HomeTarget[] = ['같이 만들어요!']
/** 그림으로 보여 줄 때 자물쇠를 놓는 자리 */
const LOCK_FLAT: Partial<Record<HomeTarget, [number, number]>> = { '같이 만들어요!': [826, 540] }

const TARGETS: Record<string, HomeTarget> = { 탁자: '이야기 고르기', 이젤: '내가 만들어요!', 소파: '같이 만들어요!', 책장: '내 책', 액자: '내 친구' }
/** 층이나 누를 곳의 이름(예: 놀이 / 내 책장 (책장))이 가리키는 물건 */
const targetOf = (name: string): HomeTarget | undefined => TARGETS[name.match(/\((탁자|이젤|소파|책장|액자)\)/)?.[1] ?? '']

export const isHomeLocked = (name: string) => HOME_LOCKED.some((target) => target === targetOf(name))

export type HomeScreenOptions = {
  def: ScreenDef
  /** 입체 홈을 만든다. 처음 쓸 때 한 번만 부른다 */
  load: () => Promise<HomeStage>
  pic: (key: string) => HTMLImageElement
  /** 다 펼쳐졌다 */
  arrive: () => void
  /** 창에 맞춰 줄인 배율. 그리는 해상도를 여기에 맞춘다 */
  scale: () => number
  music: () => boolean
  /** 홈 조각 그림이 있는 자리 (끝에 / 포함) */
  base: string
}

export function createHomeScreen({ def, load, pic, arrive, scale, music, base }: HomeScreenOptions) {
  let stage: HomeStage | null = null
  // WebGL이 안 되거나 조각을 제때 못 불러오면 Figma 그림으로 보여 준다
  let flat = false
  let loading: Promise<void> | null = null
  /** 지금 무대가 들어가 있는 화면 */
  let shown: View | null = null
  let disposed = false
  let hovered: HomeTarget | null = null
  let held: HomeTarget | null = null

  const hudLayers = def.layers.filter((L) => /위쪽 줄/.test(L.p ?? ''))

  /** 손길이 닿은 층이 물건이면 그 물건. 잠근 물건은 반응하지 않는다 */
  const touchable = (layer: string | null): HomeTarget | null => {
    const name = def.layers.find((L) => L.id === layer)?.n ?? ''
    return isHomeLocked(name) ? null : (targetOf(name) ?? null)
  }
  const touch = () => {
    if (!stage || !shown) return
    for (const L of def.layers) {
      const target = touchable(L.id)
      if (target) stage.touch(target, target === held ? 'down' : target === hovered ? 'hover' : 'rest', feelOf(L))
    }
  }

  /** 입체 홈을 만들고 준비한다. 제한 시간을 넘기면 실패하고, 늦게 온 것은 쓰지 않고 치운다 */
  const build = () =>
    new Promise<HomeStage>((ok, fail) => {
      let made: HomeStage | null = null
      let over = false
      const giveUp = (e: unknown) => {
        if (over) return
        over = true
        clearTimeout(timer)
        made?.dispose()
        fail(e)
      }
      const timer = setTimeout(() => giveUp(new Error('홈 준비가 제한 시간을 넘김')), PREPARE_TIMEOUT)
      load()
        .then(async (next) => {
          if (over) return next.dispose()
          made = next
          await next.init()
          if (over) return
          over = true
          clearTimeout(timer)
          ok(next)
        })
        .catch(giveUp)
    })

  const mountFlat = (view: View) => {
    view.fill(def)
    for (const o of view.items) {
      const target = targetOf(o.L.n)
      const at = target && HOME_LOCKED.includes(target) ? LOCK_FLAT[target] : undefined
      if (!at) continue
      o.i.style.opacity = '0.5'
      const lock = document.createElement('img')
      Object.assign(lock, { src: `${base}lock.webp`, alt: '', className: 'kid-item' })
      Object.assign(lock.style, { left: `${at[0]}px`, top: `${at[1]}px`, width: '64px', height: '64px' })
      view.root.append(lock)
    }
    // 액자 속 친구가 액자와 한 덩어리로 들리고 눌리게 액자 안에 넣는다
    const frame = view.items.find((o) => targetOf(o.L.n) === '내 친구')
    const inside = view.named('액자 속 안내 친구')
    if (!frame || !inside) return
    Object.assign(inside.g.style, { left: `${inside.L.x - frame.L.x}px`, top: `${inside.L.y - frame.L.y}px` })
    frame.g.append(inside.g)
  }

  const mountStage = (view: View, home: HomeStage, opening: boolean) => {
    const box = document.createElement('div')
    box.className = 'kid-item'
    Object.assign(box.style, { left: '0', top: '0', width: `${W}px`, height: `${H}px` })
    box.append(home.canvas)
    view.root.append(box)
    view.items = hudLayers.map((L, i) => {
      const o = view.make(L)
      o.g.classList.add('kid-hud')
      o.g.style.transitionDelay = `${i * 80}ms`
      box.append(o.g)
      return o
    })
    home.onHud = (on) => { for (const o of view.items) o.g.classList.toggle('on', on) }
    home.setScale(scale())
    hovered = held = null

    const timers: ReturnType<typeof setTimeout>[] = []
    let poll: ReturnType<typeof setInterval> | undefined
    if (opening) {
      home.start(0)
      timers.push(setTimeout(home.open, OPEN_DELAY), setTimeout(home.finish, OPEN_TIMEOUT))
      poll = setInterval(() => {
        if (!home.done()) return
        timers.forEach(clearTimeout)
        clearInterval(poll)
        arrive()
      }, 60)
    } else home.start(home.END)
    view.onDestroy.push(() => {
      timers.forEach(clearTimeout)
      clearInterval(poll)
      if (shown !== view) return
      home.stop()
      home.onHud = null
      shown = null
    })
  }

  /** 음악 층의 그림을 켜짐·꺼짐에 맞춘다. 새 그림이 다 나타난 뒤에 예전 그림이 사라져 깜빡이지 않는다 */
  const dressMusic = (o: Item, on: boolean, fade: boolean) => {
    const was = o.i
    o.i = pic(on ? o.L.k! : MUSIC_OFF)
    o.g.append(o.i)
    const gone = () => was.remove()
    if (!fade || calm) return gone()
    o.i.animate([{ opacity: 0 }, { opacity: 1, offset: 0.5 }, { opacity: 1 }], MUSIC_FADE)
    was.animate([{ opacity: 1 }, { opacity: 1, offset: 0.5 }, { opacity: 0 }], { duration: MUSIC_FADE, fill: 'forwards' }).finished.then(gone, gone)
  }

  return {
    ids: [...HOME_OPENING, HOME],
    /** 펼쳐지는 동안은 Figma 타이머 대신 three.js 움직임이 끝나기를 기다린다 */
    busy: (id: string) => id !== HOME,
    images: () => [...(stage ? hudLayers : def.layers).flatMap((L) => (L.k ? [L.k] : [])), MUSIC_OFF],
    ready: () => flat || !!stage,
    prepare: () =>
      (loading ??= build()
        .then((made) => {
          if (disposed) return made.dispose()
          stage = made
          HOME_LOCKED.forEach(made.lock)
        })
        .catch((e) => {
          flat = true
          console.warn('입체 홈 대신 그림으로 보여 줌', e)
        })),
    mount(view: View, id: string) {
      shown = view
      const opening = id !== HOME
      if (stage) mountStage(view, stage, opening && !calm)
      else mountFlat(view)
      const button = view.named('음악')
      if (button && !music()) dressMusic(button, false, false)
      // 펼칠 것이 없으면 화면이 놓이자마자 홈에 닿는다
      if (opening && (!stage || calm)) setTimeout(() => { if (shown === view) arrive() }, 0)
    },
    setMusic(on: boolean) {
      const button = shown?.named('음악')
      if (button) dressMusic(button, on, true)
    },
    /** 펼쳐지는 동안 화면을 누르면 바로 다 펼친다 */
    click() {
      if (shown && stage && !stage.done()) stage.finish()
    },
    press(name: string) {
      const target = targetOf(name)
      if (target && !isHomeLocked(name)) stage?.press(target)
    },
    hover(layer: string | null) {
      hovered = touchable(layer)
      touch()
    },
    hold(layer: string | null) {
      held = touchable(layer)
      touch()
    },
    /** 마우스를 올려도 눌러도 그대로 있는 층인지 */
    inert: isHomeLocked,
    refit: () => stage?.setScale(scale()),
    look(x: number, y: number) {
      if (shown) stage?.look(x, y)
    },
    dispose() {
      disposed = true
      stage?.dispose()
      stage = null
    },
  }
}

export type HomeScreen = ReturnType<typeof createHomeScreen>
