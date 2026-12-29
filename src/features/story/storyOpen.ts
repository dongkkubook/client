// 이야기 열기: 고른 주인공이 비켜서고, 새 책이 펼쳐지고, 주인공이 책 속으로 뛰어들면 책이 앞으로 와 첫 장면이 된다.
// 책 속의 무대를 첫 장면과 같은 자리(1194×834)에 그려 두고 줄였다 키운다. 다 커지면 책만 치우므로 화면이 바뀌는 이음매가 없다.
import { io as ease, mix, seg } from '../../stages/math'
import { TALE_SCREEN } from '../../figma/ids'
import type { Layer, ScreenDef } from '../../screen-player/types'
import { calm } from '../../screen-player/calm'
import type { View } from '../../screen-player/view'
import { CENTER, coverAt, fold, heroAt, near, OPEN, zoomAt, type Spot } from './storyMath'
import { buildVillage, GROUND, raise, riseAt, VILLAGE, VILLAGE_MS } from './village'

/** 첫 장면마다 주인공 그림 안의 발끝 자리와, 그림자를 뺀 몸의 크기. 고르는 화면에서 바닥에 서 있지 않으면 그 자리(doll)도 적는다 */
const HEROES: Record<string, { foot: [number, number]; body: [number, number]; doll?: Spot }> = {
  [TALE_SCREEN.hood.start]: { foot: [132, 199], body: [145.5, 185] },
  [TALE_SCREEN.pigs.start]: { foot: [132, 199], body: [148, 184] },
  // 언덕 위에 서 있다
  [TALE_SCREEN.turtle.start]: { foot: [132, 199], body: [231, 174], doll: { x: 850, y: 480, s: 1.36 } },
}
export const STORY_STARTS = Object.keys(HEROES)

const [DESK, BOOK, COVER] = ['story-desk', 'story-open', 'story-cover']
/** 첫 장면이 층 말고 더 쓰는 그림. 펼친 책은 두 쪽과 책장 뒷면에, 바닥은 책장 뒷면에 한 벌 더 쓴다 */
export const storyImages = (id: string) => (HEROES[id] ? [DESK, BOOK, BOOK, BOOK, COVER, ...[...VILLAGE, ...GROUND].map((p) => p.key)] : [])

// 펼친 책 그림을 무대에 놓는 자리: 책의 그림 칸이 무대에서 위 30, 아래 20을 뺀 곳과 맞는다
const FIT = 1194 / 1176
const OPENED = { x: -46 * FIT, y: 30 - 48 * FIT, w: 1279 * FIT, h: 906 * FIT }
// 덮인 책: 펼친 책의 오른쪽 쪽을 다 덮는다
const FRONT = 896 / 754
const CLOSED = { x: CENTER.x, y: -20.5, w: 768 * FRONT, h: 896 }
/** 넘어가는 동안 표지가 펼친 책의 왼쪽 쪽 너비로 줄어드는 비율 */
const NARROW = (CENTER.x - OPENED.x) / CLOSED.w
/** 마을의 소품이 일어나는 차례에서 주인공이 서는 때 */
const HERO_WAVE = 4
/** 움직이는 동안 화면을 누르면 이만큼 빨라진다 */
const HURRY = 3.2

const isActor = (L: Layer) => L.n === '그림자' || L.n.startsWith('주인공 / ')
const isScene = (L: Layer) => isActor(L) || /^배경/.test(L.p ?? '') || L.n === '종이 틀'
const doll = (def?: ScreenDef) => def?.layers.find((L) => /^고르기 \/ (?!이젤)/.test(L.n))

