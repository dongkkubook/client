// 화면 한 장: 층을 절대 위치로 놓고 기본 움직임을 건다. 배경이 같은 화면으로 갈 때는 이름이 같은 층을 이어서 쓴다.
import type { Layer, ScreenDef } from '../data/types'
import { calm } from './calm'
import { kindOf, matchLayers, topGroup, type Kind } from './kind'
import { Motion, OUT, SPRING, type Movable } from './motion'

/** 층 하나. wait는 등장이 늦은 층이 보이기 시작할 때까지의 시간(ms) */
export type Item = Movable & { L: Layer; m: Motion; wait: number }

const rect = (L: Layer) => ({ left: `${L.x}px`, top: `${L.y}px`, width: `${L.w}px`, height: `${L.h}px` })

export class View {
  readonly root = document.createElement('div')
  items: Item[] = []
  readonly onDestroy: (() => void)[] = []
  /** 그림 키 → 다 불러진 그림 요소 */
  private readonly pic: (key: string) => HTMLImageElement

  constructor(parent: HTMLElement, pic: (key: string) => HTMLImageElement) {
    this.pic = pic
    this.root.className = calm ? 'kid-view kid-calm' : 'kid-view'
    // kid.css의 .kid-feel이 손을 뗀 버튼을 되돌릴 때 쓴다
    this.root.style.setProperty('--kid-spring', SPRING)
    parent.append(this.root)
  }

  make(L: Layer): Item {
    const g = document.createElement('div')
    g.className = 'kid-item'
    Object.assign(g.style, rect(L))
    const i = L.k ? this.pic(L.k) : g
    if (i !== g) g.append(i)
    return { g, i, L, m: new Motion(), wait: 0 }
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

  /** 이어 그리기: 이름이 같은 층은 자리와 그림만 바꾸고, 새 층은 나타나고, 없어진 층은 사라진다 */
  morph(def: ScreenDef, duration: number) {
    const old = this.items
    const pairs = matchLayers(old.map((o) => o.L), def.layers)
    const fresh: Item[] = []
    this.items = def.layers.map((L, z) => {
      const same = old[pairs[z]]
      if (same) {
        this.move(same, L, duration)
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
    this.enter(fresh, Math.round(duration * 0.3), false)
  }

  private move(o: Item, L: Layer, duration: number) {
    const was = o.L
    o.L = L
    if (L.k && L.k !== was.k) {
      o.m.quiet()
      o.i = this.pic(L.k)
      o.g.replaceChildren(o.i)
      this.idle(o, kindOf(L))
    }
    if (was.x === L.x && was.y === L.y && was.w === L.w && was.h === L.h) return
    if (duration && !calm) o.g.animate([rect(was), rect(L)], { duration, easing: OUT })
    Object.assign(o.g.style, rect(L))
  }

  private drop(o: Item, duration: number) {
    o.m.stop()
    const gone = () => o.g.remove()
    if (!duration || calm) return gone()
    o.g.animate([{ opacity: 1 }, { opacity: 0 }], { duration: Math.max(140, duration * 0.7), fill: 'forwards' }).finished.then(gone, gone)
  }

  private enter(list: Item[], base: number, first: boolean) {
    // 위쪽 막대는 하나씩 차례로 내려오되, 여러 층으로 나뉜 것은 한 덩어리로 내려온다
    const tops: string[] = []
    for (const o of list) {
      const kind = kindOf(o.L)
      if (kind === 'top') {
        const name = topGroup(o.L) ?? o.L.id
        if (!tops.includes(name)) tops.push(name)
        o.m.drop(o, (o.wait = base + 60 + tops.indexOf(name) * 45))
      } else if (kind === 'button') o.m.pop(o, (o.wait = base + 80))
      else if (kind === 'char') o.m.rise(o, (o.wait = base + 80))
      else if (kind === 'fade' && !first) o.m.fade(o, (o.wait = base))
      this.idle(o, kind)
    }
  }

  /** 가만히 있을 때의 움직임 */
  private idle(o: Item, kind: Kind) {
    if (kind === 'char') o.m.sway(o)
    else if (kind === 'button') o.m.pulse(o)
  }

  destroy() {
    this.onDestroy.forEach((fn) => fn())
    this.items.forEach((o) => o.m.stop())
    this.root.remove()
  }
}
