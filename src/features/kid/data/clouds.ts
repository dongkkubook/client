// 구름 문지르기(SCR-06A·B·C)와 장면 꾸미기(SCR-07A). Figma에는 공룡 이야기 한 벌뿐이라, 고른 동화의 주인공으로 바꾼 화면을 동화마다 만든다.
// 친구를 만진 뒤(SCR-07B)는 따로 화면을 두지 않는다. 만지면 그 자리에서 움직이고 화면은 그대로다.
import { go } from '../../../screen-player/actions'
import preview from '../layers/cloud-preview.webp?inline'
import { SCREEN, TALE_SCREEN, VARIABLE } from '../../../figma/ids'
import { BOARD, DECK } from './guest'
import type { Action, Expr, Flow, Hot, Layer, ScreenDef } from '../../../screen-player/types'

/** 구름을 문지른다 → 마지막 구름을 누른다 → 구름이 걷힌다 → 강을 건넌다 */
export const CLOUD_STEPS = ['cloud', 'last', 'open', 'play'] as const
export type CloudStep = (typeof CLOUD_STEPS)[number]

/** 구름 화면의 배경. 이 그림이 있는 화면을 무대로 바꾼다 */
export const RIVER = 'p8f862a23ec'
export const CLOUD_COVER = 'cloud-cover'
/** 원본을 기다리거나 받지 못한 동안에도 같은 구름이 보이도록 작은 그림을 번들에 넣는다 */
const UNDER = `#fff9ec url("${preview}") center / cover`
export const LAST_CLOUD = '마지막 구름 (누르는 곳)'
/** 마지막 구름이 다 내려올 때까지(ms) */
export const LAST_LANDS = 700
/** 아이가 구름을 걷은 만큼 채우는 막대와, 그 끝을 따라가는 별 */
export const CLOUD_BAR = '구름 놀이 채움'
export const CLOUD_STAR = '구름 놀이 별'

const FIGMA: Record<CloudStep, string> = { cloud: SCREEN.cloud, last: SCREEN.cloudLast, open: SCREEN.cloudOpen, play: SCREEN.cloudPlay }
/** 완성한 책(SCR-08A) */
const BOOK = SCREEN.bookCover
/** Figma에서 구름 앞에 있는, 도움을 떠올리는 화면(SCR-05C). 넣지 않고 바로 구름으로 간다 */
const THINKING = SCREEN.thinking
/** Figma 변수 "고른 동화" (1 빨간 모자, 2 아기돼지, 3 토끼와 거북이) */
const STORY = `$${VARIABLE.tale}`

/**
 * 저절로 넘어가는 때(초). 구름은 다 걷지 않아도, 마지막 구름은 누르지 않아도 넘어가 갇히지 않는다.
 * 강을 건너는 때(play)는 무대가 정하고(screen-player/guide.ts의 leads), 무대를 열지 못했을 때만 8초를 센다.
 * shortcut: 구름의 12초는 그림이 준비되는 시간을 흉내 낸 값이다. 서버가 그림을 만들면 준비됐다는 소식으로 바꾼다
 */
const WAIT: Record<CloudStep, number> = { cloud: 12, last: 8, open: 1.8, play: 8 }

type Rider = Pick<Layer, 'n' | 'k' | 'x' | 'y' | 'w' | 'h' | 'b'>
/** 고른 동화의 순서대로: 질문 화면 id, 새 친구를 타고 앉은 주인공, 강을 건너는 말 */
const STORIES: { question: string; rider: Rider; talk: string; txt: string }[] = [
  { question: TALE_SCREEN.hood.question, rider: { n: '주인공 / 빨간 모자', k: 'story-hood', x: 553.3, y: 198.6, w: 282.2, h: 225.8, b: [614, 212, 160, 206] }, talk: 'ride-hood', txt: '빨간 모자가 새 친구랑 / 강을 건너요!' },
  { question: TALE_SCREEN.pigs.question, rider: { n: '주인공 / 막내 돼지', k: 'story-pig', x: 551.3, y: 195.8, w: 285.9, h: 228.7, b: [614, 212, 160, 206] }, talk: 'ride-pig', txt: '막내 돼지가 새 친구랑 / 강을 건너요!' },
  { question: TALE_SCREEN.turtle.question, rider: { n: '주인공 / 거북이', k: 'story-turtle', x: 557, y: 211.4, w: 266, h: 212.8, b: [578, 254, 224, 164] }, talk: 'ride-turtle', txt: '거북이가 새 친구랑 / 강을 건너요!' },
]