/** 첫 장면을 그린다. 주인공을 고르고 왔으면 책이 열리는 것부터 보여 주고, 다 열리면 done을 부른다. 그때까지 부를 수 있는 hurry를 돌려준다. later(ms)가 있으면 로딩창이 넘어가며 드러나므로, 책은 열지 않고 그만큼 기다렸다가 마을과 주인공만 세운다 */
export function openStory(view: View, def: ScreenDef, from: ScreenDef | undefined, done: () => void, later = 0): (() => void) | null {
  const village = buildVillage(view.pic)
  const start = calm || later ? undefined : doll(from)
  if (!start) {
    view.fill(def)
    view.items[0].g.after(village.root)
    if (later) {
      const actors = view.items.filter((o) => isActor(o.L))
      const { foot } = HEROES[def.id]
      for (const { g } of actors) g.style.transformOrigin = `${foot[0]}px ${foot[1]}px`
      raise((ms) => {
        village.stand(ms)
        for (const { g, L } of actors) {
          const { transform, opacity } = riseAt(ms, HERO_WAVE)
          Object.assign(g.style, { opacity, transform: L.n === '그림자' ? '' : transform })
        }
      }, later, view.onDestroy)
    }
    return null
  }

  // ---- 그림 놓기 ----
  const box = (parent: HTMLElement, css: string, className = 'kid-item') => {
    const el = parent.appendChild(document.createElement('div'))
    el.className = className
    el.style.cssText = css
    return el
  }
  const at = (x: number, y: number, w: number, h: number) => `left:${x}px;top:${y}px;width:${w}px;height:${h}px;`
  const put = (key: string, parent: HTMLElement, css: string) => box(parent, css).appendChild(view.pic(key)).parentElement!
  const shade = (parent: HTMLElement, css: string) => box(parent, `background:#3B281B;opacity:0;${css}`)
  const full = 'kid-story-fill'

  // 버튼은 책이 다 온 뒤에 나타난다
  view.items = def.layers.filter(isScene).map((L) => view.make(L))
  const [back, ...front] = view.items
  const desk = put(DESK, view.root, 'inset:0;')
  const world = box(view.root, 'transform-origin:0 0;will-change:transform;', full)
  view.root.prepend(back.g)
  view.root.append(...front.map((o) => o.g))

  const book = box(world, `transform-origin:${CENTER.x}px 427px;`, full)
  const paper = box(book, `transform-origin:${CENTER.x + CLOSED.w / 2}px ${CLOSED.y + CLOSED.h}px;`, full)
  const shadow = 'border-radius:10px;box-shadow:0 0 56px 14px #3B281B;'
  const closedShade = shade(paper, at(CLOSED.x + 14, CLOSED.y + 22, CLOSED.w, CLOSED.h) + shadow)
  const openedShade = shade(paper, `${at(OPENED.x + 16, OPENED.y + 26, OPENED.w - 30, OPENED.h - 40)}${shadow}transform-origin:100% 50%;`)
  // 표지가 넘어가기 전에는 오른쪽 쪽만 보인다
  const right = box(paper, `${at(CENTER.x, -40, 680, 940)}overflow:hidden;opacity:0;`)
  put(BOOK, right, at(OPENED.x - CENTER.x, OPENED.y + 40, OPENED.w, OPENED.h))
  const both = put(BOOK, paper, `${at(OPENED.x, OPENED.y, OPENED.w, OPENED.h)}opacity:0;`)
  const stage = box(paper, 'opacity:0;', full)
  stage.append(village.root)
  const rightShade = box(paper, `${at(CENTER.x, 30, 430, 784)}transform-origin:0 50%;background:linear-gradient(90deg,rgba(59,40,27,.5),rgba(59,40,27,.05));opacity:0;`)
  const middle = shade(paper, at(596, 31, 2, 782))
  // 넘어가는 한 장: 앞은 표지, 뒤는 펼친 책의 왼쪽 쪽
  const turn = box(paper, `perspective:2600px;perspective-origin:${CENTER.x}px 427px;opacity:0;`, full)
  const page = box(turn, `${at(CLOSED.x, CLOSED.y, CLOSED.w, CLOSED.h)}transform-origin:0 50%;transform-style:preserve-3d;will-change:transform;`)
  const cover = box(page, 'inset:0;transform-origin:0 50%;backface-visibility:hidden;')
  put(COVER, cover, at(-36 * FRONT, -30 * FRONT, 840 * FRONT, 825 * FRONT))
  const coverShade = shade(cover, 'inset:0;border-radius:10px;')
  const left = box(page, `${at(0, -40 - CLOSED.y, 660, 940)}overflow:hidden;backface-visibility:hidden;transform:rotateY(180deg);`)
  put(BOOK, left, at(OPENED.x - CENTER.x + 660, OPENED.y + 40, OPENED.w, OPENED.h))
  const ground = box(left, `${at(660 - CENTER.x, 40, 1194, 834)}clip-path:inset(30px 0 20px 0 round 10px);`)
  ground.append(buildVillage(view.pic, GROUND).root)
  const leftShade = shade(left, `${at(OPENED.x - CENTER.x + 660, OPENED.y + 40, CENTER.x - OPENED.x, 880 * FIT)}border-radius:6px;`)

  // ---- 주인공: 고르는 화면의 인형 자리에서 시작한다 ----
  const { foot, body, doll: standing } = HEROES[def.id]
  const hero = front.find((o) => isActor(o.L) && o.L.n !== '그림자')!
  const onStage: Spot = { x: hero.L.x + foot[0], y: hero.L.y + foot[1], s: 1 }
  const [dx, dy, dw, dh] = start.b ?? [start.x, start.y, start.w, start.h]
  const chosen: Spot = standing ?? { x: dx + dw / 2, y: dy + dh * 0.91, s: Math.min((dh * 0.82) / body[1], (dw * 0.95) / body[0]) }
  const aside: Spot = { x: 305, y: 668, s: Math.min(1.72, 330 / body[0]) }
  hero.g.style.transformOrigin = `${foot[0]}px ${foot[1]}px`
  hero.m.sway(hero)
  // 그림자와 종이 틀은 책 속의 무대와 함께 커진다
  const withStage = front.filter((o) => o !== hero)
  for (const { g, L } of withStage) g.style.transformOrigin = `${-L.x}px ${-L.y}px`

  // ---- t(ms)일 때의 모습 ----
  const draw = (t: number) => {
    const angle = coverAt(t)
    const facing = Math.cos((angle * Math.PI) / 180)
    const opened = t >= OPEN.flip[1]
    const seen = seg(t, OPEN.flip[0], OPEN.flip[0] + 120)
    const q = zoomAt(t)
    const come = near(t)
    const wide = seg(come, 0.45, 0.9)
    const fade = (el: HTMLElement, v: number) => { el.style.opacity = v.toFixed(3) }

    // 덮인 책이 일어나고 표지가 넘어간다
    paper.style.transform = fold(seg(t, ...OPEN.up), 2600)
    fade(turn, t > OPEN.up[0] && !opened ? 1 : 0)
    fade(closedShade, 0.2 * seg(t, OPEN.up[0] + 250, OPEN.up[0] + 620) * (1 - seg(t, OPEN.flip[0], OPEN.flip[0] + 420)))
    book.style.transform = `scale(${mix(0.86, 1, ease(seg(t, OPEN.flip[0], OPEN.flip[1] - 80)))})`
    page.style.transform = `rotateY(${-angle}deg)`
    cover.style.transform = `scaleX(${mix(1, NARROW, ease(seg(angle, 0, 90)))})`
    fade(coverShade, 0.26 * seg(angle, 0, 90))
    fade(leftShade, 0.34 * (1 - seg(angle, 90, 180)))
    fade(rightShade, seen * (1 - angle / 180))
    rightShade.style.transform = `scaleX(${0.3 + 0.7 * Math.max(0, facing)})`
    fade(openedShade, 0.2 * seen * (opened ? 1 : seg(angle, 10, 80)))
    openedShade.style.transform = `scaleX(${0.5 + 0.5 * seg(angle, 90, 180) * Math.max(0, -facing)})`
    fade(right, opened ? 0 : seen)
    fade(both, opened ? seen : 0)
    fade(stage, seen)
    fade(middle, 0.3 * seg(angle, 150, 180) * (1 - seg(come, 0.02, 0.45)))
    // 무대가 보이는 창: 오른쪽 쪽 → 두 쪽 → 앞으로 오는 동안 종이 끝까지
    stage.style.clipPath = opened ? `inset(${30 * (1 - wide)}px 0 ${20 * (1 - wide)}px 0 round ${10 * (1 - wide)}px)` : `inset(30px 0 20px ${CENTER.x}px round 0 10px 10px 0)`
    village.stand(t - OPEN.village)

    // 책이 앞으로 온다
    const zoom = `translate(${CENTER.x * (1 - q)}px,${CENTER.y * (1 - q)}px) scale(${q})`
    world.style.transform = zoom
    for (const { g, L } of withStage) {
      g.style.transform = zoom
      fade(g, L.n === '그림자' ? seg(t, OPEN.dive[1] - 40, OPEN.dive[1] + 110) : seg(come, 0.5, 0.9))
    }
    const p = heroAt(t, chosen, aside, onStage)
    hero.g.style.transform = `translate(${p.x - onStage.x}px,${p.y - onStage.y - p.lift}px) rotate(${p.rot}deg) scale(${p.s * p.sx},${p.s * p.sy})`
  }

  // ---- 재생 ----
  let t: number = -OPEN.wait
  let rate = 1
  let last = performance.now()
  let frame = 0
  const finish = () => {
    // 책은 치우고 마을만 남긴다. 자리와 크기가 같아 바뀌는 것이 보이지 않는다
    village.stand(VILLAGE_MS)
    desk.remove()
    world.replaceWith(village.root)
    for (const { g } of front) for (const name of ['transform', 'transform-origin', 'opacity']) g.style.removeProperty(name)
    view.morph(def, 0)
    done()
  }
  const tick = (now: number) => {
    // 가려졌다 돌아온 창에서 한꺼번에 지나가지 않게 한다
    t += Math.min(now - last, 100) * rate
    last = now
    if (t >= OPEN.end) return finish()
    draw(t)
    frame = requestAnimationFrame(tick)
  }
  draw(t)
  frame = requestAnimationFrame(tick)
  view.onDestroy.push(() => cancelAnimationFrame(frame))
  return () => { rate = HURRY }
}
