import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { screenData } from '../../app/screenData'
import { MASH_MS } from '../../screen-player/guide'
import type { HomeStage } from '../../stages/home/homeStage'
import { View } from '../../screen-player/view'
import { createHomeScreen, HOME, HOME_INVITE, HOME_OPENING } from './home'
import { HOME_FRIENDS } from '../friends/picks'

const def = screenData.screens[HOME]
const layerOf = (word: string) => def.layers.find((L) => L.n.includes(word))!
const pic = (key: string) => Object.assign(document.createElement('img'), { alt: key })

const makeStage = (init: () => Promise<void> = async () => {}, initiallyDone = true) => {
  let done = initiallyDone
  let got: (string | undefined)[] = []
  return {
    canvas: document.createElement('canvas'), END: 5, init, onHud: null,
    lock: vi.fn(), setScale: vi.fn(), setBooks: vi.fn(), start: vi.fn(), stop: vi.fn(), dispose: vi.fn(), touch: vi.fn(), press: vi.fn(),
    open: vi.fn(), finish: vi.fn(() => { done = true }), done: () => done,
    startInvite: vi.fn(() => document.createElement('canvas')), stopInvite: vi.fn(),
    loadFriends: vi.fn(async (keys: (string | undefined)[]) => { got = got.concat(keys) }), hasFriend: (key?: string) => got.includes(key), setFriend: vi.fn(),
  }
}

/** init이 실패하면 WebGL을 못 쓰는 기기다 */
const open = async (id: string, init: () => Promise<void> = async () => {}, wait = 0, books = 12, friend = HOME_FRIENDS[0]) => {
  const stage = makeStage(init, false)
  const arrive = vi.fn()
  const home = createHomeScreen({ def, friend: () => friend, friends: () => HOME_FRIENDS, load: async () => stage as unknown as HomeStage, arrive, scale: () => 0.5, base: '/home/' })
  home.setBooks(books)
  const prepared = home.prepare()
  await vi.advanceTimersByTimeAsync(wait)
  await prepared
  const view = new View(document.body, pic)
  home.mount(view, id)
  /** 지금 가만히 있지 않은 물건들 */
  const touched = () => {
    const now = new Map(stage.touch.mock.calls.map(([target, state]) => [target, state]))
    return Object.fromEntries([...now].filter(([, state]) => state !== 'rest'))
  }
  return { stage, home, view, arrive, touched }
}

beforeEach(() => {
  vi.useFakeTimers()
  Element.prototype.animate = vi.fn(() => ({ finish() {}, cancel() {}, finished: Promise.resolve() })) as unknown as Element['animate']
})
afterEach(() => {
  document.body.replaceChildren()
  Reflect.deleteProperty(Element.prototype, 'animate')
  vi.restoreAllMocks()
  vi.useRealTimers()
})

test('물건에 마우스를 올리면 들리고, 누르는 동안 눌리고, 벗어나면 돌아온다. 잠근 소파는 가만히 있다', async () => {
  const { home, stage, touched } = await open(HOME)
  home.hover(layerOf('탁자').id)
  expect(touched()).toEqual({ '이야기 고르기': 'hover' })
  home.hold(layerOf('탁자').id)
  expect(touched()).toEqual({ '이야기 고르기': 'down' })
  home.hold(null)
  home.hover(layerOf('책장').id)
  expect(touched()).toEqual({ '내 책': 'hover' })
  home.hover(layerOf('이젤').id)
  expect(touched()).toEqual({ '내가 만들어요!': 'hover' })
  home.hover(layerOf('소파').id)
  home.hold(layerOf('소파').id)
  expect(touched()).toEqual({})
  home.press(layerOf('소파').n)
  expect(stage.press).not.toHaveBeenCalled()
  home.press(layerOf('탁자').n)
  expect(stage.press).toHaveBeenCalledWith('이야기 고르기')
  expect(stage.lock.mock.calls.map(([target]) => target)).toEqual(['같이 만들어요!'])
  expect(stage.setScale).toHaveBeenCalledWith(0.5)
})