export const cloudOf = (question: string, step: CloudStep) => `${question}-${step}`
/** 구름 화면이면 어느 단계인지. 나가기 확인과 멈춤은 아니다 */
export const cloudStepOf = (id: string) => CLOUD_STEPS.find((step) => STORIES.some(({ question }) => id === cloudOf(question, step)))

/** 구름 화면의 다음 단계. 강을 건너면 책이다 */
export const cloudNext = (id: string) => (id.endsWith('play') ? BOOK : id.replace(/[a-z]+$/, (step) => CLOUD_STEPS[CLOUD_STEPS.indexOf(step as CloudStep) + 1]))

const isScene = (L: Layer) => /^(배경|장면)/.test(L.p ?? '')
/** Figma의 층을 우리 이야기에 맞게 고친다 */
const dress = (L: Layer, step: CloudStep, { rider, talk, txt }: (typeof STORIES)[number]): Layer => {
  if (L.n.startsWith('주인공 / ')) return { ...L, ...rider }
  if (L.n.endsWith('내레이션')) {
    // 다른 이야기 화면처럼 정한 친구가 서서 말한다. 이야기의 새 친구는 아이마다 달라 "파란 고래"라고 하지 않는다
    const said = step === 'play' ? { k: talk, txt } : step === 'open' ? { k: 'cloud-open', txt: '짠! 새 친구가 / 나왔어요!' } : {}
    return { ...L, y: 572, h: 241, ...said }
  }
  if (L.n === LAST_CLOUD) return { ...L, p: '장면', after: LAST_LANDS }
  if (L.p?.includes('진행 별 끝')) return { ...L, n: CLOUD_STAR }
  if (L.k === 'pcd15b1a6b2') return { ...L, n: CLOUD_BAR }
  return isScene(L) ? { ...L, p: L.p!.split('/')[0] } : L
}

