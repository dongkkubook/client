// 홈: 책이 펼쳐지는 세 화면과 아이 홈을 three.js 무대 하나가 이어서 맡는다. 위쪽 줄은 Figma 층 그림을 얹는다.
import type { Layer, ScreenDef } from '../../screen-player/types'
import { OPENING_SCREENS, SCREEN } from '../../figma/ids'
import { MASH_MS } from '../../screen-player/guide'
import type { HomeStage, HomeTarget } from '../../stages/home/homeStage'
import { INVITE_FADE, INVITE_MS, inviteAt, WOBBLE_MS } from '../../stages/home/invite'
import { badgeFont, shelfLook } from '../../stages/home/shelfLook'
import { calm } from '../../screen-player/calm'
import { feelOf } from '../../screen-player/kind'
import { H, W } from '../../screen-player/motion'
import { musicOffImages } from '../../screen-player/music'
import type { View } from '../../screen-player/view'

/** 책이 펼쳐지는 동안의 Figma 화면 */
export const HOME_OPENING = OPENING_SCREENS
export const HOME = SCREEN.home
/** 빈 책장의 첫 책을 누르고 온 홈(SCR-01A). 안내가 끝나면 스스로 HOME이 된다 */
export const HOME_INVITE = SCREEN.homeInvite
/** 안내하는 동안의 안내 띠 "어떤 책을 만들까요?" */
const ASK = 'band-make'
/** 밝아지기 시작하고 띠가 뒤집힐 때까지, 다 뒤집힐 때까지(ms) */
const FLIP_DELAY = 140
const FLIP_END = 700
/** 앞 화면이 겹쳐 사라진 뒤 책을 펼치기 시작한다(ms) */
const OPEN_DELAY = 650
/** 화면이 가려져 그리기가 멈춰도 이 시간(ms) 뒤에는 다 펼친다 */
const OPEN_TIMEOUT = 9000
/** 입체 홈의 코드와 조각 그림이 이 시간(ms) 안에 준비되지 않으면 그림으로 보여 준다 */
const PREPARE_TIMEOUT = OPEN_TIMEOUT

/** 아직 구현하지 않아 잠가 둔 물건. 흐리게 하고 자물쇠를 붙이며, 누르면 알림만 뜬다(figma/flow.patch.json) */
const HOME_LOCKED: HomeTarget[] = ['같이 만들어요!']
/** 그림으로 보여 줄 때 자물쇠를 놓는 자리 */
const LOCK_FLAT: Partial<Record<HomeTarget, [number, number]>> = { '같이 만들어요!': [826, 566] }

const TARGETS: Record<string, HomeTarget> = { 탁자: '이야기 고르기', 이젤: '내가 만들어요!', 소파: '같이 만들어요!', 책장: '내 책', 액자: '내 친구' }
/** 층이나 누를 곳의 이름(예: 놀이 / 내 책장 (책장))이 가리키는 물건 */
const targetOf = (name: string): HomeTarget | undefined => TARGETS[name.match(/\((탁자|이젤|소파|책장|액자)\)/)?.[1] ?? '']

export const isHomeLocked = (name: string) => HOME_LOCKED.some((target) => target === targetOf(name))

/** 액자와 바닥에 놓을 친구의 그림. key가 없으면 홈의 원래 그림이고, flat은 입체 홈을 못 쓸 때 바닥에 세우는 그림이다 */
type HomeFriend = { key?: string; flat?: Partial<Layer> }

export type HomeScreenOptions = {
  def: ScreenDef
  /** 정한 친구 */
  friend: () => HomeFriend
  /** 액자에 걸린 친구들 */
  friends: () => HomeFriend[]
  /** 입체 홈을 만든다. 처음 쓸 때 한 번만 부른다 */
  load: () => Promise<HomeStage>
  /** 다 펼쳐졌거나 안내가 끝났다. hurried는 화면을 눌러 서둘러 끝냈다는 뜻 */
  arrive: (hurried?: boolean) => void
  /** 창에 맞춰 줄인 배율. 그리는 해상도를 여기에 맞춘다 */
  scale: () => number
  /** 홈 조각 그림이 있는 자리 (끝에 / 포함) */
  base: string
}