test('책이 다 펼쳐지면 홈에 닿았다고 알린다. 펼쳐지는 동안 누르면 바로 다 펼친다', async () => {
  const { home, stage, arrive } = await open(HOME_OPENING[0])
  expect(stage.start).toHaveBeenCalledWith(0)
  vi.advanceTimersByTime(700)
  expect(stage.open).toHaveBeenCalledOnce()
  expect(arrive).not.toHaveBeenCalled()
  home.click()
  vi.advanceTimersByTime(60)
  expect(arrive).toHaveBeenCalledExactlyOnceWith(true)
  vi.advanceTimersByTime(10_000)
  expect(arrive).toHaveBeenCalledOnce()
})

test('화면이 가려져 그리기가 멈춰도 9초 뒤에는 홈에 닿고, 떠난 뒤에는 알리지 않는다', async () => {
  const waiting = await open(HOME_OPENING[0])
  vi.advanceTimersByTime(9060)
  expect(waiting.arrive).toHaveBeenCalledExactlyOnceWith(false)

  const left = await open(HOME_OPENING[0])
  left.view.destroy()
  vi.advanceTimersByTime(10_000)
  expect(left.arrive).not.toHaveBeenCalled()
  expect(left.stage.stop).toHaveBeenCalledOnce()
})

test('입체 홈을 못 쓰면 그림으로 보여 준다. 소파에는 자물쇠가 붙고, 액자 속 친구는 액자와 함께 움직인다', async () => {
  vi.spyOn(console, 'warn').mockImplementation(() => {})
  const { stage, home, view, arrive } = await open(HOME_OPENING[0], () => Promise.reject(new Error('WebGL을 쓸 수 없음')))
  expect(stage.dispose).toHaveBeenCalledOnce()
  expect(home.ready()).toBe(true)
  expect(view.items).toHaveLength(def.layers.length)
  expect(view.root.querySelectorAll('img[src="/home/lock-flat.webp"]')).toHaveLength(1)
  expect(home.inert(layerOf('소파').n)).toBe(true)
  expect(home.inert(layerOf('이젤').n)).toBe(false)
  expect(home.inert(layerOf('탁자').n)).toBe(false)
  expect(view.named('액자 속 안내 친구')!.g.parentElement).toBe(view.items.find((o) => o.L.n.includes('(액자)'))!.g)
  vi.advanceTimersByTime(0)
  expect(arrive).toHaveBeenCalledOnce()
})

test('조각 그림이 오지 않으면 9초 뒤에 그림으로 된 홈으로 넘어가고, 늦게 와도 바꾸지 않는다', async () => {
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
  let late = () => {}
  const { stage, home, view, arrive } = await open(HOME_OPENING[0], () => new Promise<void>((ok) => { late = ok }), 9000)
  expect(warn).toHaveBeenCalledOnce()
  expect(stage.dispose).toHaveBeenCalledOnce()
  expect(home.ready()).toBe(true)
  expect(view.items).toHaveLength(def.layers.length)
  vi.advanceTimersByTime(0)
  expect(arrive).toHaveBeenCalledOnce()

  late()
  await vi.advanceTimersByTimeAsync(0)
  expect(stage.lock).not.toHaveBeenCalled()
  expect(stage.dispose).toHaveBeenCalledOnce()
})

test('제한 시간 안에 준비되면 9초가 지나도 입체 홈을 그대로 쓴다', async () => {
  const { stage, view } = await open(HOME, () => new Promise<void>((ok) => { setTimeout(ok, 8000) }), 8000)
  await vi.advanceTimersByTimeAsync(5000)
  expect(stage.dispose).not.toHaveBeenCalled()
  expect(view.root.contains(stage.canvas)).toBe(true)
})