export function addClouds(screens: Record<string, ScreenDef>, flow: Flow) {
  // 막대는 다 찬 그림 하나를 쓰고, 걷은 만큼만 보여 준다 (layers/screens/cloudPlay.ts)
  const isBar = (L: Layer) => !!L.p?.includes('구름 놀이 진행')
  const bar = screens[FIGMA.last].layers.filter(isBar)
  for (const story of STORIES) {
    CLOUD_STEPS.forEach((step, i) => {
      const id = cloudOf(story.question, step)
      const next = CLOUD_STEPS[i + 1] ? cloudOf(story.question, CLOUD_STEPS[i + 1]) : BOOK
      const figma = screens[FIGMA[step]]
      const at = figma.layers.findIndex(isBar)
      const layers = figma.layers.flatMap((L, z) => (step === 'cloud' && isBar(L) ? (z === at ? bar : []) : [L]))
      // 무대를 열지 못해 정적 그림을 쓸 때도 강과 구름 사이를 가린다.
      if (step === 'cloud' || step === 'last') {
        const front = layers.findIndex((L) => L.n.startsWith('구름 '))
        layers.splice(front, 0, { ...layers[0], id: CLOUD_COVER, n: '대기 바탕', p: '장면', k: CLOUD_COVER, under: UNDER })
      }
      // 멈춤 커튼이 안내를 덮도록 종이 틀 뒤에 둔다
      if (step === 'play') layers.splice(layers.findIndex((L) => L.n === '종이 틀'), 0, layers.pop()!)
      screens[id] = { ...figma, id, layers: layers.map((L) => dress(L, step, story)) }
      const touch = (name: string, box: number[], a: Action[]): Hot => {
        const L = screens[id].layers.find(({ n }) => n.startsWith(name))!
        return { id: L.id, n: L.n, box, layer: L.id, on: [{ t: { type: 'ON_CLICK' }, a }] }
      }
      const spots: Hot[] = []
      if (step === 'last') spots.push(touch(LAST_CLOUD, [157, 150, 880, 470], go(next)))
      // 새 친구를 먼저 놓아, 겹친 곳은 위에 앉은 주인공이 눌린다
      if (step === 'play') {
        const [x, y, w, h] = story.rider.b!
        const [deckX, deckY, deckW, deckH] = DECK
        spots.push({ ...touch('아이 그림 / ', [310, 381, 470, 247], []), guest: 'whale' }, { ...touch('주인공 / ', [x, y, w, h], []), guest: 'whale' })
        spots.push({ ...touch('아이 그림 / ', [deckX - deckW / 2, deckY - deckH / 2, deckW, deckH], []), n: '아이 그림 / 내가 그린 친구', guest: 'art' }, { ...touch('주인공 / ', [x + BOARD[0], y + BOARD[1], w, h], []), guest: 'art' })
      }
      const buttons = flow.screens[FIGMA[step]].hots.filter((hot) => hot.n === '홈' || hot.n === '멈춤')
      // Figma에는 음악을 켜고 끄는 연결이 없다
      const music = touch('음악', [1038, 26, 120, 120], [{ toggle: 'music' }])
      const wait: Hot = { id, n: '(화면)', self: true, on: [{ t: { type: 'AFTER_DELAY', delay: WAIT[step] }, a: go(next) }] }
      flow.screens[id] = structuredClone({ hots: [wait, ...spots, ...buttons, music] })
    })
  }
  for (const id of Object.values(FIGMA)) {
    delete screens[id]
    delete flow.screens[id]
  }
}

/** "다 했어요!"를 고른 동화의 구름에 잇는다. 말하기는 질문마다 화면이 있고, 그리기는 세 동화가 한 화면을 쓴다. 화면을 모두 만든 뒤에 부른다 */
export function linkClouds(flow: Flow) {
  const [first] = STORIES
  const picks: { c: Expr | null; a: Action[] }[] = STORIES.map(({ question }, i) => ({ c: ['EQUALS', STORY, i + 1], a: go(cloudOf(question, 'cloud')) }))
  const relink = (id: string, actions: Action[]): Action[] =>
    actions.flatMap((a): Action[] => {
      if ('if' in a) return [{ if: a.if.map((branch) => ({ ...branch, a: relink(id, branch.a) })) }]
      if (!('go' in a) || (a.go !== FIGMA.cloud && a.go !== THINKING)) return [a]
      const own = STORIES.find(({ question }) => id.startsWith(question))
      return own ? go(cloudOf(own.question, 'cloud')) : [{ if: [...picks, { c: null, a: go(cloudOf(first.question, 'cloud')) }] }]
    })
  // 말하기 화면들은 누를 곳 하나를 함께 쓰므로 고치지 않고 새로 만든다
  for (const [id, screen] of Object.entries(flow.screens)) screen.hots = screen.hots.map((hot) => ({ ...hot, on: hot.on.map((on) => ({ ...on, a: relink(id, on.a) })) }))
}

/** 정적 대기 화면에는 가림 그림이 늦거나 빠져도 비칠 동화 층을 올리지 않는다. */
export function staticLayers(layers: Layer[]) {
  const cover = layers.findIndex((L) => L.k === CLOUD_COVER)
  return cover < 0 ? layers : layers.slice(cover)
}