const tilt = (deg: number, grow = 1) => ({ transform: `perspective(700px) rotateX(${deg}deg) scale(${grow})` })
/** 안내 띠가 가로축으로 뒤집히며 뒷면의 글이 나온다 */
function flip(front: HTMLElement, back: HTMLElement) {
  const turn = () => {
    front.remove()
    back.style.opacity = ''
    if (calm) back.animate([{ opacity: 0 }, { opacity: 1 }], 200)
    else back.animate([tilt(90, 1.06), { ...tilt(-14, 1.03), offset: 0.6 }, tilt(0)], { duration: 360, easing: 'cubic-bezier(.2,.7,.3,1)' })
  }
  if (calm) turn()
  else front.animate([tilt(0), tilt(-90, 1.06)], { duration: 200, easing: 'cubic-bezier(.5,0,.9,.6)', fill: 'forwards' }).finished.then(turn, () => {})
}

export function createHomeScreen({ def: figma, friend, friends, load, arrive, scale, base }: HomeScreenOptions) {
  /** 완성한 책 수 */
  let books = 0
  const shelfKey = (count: number) => {
    const look = shelfLook(count)
    return look ? `shelf-flat-${look}` : 'pe02894f5cd'
  }
  /** 그림으로 된 홈의 책장·액자·바닥에 지금 책 수와 정한 친구를 넣는다 */
  const dressed = () => {
    const { key, flat: friendFlat } = friend()
    const shelf = shelfKey(books)
    return {
      ...figma,
      layers: figma.layers.map((L) => {
        if (targetOf(L.n) === '내 책') return { ...L, k: shelf }
        if (key && L.n === '안내 친구') return { ...L, ...friendFlat }
        if (key && L.n === '액자 속 안내 친구') return { ...L, k: `home-frame-${key}` }
        return L
      }),
    }
  }
  let stage: HomeStage | null = null
  // WebGL이 안 되거나 조각을 제때 못 불러오면 Figma 그림으로 보여 준다
  let flat = false
  let loading: Promise<void> | null = null
  /** 진행 중인 입체 홈 준비를 취소한다 */
  let cancelBuild: (() => void) | null = null
  /** release·dispose마다 올려 늦게 도착한 이전 준비를 가려낸다 */
  let gen = 0
  /** 지금 무대가 들어가 있는 화면 */
  let shown: View | null = null
  /** 펼치는 동안 화면을 눌러 바로 다 펼쳤다 */
  let hurried = false
  let hovered: HomeTarget | null = null
  let held: HomeTarget | null = null
  /** 안내하는 동안에만 있고, 막 시작했을 때는 아직 없다. 부르면 바로 끝난다 */
  let endInvite: ((byTouch: boolean) => void) | null = null

  const hudLayers = figma.layers.filter((L) => /위쪽 줄/.test(L.p ?? ''))

  /** 손길이 닿은 층이 물건이면 그 물건. 잠근 물건은 반응하지 않는다 */
  const touchable = (layer: string | null): HomeTarget | null => {
    const name = figma.layers.find((L) => L.id === layer)?.n ?? ''
    return isHomeLocked(name) ? null : (targetOf(name) ?? null)
  }
  const touch = () => {
    if (!stage || !shown) return
    for (const L of figma.layers) {
      const target = touchable(L.id)
      if (target) stage.touch(target, target === held ? 'down' : target === hovered ? 'hover' : 'rest', feelOf(L))
    }
  }

  /** 입체 홈을 만들고 준비한다. 제한 시간을 넘기거나 취소되면 실패하고, 늦게 온 것은 쓰지 않고 치운다 */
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
      cancelBuild = () => giveUp(new Error('홈 준비가 취소됨'))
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

  /** 동화를 보는 동안 입체 홈 캔버스를 치운다. 홈이 화면에 떠 있을 때는 건드리지 않는다 */
  const release = () => {
    if (shown) return
    gen++
    cancelBuild?.()
    loading = null
    flat = false
    stage?.dispose()
    stage = null
  }

  const paintFlatShelf = (view: View) => {
    const shelf = view.items.find((o) => targetOf(o.L.n) === '내 책')
    if (!shelf) return
    const key = shelfKey(books)
    if (shelf.L.k !== key) {
      const pic = view.pic(key)
      shelf.i.replaceWith(pic)
      shelf.i = pic
      shelf.L = { ...shelf.L, k: key }
    }
    const existing = shelf.g.querySelector<HTMLElement>('.kid-badge')
    if (books > 0) {
      const badge = existing ?? Object.assign(document.createElement('div'), { className: 'kid-badge' })
      badge.textContent = String(books)
      Object.assign(badge.style, { backgroundImage: `url(${base}badge.webp)`, fontSize: `${48 * badgeFont(books)}px` })
      if (!existing) shelf.g.append(badge)
    } else existing?.remove()
  }

  const mountFlat = (view: View) => {
    view.onDestroy.push(() => { if (shown === view) shown = null })
    view.fill(dressed())
    for (const o of view.items) {
      const target = targetOf(o.L.n)
      const at = target && HOME_LOCKED.includes(target) ? LOCK_FLAT[target] : undefined
      if (!at) continue
      o.i.style.opacity = '0.5'
      const lock = document.createElement('img')
      Object.assign(lock, { src: `${base}lock-flat.webp`, alt: '', className: 'kid-item' })
      Object.assign(lock.style, { left: `${at[0]}px`, top: `${at[1]}px`, width: '64px', height: '64px' })
      view.root.append(lock)
    }
    paintFlatShelf(view)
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
    home.setFriend(friend().key)
    hovered = held = null

    const timers: ReturnType<typeof setTimeout>[] = []
    let poll: ReturnType<typeof setInterval> | undefined
    if (opening) {
      hurried = false
      home.start(0)
      timers.push(setTimeout(home.open, OPEN_DELAY), setTimeout(home.finish, OPEN_TIMEOUT))
      poll = setInterval(() => {
        if (!home.done()) return
        timers.forEach(clearTimeout)
        clearInterval(poll)
        arrive(hurried)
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

  /** 그림으로 된 홈에서도 입체 홈과 같은 때에 이젤과 탁자가 흔들린다. 돌려준 함수를 부르면 하던 흔들림만 마저 한다 */
  const sway = (view: View) => {
    const from = performance.now()
    let until = Infinity
    const tick = () => {
      const t = performance.now() - from
      const { easel, table } = inviteAt(t, until)
      for (const { L, g } of view.items) {
        const target = targetOf(L.n)
        const look = target === '내가 만들어요!' ? easel : target === '이야기 고르기' ? table : undefined
        // 바닥의 가운데를 딛고 기운다
        if (look) g.style.transform = `translateY(${L.h / 2 - look.lift}px) rotate(${-look.tilt}deg) translateY(${-L.h / 2}px)`
      }
      if (t < until + WOBBLE_MS) frame = requestAnimationFrame(tick)
    }
    let frame = requestAnimationFrame(tick)
    view.onDestroy.push(() => cancelAnimationFrame(frame))
    return () => { until = performance.now() - from }
  }

  /** 화면을 어둡게 하고 이젤, 탁자, 안내 친구, 안내 띠만 밝게 남긴다. 저절로 또는 무엇이든 누르면 밝아진다 */
  const invite = (view: View) => {
    const box = stage ? stage.canvas.parentElement! : view.root
    const dim = Object.assign(document.createElement('div'), { className: 'kid-invite-dim' })
    dim.animate([{ opacity: 0 }, { opacity: 1 }], calm ? 0 : 260)
    box.append(dim)
    const bright = stage?.startInvite()
    if (bright) {
      bright.style.zIndex = '1'
      box.append(bright)
    }
    // 그림으로 된 홈에서는 층의 순서를 올린다
    for (const o of view.items) if (o.L.n === '안내 띠' || (!stage && /이젤|탁자|^안내 친구/.test(o.L.n))) o.g.style.zIndex = '2'
    const stopSway = stage || calm ? undefined : sway(view)
    const band = view.named('안내 띠')!
    const ask = view.pic(ASK)
    Object.assign(ask.style, { left: '-5px', width: '339px' })
    band.i.style.opacity = '0'
    band.g.append(ask)

    const end = (byTouch: boolean) => {
      endInvite = null
      stage?.stopInvite()
      stopSway?.()
      dim.animate([{ opacity: 1 }, { opacity: 0 }], { duration: calm ? 0 : INVITE_FADE, easing: 'ease-in', fill: 'forwards' })
      timers.push(
        setTimeout(flip, FLIP_DELAY, ask, band.i),
        setTimeout(() => {
          dim.remove()
          bright?.remove()
          arrive(byTouch)
        }, FLIP_END),
      )
    }
    // 첫 책을 두 번 누른 손가락에 안내가 끝나지 않게 한다
    const timers = [setTimeout(() => { endInvite = end }, MASH_MS), setTimeout(() => endInvite?.(false), INVITE_MS)]
    view.onDestroy.push(() => {
      timers.forEach(clearTimeout)
      if (endInvite === end) endInvite = null
    })
  }

  return {
    ids: [...HOME_OPENING, HOME, HOME_INVITE],
    /** 펼쳐지는 동안은 Figma 타이머 대신 three.js 움직임이 끝나기를 기다린다 */
    busy: (id: string) => HOME_OPENING.includes(id),
    // 입체 홈을 다시 짓는 동안(stage가 null, flat은 false) 그림 홈 조각을 미리 받지 않는다
    images: () => [ASK, ...(flat ? dressed().layers : hudLayers).flatMap((L) => (L.k ? [L.k] : [])), ...musicOffImages(figma.layers)],
    ready: () => flat || !!stage?.hasFriend(friend().key),
    /** everyone이면 정한 친구만이 아니라 고를 수 있는 친구의 그림을 모두 받아 둔다 */
    prepare(everyone = false) {
      const mine = gen
      loading ??= build()
        .then((made) => {
          if (gen !== mine) return made.dispose()
          stage = made
          HOME_LOCKED.forEach(made.lock)
          made.setBooks(books)
        })
        .catch((e) => {
          if (gen !== mine) return
          flat = true
          console.warn('입체 홈 대신 그림으로 보여 줌', e)
        })
      return loading.then(() => stage?.loadFriends((everyone ? friends() : [friend()]).map(({ key }) => key)))
    },
    /** 완성한 책 수를 바꾼다. 입체 홈은 그대로 두고 책장과 숫자만 고치며, 그림 홈도 자리에서 갈아 끼운다 */
    setBooks(count: number) {
      books = count
      if (stage) stage.setBooks(count)
      else if (shown) paintFlatShelf(shown)
    },
    release,
    mount(view: View, id: string) {
      shown = view
      const opening = HOME_OPENING.includes(id)
      if (stage) mountStage(view, stage, opening && !calm)
      else mountFlat(view)
      // 펼칠 것이 없으면 화면이 놓이자마자 홈에 닿는다
      if (opening && (!stage || calm)) setTimeout(() => { if (shown === view) arrive() }, 0)
      if (id === HOME_INVITE) invite(view)
    },
    /** 화면을 누르면 펼치던 것은 바로 다 펼치고, 안내는 바로 끝낸다 */
    click() {
      endInvite?.(true)
      if (!shown || !stage || stage.done()) return
      hurried = true
      stage.finish()
    },
    press(name: string) {
      endInvite?.(true)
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
      shown = null
      release()
    },
  }
}

export type HomeScreen = ReturnType<typeof createHomeScreen>