test('안내하는 홈은 어두운 층 위에 밝은 그림과 띠를 두고, 4.2초 뒤나 누를 때 한 번만 끝나 홈에 닿는다. 막 시작했을 때는 눌러도 끝나지 않는다', async () => {
  for (const touch of [false, true]) {
    const { home, stage, view, arrive } = await open(HOME_INVITE)
    expect(home.busy(HOME_INVITE)).toBe(false)
    expect([...view.root.querySelectorAll('.kid-invite-dim, canvas')].map((el) => el.className)).toEqual(['', 'kid-invite-dim', ''])
    expect(view.root.querySelector('img[alt="band-make"]')).not.toBeNull()
    home.click()
    await vi.advanceTimersByTimeAsync(MASH_MS)
    expect(stage.stopInvite).not.toHaveBeenCalled()
    if (touch) {
      home.click()
      home.click()
      expect(stage.stopInvite).toHaveBeenCalledOnce()
    }
    await vi.advanceTimersByTimeAsync(3900)
    expect(stage.stopInvite).toHaveBeenCalledOnce()
    // 눌러서 끝냈으면 연달아 누르던 손가락에 홈의 물건이 눌리지 않게 알린다
    expect(arrive).toHaveBeenCalledExactlyOnceWith(touch)
    expect(view.root.querySelector('.kid-invite-dim, img[alt="band-make"]')).toBeNull()
    expect(view.root.querySelectorAll('canvas')).toHaveLength(1)
  }
})

test('그림으로 된 홈의 안내에서도 이젤, 탁자, 안내 친구, 안내 띠만 어두운 층 위에 남는다', async () => {
  vi.spyOn(console, 'warn').mockImplementation(() => {})
  const { view } = await open(HOME_INVITE, () => Promise.reject(new Error('WebGL 없음')))
  expect(view.root.querySelector('.kid-invite-dim')).not.toBeNull()
  const bright = view.items.filter((o) => o.g.style.zIndex === '2').map((o) => o.L.n)
  expect(bright.sort()).toEqual([layerOf('이젤').n, layerOf('탁자').n, '안내 친구', '안내 띠'].sort())
})

