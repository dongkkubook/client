import type { Layer, ScreenDef } from './types'
import { H, W } from './motion'

/** 층의 기본 움직임 종류. still 그대로 · top 위에서 내려옴 · button 튕기며 커짐 · char 올라와 흔들림 · hint 늦게 나타나 톡톡 가리킴 · answer 물음 다음에 튕기며 커짐 · choice 튕기며 커진 뒤 가만히 · twinkle 늦게 나타나 반짝임 · bubble 위쪽 막대 다음에 올라옴 · mark 이어진 화면에서만 튕기며 커짐 · fade 이어진 화면에서 나타남 */
export type Kind = 'still' | 'top' | 'button' | 'char' | 'hint' | 'answer' | 'choice' | 'twinkle' | 'bubble' | 'mark' | 'fade'

/** 내 친구의 그림. 통통 튀며 커지고 작아진다 */
export const isFriend = (L: Layer) => /\/친구 그림/.test(`${L.p}/${L.n}`)

const full = (L: Layer) => L.w >= W - 4 && L.h >= H - 4

/** 층 이름과 부모 경로로 기본 움직임을 정한다 */
export function kindOf(L: Layer): Kind {
  const path = L.p ?? ''
  if (L.n === '어두운 층') return 'fade'
  if (full(L) || /^배경|종이 틀/.test(path)) return 'still'
  if (/위쪽 (막대|줄)/.test(path)) return 'top'
  if (L.n === '시작' || /^(가자!|좋아!|다 했어요!|다 그렸어!)/.test(L.n) || (L.n === '내 책' && path.endsWith('가운데 영역'))) return 'button'
  if (/^(고르기 \/|장면 카드) /.test(L.n) || L.n === '큰 마이크' || L.n === '둥근 종이 빛') return 'choice'
  if (/^(초록 고름 테두리|고름 표시|친구의 말풍선|안녕!)|\(귀퉁이\)$/.test(L.n)) return 'mark'
  if (/(볼|그릴|말할|지울|나갈)래!( 버튼)?$/.test(L.n)) return 'answer'
  if (/^(이젤 )?반짝이/.test(L.n)) return 'twinkle'
  if (/내레이션( 말풍선)?$/.test(L.n)) return 'bubble'
  if (L.n === '안내 친구' || L.n === '같이 온 친구' || /^(주인공 \/ |살아난 그림)/.test(L.n)) return 'char'
  if (/^(손가락|문지르기|터치|누르기) 안내/.test(L.n)) return 'hint'
  return 'fade'
}

/** 위쪽 막대에서 여러 층으로 나뉜 것(자물쇠와 이름표)이 함께 내려오게 묶는 이름 */
export const topGroup = (L: Layer) => L.p?.match(/위쪽 막대\/[^/]*칸\/[^/]+/)?.[0]

/** 손길에 반응하는 세기: 눌렀을 때와 마우스를 올렸을 때의 크기, 올렸을 때 들리는 높이와 눌렀을 때 내려가는 깊이(px). 깊이가 음수면 들린다 */
export type Feel = { press: number; hover: number; lift: number; sink: number }

const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v))

/** 비율이 아니라 가장자리가 움직이는 px을 비슷하게 맞춘다. 작은 버튼도 눌린 것이 보이고 큰 것은 출렁이지 않는다 */
export function feelOf(L: Layer): Feel {
  const size = Math.max(L.w, L.h, 1)
  const press = 1 - clamp(14 / size, 0.03, 0.1)
  // 책은 책장에서 꺼내듯 더 높이 들린다. 손가락에는 호버가 없으므로 누르는 동안에도 들린다
  return L.n.startsWith('책 / ') ? { press: 1.045, hover: 1.045, lift: 9, sink: -9 } : { press, hover: 1 + clamp(10 / size, 0.015, 0.06), lift: 3, sink: 3 }
}

/** 한 층에 붙이는 조각(parts). 자리는 줄이지 않은 층의 왼쪽 위부터 재고, size만큼 줄인다 */
export const partOf = (n: string, k: string, [x, y, w, h]: number[], size: number): Layer => ({ n, id: n, k, x: x * size, y: y * size, w: w * size, h: h * size })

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
