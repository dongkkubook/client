import type { Layer, ScreenDef } from '../data/types'
import { H, W } from './motion'

/** 층의 기본 움직임 종류. still 그대로 · top 위에서 내려옴 · button 튕기며 커짐 · char 올라와 흔들림 · fade 이어진 화면에서 나타남 */
export type Kind = 'still' | 'top' | 'button' | 'char' | 'fade'

const full = (L: Layer) => L.w >= W - 4 && L.h >= H - 4

/** 층 이름과 부모 경로로 기본 움직임을 정한다 */
export function kindOf(L: Layer): Kind {
  const path = L.p ?? ''
  if (full(L) || /^배경|종이 틀/.test(path)) return 'still'
  if (/위쪽 (막대|줄)/.test(path)) return 'top'
  if (L.n === '시작') return 'button'
  if (L.n === '안내 친구') return 'char'
  return 'fade'
}

/** 위쪽 막대에서 여러 층으로 나뉜 것(자물쇠와 이름표)이 함께 내려오게 묶는 이름 */
export const topGroup = (L: Layer) => L.p?.match(/위쪽 막대\/[^/]*칸\/[^/]+/)?.[0]

/** 손길에 반응하는 세기: 눌렀을 때와 마우스를 올렸을 때의 크기 */
export type Feel = { press: number; hover: number }

const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v))

/** 비율이 아니라 가장자리가 움직이는 px을 비슷하게 맞춘다. 작은 버튼도 눌린 것이 보이고 큰 것은 출렁이지 않는다 */
export function feelOf(L: Layer): Feel {
  const size = Math.max(L.w, L.h, 1)
  return { press: 1 - clamp(14 / size, 0.03, 0.1), hover: 1 + clamp(10 / size, 0.015, 0.06) }
}

/** 두 화면이 같은 장면인지: 배경(첫 그림)이 같으면 이름이 같은 층을 이어서 바꾼다 */
export const sameScene = (a: ScreenDef, b: ScreenDef) => !!a.layers[0]?.k && a.layers[0].k === b.layers[0]?.k

/** 이름이 같은 층끼리 앞에서부터 하나씩 짝짓는다. 다음 화면의 층마다 이어 쓸 지금 층의 순서(없으면 -1)를 돌려준다 */
export function matchLayers(now: Layer[], next: Layer[]): number[] {
  const used = new Set<number>()
  return next.map((L) => {
    const i = now.findIndex((q, at) => !used.has(at) && q.n === L.n)
    used.add(i)
    return i
  })
}
