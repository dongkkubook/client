// 화면 한 장: 층을 절대 위치로 놓고 기본 움직임을 건다. 배경이 같은 화면으로 갈 때는 이름이 같은 층을 이어서 쓴다.
import type { Layer, ScreenDef } from './types'
import { calm } from './calm'
import { coverOf } from './cover'
import { isFriend, kindOf, matchLayers, topGroup, type Kind } from './kind'
import { BEAT, Motion, OUT, SPRING, type Movable } from './motion'
import { paperLetters, writeOn } from './say'
import { CUE, HOP, hopFrames, HOP_ORIGIN, isPicked, LIGHT, spotsOf, STAR_HOLD } from './pick'

/** 층 하나. wait는 등장이 늦은 층이 보이기 시작할 때까지의 시간(ms). late는 담당이 늦게 나타나게 한 층. kept는 앞 화면에서 이어진 층. change가 있으면 이어 그릴 때 자리와 그림을 스스로 바꾸고, leave가 있으면 없어질 때 스스로 사라진다 */
export type Item = Movable & { L: Layer; m: Motion; wait: number; late?: boolean; kept?: boolean; change?: (L: Layer) => void; leave?: () => void }

const rect = (L: Layer) => ({ left: `${L.x}px`, top: `${L.y}px`, width: `${L.w}px`, height: `${L.h}px` })

/** 이름표에 쓴 이름 */
const nameOf = ({ say }: Layer) => (typeof say === 'object' ? say.name : undefined)

/** 내 친구의 그림은 통통 튀며 커지고 작아진다 */
const growEasing = (L: Layer) => (isFriend(L) ? SPRING : OUT)

export class View {
  readonly root = document.createElement('div')
  items: Item[] = []
  readonly onDestroy: (() => void)[] = []
  /** 그림 키 → 다 불러진 그림 요소 */
  readonly pic: (key: string) => HTMLImageElement

  constructor(parent: HTMLElement, pic: (key: string) => HTMLImageElement) {
    this.pic = pic
    this.root.className = calm ? 'kid-view kid-calm' : 'kid-view'
    // app/play.css의 .kid-feel이 손을 뗀 버튼을 되돌릴 때 쓴다
    this.root.style.setProperty('--kid-spring', SPRING)
    parent.append(this.root)
  }

  make(L: Layer): Item {
    const g = document.createElement('div')
    g.className = L.n === '어두운 층' ? 'kid-item kid-dim' : 'kid-item'
    g.dataset.kind = kindOf(L)
    Object.assign(g.style, rect(L))
    if (L.under) g.style.background = L.under
    // 그림 없이 말만 있으면 종이 글자다
    const i = L.k ? this.face(L.k, L.say) : typeof L.say === 'string' ? paperLetters(L.say, L.w, L.h) : g
    if (L.turn) i.style.rotate = `${L.turn}deg`
    if (L.flip) i.style.scale = '-1 1'
    if (i !== g) g.append(i)
    g.append(...(L.parts ?? []).map((part) => this.make(part).g))
    return { g, i, L, m: new Motion(), wait: 0 }
  }

  /** 층의 그림. 말이 있으면 그 위에 쓰고, 책 표지면 틀과 그림과 제목을 겹친다 */
  face(key: string, say?: Layer['say']): HTMLElement {
    return say ? writeOn(this.pic(key), key, say) : (coverOf(this.pic, key) ?? this.pic(key))
  }

  find(id: string) {
    return this.items.find((o) => o.L.id === id)
  }

  named(name: string) {
    return this.items.find((o) => o.L.n === name)
  }

  /** 처음 그리기 */
  fill(def: ScreenDef) {
    this.items = def.layers.map((L) => this.make(L))
    this.root.append(...this.items.map((o) => o.g))
    this.enter(this.items, 0, true)
  }

  /** 이어 그리기: 이름이 같은 층은 자리와 그림만 바꾸고, 새 층은 나타나고, 없어진 층은 사라진다. 새 층은 late(ms)만큼 더 기다린다 */
  morph(def: ScreenDef, duration: number, late = 0) {
    const old = this.items
    const pairs = matchLayers(old.map((o) => o.L), def.layers)
    const fresh: Item[] = []
    const picked = duration > 0 && def.layers.some((L, z) => old[pairs[z]] && isPicked(old[pairs[z]].L, L))
    this.items = def.layers.map((L, z) => {
      const same = old[pairs[z]]
      if (same) {
        same.kept = true
        this.move(same, L, duration, picked)
        return same
      }
      const o = this.make(L)
      fresh.push(o)
      return o
    })
    for (const o of old) if (!this.items.includes(o)) this.drop(o, duration)
    // 이미 놓인 층은 옮기지 않고 새 층만 제 순서에 끼운다
    this.items.forEach((o, z) => { o.g.style.zIndex = String(z) })
    this.root.append(...fresh.map((o) => o.g))
    this.enter(fresh, Math.round(duration * 0.3) + late, false, picked)
  }

