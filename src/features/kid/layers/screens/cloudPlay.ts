// 구름 화면에서 층으로 그리는 것: 걷은 만큼 차는 막대, 손길에 사라지는 안내. 구름과 친구는 무대(stages/story/scenes/cloudRiver.ts)가 그린다.
import { paperMask } from '../../../../stages/story/scenes/paperMask'
import type { CloudRiver } from '../../../../stages/story/scenes/cloudRiver'
import { CLOUD_BAR, CLOUD_STAR, LAST_CLOUD, LAST_LANDS, type CloudStep } from '../../data/clouds'
import { BEAT } from '../../../../screen-player/motion'
import type { Item, View } from '../../../../screen-player/view'

/** 처음에도 막대가 조금 차 있어 채우는 것임을 알 수 있다 */
const START = 0.12

/** 막대를 걷은 만큼(0~1) 채운다. 별은 채운 끝을 따라간다 */
export function fillCloudBar(view: View, done: number) {
  const width = view.named(CLOUD_BAR)?.L.w
  if (!width) return
  const empty = (1 - START) * (1 - done)
  for (const { g, L } of view.items) {
    if (L.n !== CLOUD_BAR && L.n !== CLOUD_STAR) continue
    g.style.transition = 'translate .35s ease-out, clip-path .35s ease-out'
    if (L.n === CLOUD_BAR) g.style.clipPath = `inset(0 ${empty * 100}% 0 0)`
    else g.style.translate = `${-empty * width}px 0`
  }
}

/** 걷은 구름과, 할 일을 알아서 더는 필요 없는 안내를 치운다 */
export function dismiss(o?: Item) {
  if (!o) return
  // 화면이 바뀔 때 다시 보였다가 흐려지지 않게 한다
  o.leave = () => o.g.remove()
  o.g.animate([{ opacity: 0 }], { duration: 250, fill: 'forwards' })
}
export const isHint = (name: string) => /^(문지르기|누르기) 안내/.test(name)

/** 구름을 하나 걷은 뒤에는 120px 더 문질러야 다음 구름을 걷는다. */
const RUB_NEAR = 14
const RUB_STEP = 120

const hudMasks = new WeakMap<HTMLImageElement, ReturnType<typeof paperMask>>()

/** 대사와 틀의 투명한 부분에는 앞 구름이 보일 수 있다. */
function onHud(view: View, x: number, y: number) {
  return view.items.some(({ L, g }) => {
    if (x < L.x || x >= L.x + L.w || y < L.y || y >= L.y + L.h) return false
    if (L.p?.includes('위쪽 막대')) return true
    if (L.n !== '종이 틀' && !L.n.endsWith('내레이션')) return false
    const image = g.querySelector('img')
    if (!image?.naturalWidth) return false
    let mask = hudMasks.get(image)
    if (!mask) {
      mask = paperMask(image, false)
      hudMasks.set(image, mask)
    }
    return mask((x - L.x) / L.w, (y - L.y) / L.h)
  })
}

// SCR-06A의 첫 손끝(899, 484)과 각 종이 안쪽의 후보 자리. 대사와 위쪽 버튼은 피한다.
const targets = [
  [899, 484], [840, 258], [1002, 348], [990, 180], [672, 180], [246, 180],
  [204, 360], [198, 588], [195, 718], [528, 593], [1100, 612], [1120, 718],
]

function pointToCloud(view: View, river: CloudRiver, delay: number, tap?: [number, number]) {
  const hint = view.named('문지르기 안내')
  if (!hint) return
  const still = !!view.named('대기 바탕')
  const flat = (n: number) => view.named(`구름 ${n}`)?.g.querySelector('img') ?? undefined
  // 빗나간 탭만 가까운 손끝부터 찾고, 첫 안내와 제거 뒤 순서는 유지한다.
  const distance = ([x, y]: number[]) => tap ? Math.hypot(x - tap[0], y - tap[1]) : 0
  const candidates = tap ? [...targets].sort((a, b) => distance(a) - distance(b)) : targets
  const target = candidates.find(([x, y]) => !onHud(view, x, y) && river.cloudAt(x, y, still, still ? flat : undefined))
  hint.m.stop()
  hint.g.hidden = !target
  if (!target) return
  // 원본 211×133 그림에서 손끝이 (169, 54)에 있다. 그림 자체는 입력을 받지 않는다.
  const [x, y] = target
  Object.assign(hint.g.style, { left: `${x - 169}px`, top: `${y - 54}px`, pointerEvents: 'none' })
  // 같은 그림의 왼쪽 물결만 잘라 내고, 손가락을 중심으로 기존 동작을 재생한다.
  hint.i.style.clipPath = 'polygon(155px 0, 100% 0, 100% 100%, 132px 100%, 132px 73px, 155px 73px)'
  hint.g.style.transformOrigin = '169px 54px'
  hint.i.style.transformOrigin = '169px 54px'
  hint.m.pop(hint, delay)
  hint.m.nudge(hint)
  hint.m.play(hint.i, [{ opacity: 1 }, { opacity: 0 }], 220, delay + 2 * BEAT)
}

export function showCloudPlay(view: View, river?: CloudRiver) {
  if (!river) return
  fillCloudBar(view, river.progress())
  pointToCloud(view, river, 650)
}

export function rubCloud(view: View, river: CloudRiver, step: CloudStep, x: number, y: number, start: boolean, elapsed: number, next: () => void) {
  if (onHud(view, x, y)) return start ? 0 : RUB_NEAR
  const flat = (name: string) => view.named(name)?.g.querySelector('img') ?? undefined
  if (step === 'last') {
    if (elapsed < LAST_LANDS || !river.pop(x, y, flat(LAST_CLOUD))) return RUB_NEAR
    for (const name of [LAST_CLOUD, '구름 매단 실', '터치 안내']) dismiss(view.named(name))
    fillCloudBar(view, river.progress())
    next()
    return 0
  }
  if (step !== 'cloud') return 0
  const still = !!view.named('대기 바탕')
  const cloud = river.sweep(x, y, still, still ? (n) => flat(`구름 ${n}`) : undefined)
  if (!cloud) {
    if (start) pointToCloud(view, river, 0, [x, y])
    return RUB_NEAR
  }
  dismiss(view.named(`구름 ${cloud}`))
  pointToCloud(view, river, 400)
  fillCloudBar(view, river.progress())
  if (river.cleared() < 1) return RUB_STEP
  next()
  return 0
}