test('그림으로 된 홈의 안내에서도 이젤과 탁자가 번갈아 두 번씩 흔들리고 제자리로 돌아온다. 누르면 하던 흔들림만 마저 한다', async () => {
  vi.spyOn(console, 'warn').mockImplementation(() => {})
  for (const [touch, order] of [[false, ['이젤', '탁자', '이젤', '탁자']], [true, ['이젤']]] as const) {
    const { home, view } = await open(HOME_INVITE, () => Promise.reject(new Error('WebGL 없음')))
    const angle = (name: string) => parseFloat(view.named(layerOf(name).n)!.g.style.transform.match(/rotate\((.+)deg/)?.[1] ?? '0')
    const seen: string[] = []
    for (let t = 0; t < 5500; t += 20) {
      await vi.advanceTimersByTimeAsync(20)
      if (touch && t === MASH_MS + 100) home.click()
      for (const name of ['이젤', '탁자']) if (angle(name) < -2 && seen.at(-1) !== name) seen.push(name)
    }
    expect(seen).toEqual(order)
    expect([angle('이젤'), angle('탁자')].map(Math.abs)).toEqual([0, 0])
    expect(['소파', '책장', '액자'].map((name) => view.named(layerOf(name).n)!.g.style.transform)).toEqual(['', '', ''])
    view.destroy()
  }
})

test('정한 친구의 그림이 온 뒤에 홈을 열고 그 친구를 세운다. 내 친구 화면에서는 모두 받아 둔다', async () => {
  const { home, stage } = await open(HOME, undefined, 0, 12, HOME_FRIENDS[1])
  expect(stage.loadFriends).toHaveBeenLastCalledWith(['whale'])
  expect(stage.setFriend).toHaveBeenCalledWith('whale')
  expect(stage.setFriend.mock.invocationCallOrder[0]).toBeLessThan(stage.start.mock.invocationCallOrder[0])
  expect(home.ready()).toBe(true)
  stage.hasFriend = () => false
  expect(home.ready()).toBe(false)
  await home.prepare(true)
  expect(stage.loadFriends).toHaveBeenLastCalledWith([undefined, 'whale', 'turtle'])
})

test('그림으로 된 홈에서도 바닥과 액자에 정한 친구가 나온다', async () => {
  vi.spyOn(console, 'warn').mockImplementation(() => {})
  const { view } = await open(HOME, () => Promise.reject(new Error('WebGL 없음')), 0, 12, HOME_FRIENDS[2])
  expect([view.named('안내 친구')!.L.k, view.named('액자 속 안내 친구')!.L.k]).toEqual(['friend-turtle', 'home-frame-turtle'])
})

test('안내하다 떠나면 홈에 닿았다고 알리지 않는다', async () => {
  const { home, view, arrive } = await open(HOME_INVITE)
  view.destroy()
  home.click()
  await vi.advanceTimersByTimeAsync(6000)
  expect(arrive).not.toHaveBeenCalled()
})

test('그림으로 된 홈의 책장도 책 수에 맞추고, 책이 없으면 숫자를 쓰지 않는다', async () => {
  vi.spyOn(console, 'warn').mockImplementation(() => {})
  for (const [books, art, badge] of [[4, 'shelf-flat-6', '4'], [0, 'pe02894f5cd', undefined]] as const) {
    const { view } = await open(HOME, () => Promise.reject(new Error('WebGL을 쓸 수 없음')), 0, books)
    const shelf = view.items.find((o) => o.L.n.includes('(책장)'))!
    expect(shelf.i).toMatchObject({ alt: art })
    expect(shelf.g.querySelector('.kid-badge')?.textContent).toBe(badge)
  }
})

test('release는 홈이 떠 있을 때는 건드리지 않고, 떠난 뒤 치우면 다음 prepare에서 새 무대를 짓는다', async () => {
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
  const queue: (() => Promise<HomeStage>)[] = []
  const home = createHomeScreen({
    def,
    friend: () => HOME_FRIENDS[0],
    friends: () => HOME_FRIENDS,
    load: () => queue.shift()!(),
    arrive: vi.fn(),
    scale: () => 0.5,
    base: '/home/',
  })

  // 준비 전(stage null, flat false)에는 그림 홈 조각을 미리 요구하지 않는다
  expect(home.images().length).toBeLessThan(def.layers.length)

  // 1. 첫 준비 후 홈이 떠 있는 동안에는 release가 무해하다
  const first = makeStage()
  queue.push(async () => first as unknown as HomeStage)
  await home.prepare()
  const v1 = new View(document.body, pic)
  home.mount(v1, HOME)
  home.release()
  expect(first.dispose).not.toHaveBeenCalled()

  // 떠난 뒤 release하면 첫 무대를 치우고 ready가 꺼진다
  v1.destroy()
  home.release()
  expect(first.dispose).toHaveBeenCalledOnce()
  expect(home.ready()).toBe(false)

  // 2. load가 아직 진행 중일 때 release하면 늦게 도착한 무대는 버리고 새 무대를 덮어쓰지 않는다
  let deliverLate!: (stage: HomeStage) => void
  const late = makeStage()
  const fresh = makeStage()
  queue.push(() => new Promise<HomeStage>((ok) => { deliverLate = ok }))
  const pending = home.prepare()
  home.release()
  await pending
  expect(warn).not.toHaveBeenCalled()
  expect(home.ready()).toBe(false)

  queue.push(async () => fresh as unknown as HomeStage)
  await home.prepare()
  deliverLate(late as unknown as HomeStage)
  await vi.advanceTimersByTimeAsync(0)
  expect(late.dispose).toHaveBeenCalledOnce()
  expect(fresh.dispose).not.toHaveBeenCalled()
  expect(warn).not.toHaveBeenCalled()

  const v2 = new View(document.body, pic)
  home.mount(v2, HOME)
  expect(v2.root.contains(fresh.canvas)).toBe(true)
  v2.destroy()
  home.release()
  expect(fresh.dispose).toHaveBeenCalledOnce()

  // 3. init 중에 release하면 바로 dispose하고, 경고나 flat 전환 없이 끝난다
  let finishInit = () => {}
  const midInit = makeStage(() => new Promise<void>((ok) => { finishInit = ok }))
  queue.push(async () => midInit as unknown as HomeStage)
  const midPromise = home.prepare()
  await vi.advanceTimersByTimeAsync(0)
  home.release()
  await midPromise
  expect(midInit.dispose).toHaveBeenCalledOnce()
  finishInit()
  await vi.advanceTimersByTimeAsync(0)
  expect(midInit.dispose).toHaveBeenCalledOnce()
  expect(warn).not.toHaveBeenCalled()
  expect(home.ready()).toBe(false)

  // 4. 다시 짓기가 실패하면 그림 홈으로 떨어지고, 다음 release 후 prepare하면 다시 입체 홈을 시도한다
  const broken = makeStage(() => Promise.reject(new Error('WebGL 실패')))
  queue.push(async () => broken as unknown as HomeStage)
  await home.prepare()
  expect(warn).toHaveBeenCalledOnce()
  expect(home.ready()).toBe(true)
  expect(home.images().length).toBeGreaterThanOrEqual(def.layers.length)
  const vFlat = new View(document.body, pic)
  home.mount(vFlat, HOME)
  expect(vFlat.items).toHaveLength(def.layers.length)
  vFlat.destroy()

  home.release()
  expect(home.ready()).toBe(false)
  const recovered = makeStage()
  queue.push(async () => recovered as unknown as HomeStage)
  await home.prepare()
  const v3 = new View(document.body, pic)
  home.mount(v3, HOME)
  expect(v3.root.contains(recovered.canvas)).toBe(true)
  v3.destroy()
  home.dispose()
})

test('setBooks는 입체 홈 준비 중·준비 후·다시 짓기·그림 홈 모두에 반영된다', async () => {
  let finishInit = () => {}
  const [first, second] = [makeStage(() => new Promise<void>((ok) => { finishInit = ok })), makeStage()]
  const queue = [first, second]
  const home = createHomeScreen({ def, friend: () => HOME_FRIENDS[0], friends: () => HOME_FRIENDS, load: async () => queue.shift()! as unknown as HomeStage, arrive: vi.fn(), scale: () => 1, base: '/home/' })

  const preparing = home.prepare()
  await vi.advanceTimersByTimeAsync(0)
  home.setBooks(4)
  finishInit()
  await preparing
  expect(first.setBooks).toHaveBeenCalledWith(4)

  home.setBooks(10)
  expect(first.setBooks).toHaveBeenLastCalledWith(10)

  home.release()
  home.setBooks(2)
  await home.prepare()
  expect(second.setBooks).toHaveBeenCalledWith(2)
  home.dispose()

  vi.spyOn(console, 'warn').mockImplementation(() => {})
  const flat = await open(HOME, () => Promise.reject(new Error('WebGL 없음')), 0, 4)
  const shelf = () => flat.view.items.find((o) => o.L.n.includes('(책장)'))!
  flat.home.setBooks(12)
  expect(shelf().i).toMatchObject({ alt: 'shelf-flat-12' })
  expect(shelf().g.querySelector('.kid-badge')?.textContent).toBe('12')
  flat.home.setBooks(0)
  expect(shelf().i).toMatchObject({ alt: 'pe02894f5cd' })
  expect(shelf().g.querySelector('.kid-badge')).toBeNull()
  flat.home.setBooks(2)
  expect(shelf().i).toMatchObject({ alt: 'shelf-flat-3' })
  expect(shelf().g.querySelector('.kid-badge')?.textContent).toBe('2')
})