  /** 잠깐 가려졌던 위쪽 버튼은 다시 내려오지 않고 있던 자리에서 바로 나타난다 */
  returnTop() {
    for (const o of this.items) {
      if (o.kept || kindOf(o.L) !== 'top') continue
      o.kept = true
      o.m.stop()
      o.m.fade(o, 0)
    }
  }

  private move(o: Item, L: Layer, duration: number, picked: boolean) {
    const was = o.L
    o.L = L
    if (o.change) return o.change(L)
    // 고르는 것(인형, 이젤): 고르면 뛰어나오고, 다른 것을 고르면 제자리로 줄어든다
    if (L.k && L.n.startsWith('고르기 / ') && L.w !== was.w) return picked && !calm && isPicked(was, L) ? this.hop(o, was, L.k) : this.blend(o, was, L.k, duration)
    if (L.k && (L.k !== was.k || JSON.stringify(L.say) !== JSON.stringify(was.say))) {
      if (L.say || was.say || L.n === '안내 띠' || L.n === '내레이션 말풍선') return this.swap(o, was, L.k, duration, picked ? CUE.title : 0)
      if (picked && !calm) return this.light(o, L.k)
      return this.blend(o, was, L.k, duration)
    }
    if (was.x === L.x && was.y === L.y && was.w === L.w && was.h === L.h) return
    if (duration && !calm) o.g.animate([rect(was), rect(L)], { duration, easing: growEasing(L) })
    Object.assign(o.g.style, rect(L))
  }

  /** 그림이 바뀌는 층(글이 바뀌는 안내 띠와 책의 말풍선): 앞 그림이 먼저 사라진 뒤 새 그림이 톡 나타난다. 두 글이 겹쳐 보이지 않는다. 종이와 이름이 같으면 말만 바뀐다 */
  private swap(o: Item, was: Layer, key: string, duration: number, delay: number) {
    const { L } = o
    const paper = o.i
    const next = this.face(key, L.say)
    const same = key === was.k && !!L.say && !!was.say && nameOf(L) === nameOf(was)
    // 종이 위의 말은 마지막 요소다 (say.ts)
    const [old, fresh] = same ? [paper.lastElementChild as HTMLElement, next.lastElementChild as HTMLElement] : [paper, next]
    if (!same) {
      o.m.quiet()
      o.i = next
    }
    Object.assign(o.g.style, rect(L))
    if (duration && !calm) {
      const timing = { duration: Math.max(duration, 320), delay, fill: 'backwards' as const }
      const gone = () => old.remove()
      if (!same) Object.assign(old.style, rect({ ...was, x: was.x - L.x, y: was.y - L.y }))
      old.after(fresh)
      old.animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'scale(.94)', offset: 0.3 }, { opacity: 0 }], { ...timing, fill: 'both' }).finished.then(gone, gone)
      fresh.animate([{ opacity: 0, transform: 'scale(.9)' }, { opacity: 0, transform: 'scale(.9)', offset: 0.33 }, { opacity: 1, transform: 'scale(1.04)', offset: 0.72 }, { opacity: 1, transform: 'none' }], timing)
    } else if (same) old.replaceWith(fresh)
    else o.g.replaceChildren(o.i)
    if (!same) this.idle(o, kindOf(L))
  }

  /** 새 그림을 앞 그림 위에 얹고, 앞 그림을 치우는 함수를 돌려준다. 빠르게 거듭 바꾸면 그 앞 그림이 아직 남아 있을 수 있어 함께 치운다 */
  private cover(o: Item, key: string) {
    const old = o.i
    for (const el of [...o.g.children]) if (el !== old) el.remove()
    o.i = this.face(key, o.L.say)
    o.g.append(o.i)
    return () => old.remove()
  }

  /** 자리는 그대로 두고 말만 바꾼다. 두 글이 겹치지 않게 앞 말은 바로 치운다 */
  reword(o: Item, L: Layer) {
    o.L = L
    this.cover(o, L.k!)()
    if (!calm) o.i.animate([{ transform: 'scale(.9)' }, { transform: 'scale(1.04)', offset: 0.5 }, { transform: 'none' }], { duration: 240, easing: 'ease-out' })
  }

  /** 고른 것: 작은 자리에서 앞자리로 통통 뛰어나온 뒤 천천히 흔들린다 */
  private hop(o: Item, was: Layer, key: string) {
    const gone = this.cover(o, key)
    Object.assign(o.g.style, rect(o.L), { transformOrigin: HOP_ORIGIN })
    // 두 그림은 크기만 달라 꼭 겹친다. 뛰어오르는 동안 또렷한 큰 그림으로 바꾼다
    o.i.animate([{ opacity: 0 }, { opacity: 1 }], { duration: HOP * 0.2, delay: CUE.hop + HOP * 0.15, fill: 'backwards' }).finished.then(gone, gone)
    o.m.play(o.g, hopFrames(was, o.L), HOP, CUE.hop, 'linear')
    o.m.swayAfter(o, CUE.hop + HOP)
  }

  /** 무대 조명: 불 켜진 무대를 위에서부터 드러내 빛이 내려오는 것처럼 보인다 */
  private light(o: Item, key: string) {
    const gone = this.cover(o, key)
    o.i.animate([{ clipPath: 'inset(0 0 100% 0)' }, { clipPath: 'inset(0)' }], { duration: LIGHT, delay: CUE.light, easing: 'cubic-bezier(.5,0,.7,1)', fill: 'backwards' }).finished.then(gone, gone)
  }

  /** 같은 것이 밝아지거나 커지는 층: 두 그림이 함께 커지고, 새 그림이 다 나타난 뒤에 앞 그림이 사라진다. 뒤가 비쳐 보이지 않는다 */
  private blend(o: Item, was: Layer, key: string, duration: number) {
    const { L, i: old } = o
    // 뛰어나오던 것이면 멈추고 제자리에서 줄어든다
    o.m.stop()
    const gone = this.cover(o, key)
    Object.assign(o.g.style, rect(L))
    if (!duration || calm) return gone()
    const before = { transformOrigin: '0 0', transform: `translate(${was.x - L.x}px, ${was.y - L.y}px) scale(${was.w / L.w}, ${was.h / L.h})` }
    const after = { transformOrigin: '0 0', transform: 'none' }
    for (const el of [old, o.i]) el.animate([before, after], { duration, easing: growEasing(L) })
    o.i.animate([{ opacity: 0 }, { opacity: 1, offset: 0.5 }, { opacity: 1 }], duration)
    old.animate([{ opacity: 1 }, { opacity: 1, offset: 0.5 }, { opacity: 0 }], { duration, fill: 'forwards' }).finished.then(gone, gone)
  }

  private drop(o: Item, duration: number) {
    // 늦게 나타날 것이 아직 기다리는 중이면, 멈추는 순간 보이게 되므로 바로 치운다
    const unseen = (!!o.L.after || !!o.late) && getComputedStyle(o.g).opacity === '0'
    o.m.stop()
    const gone = () => o.g.remove()
    if (!duration || calm || unseen) return gone()
    if (o.leave) return o.leave()
    // 흐려지는 동안 아래 도화지를 가리지 않는다
    o.g.style.pointerEvents = 'none'
    o.g.animate([{ opacity: 1 }, { opacity: 0 }], { duration: Math.max(140, duration * 0.7), fill: 'forwards' }).finished.then(gone, gone)
  }

  private enter(list: Item[], start: number, first: boolean, picked = false) {
    // 위쪽 막대는 하나씩 차례로 내려오되, 여러 층으로 나뉜 것은 한 덩어리로 내려온다
    const tops: string[] = []
    let choices = 0
    let stars = 0
    for (const o of list) {
      const kind = kindOf(o.L)
      const base = start + (o.L.after ?? 0)
      if (kind === 'top') {
        const name = topGroup(o.L) ?? o.L.id
        if (!tops.includes(name)) tops.push(name)
        o.m.drop(o, (o.wait = base + 60 + tops.indexOf(name) * 45))
      } else if (kind === 'button') o.m.pop(o, (o.wait = picked ? CUE.go : base + 80))
      else if (kind === 'choice') o.m.pop(o, (o.wait = base + 80 + choices++ * 55))
      else if (kind === 'twinkle') o.m.pop(o, (o.wait = picked ? CUE.stars + stars++ * CUE.starGap : base + 360 + stars++ * 60))
      else if (kind === 'char') o.m.rise(o, (o.wait = base + 80))
      else if (kind === 'bubble') o.m.rise(o, (o.wait = base + 260))
      else if (kind === 'answer') o.m.pop(o, (o.wait = base + 480))
      else if (kind === 'hint') o.m.pop(o, (o.wait = base + 650))
      else if (kind === 'mark' && !first) o.m.pop(o, (o.wait = base))
      else if (kind === 'fade' && !first) o.m.fade(o, (o.wait = base))
      this.idle(o, kind)
    }
  }

  /** 가만히 있을 때의 움직임 */
  private idle(o: Item, kind: Kind) {
    if (kind === 'char') o.m.sway(o)
    else if (kind === 'button') o.m.pulse(o)
    else if (kind === 'hint') o.m.nudge(o)
    // 꾸밈이라 누를 것보다 느리게, 자리마다 반 박자씩 어긋나 번갈아 반짝인다
    else if (kind === 'twinkle') {
      o.m.twinkle(o.i, BEAT, (Math.round(o.L.x) % 4) * (BEAT / 2))
      const spots = spotsOf(o.L)
      if (spots.length) o.m.wander(o.i, spots, STAR_HOLD, CUE.go)
    }
  }

  destroy() {
    this.onDestroy.forEach((fn) => fn())
    this.items.forEach((o) => o.m.stop())
    this.root.remove()
  }
}
