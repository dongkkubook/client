import { existsSync } from 'node:fs'
import { expect, test } from 'vitest'
import { screenData } from '../../app/screenData'
import { withGuest } from '../story/guest'
import { BOOKS, insideOf } from './books'
import { BOOK_COVER, BOOK_SLOT, demoTale, heroOf, isCorner, isNewOnly, isReading, SHELF, TALE, TALE_ART, withLeaf, withTale } from './bookScreens'
import { readingOf } from '../../figma/pages'
import { imagesOf } from '../../screen-player/cover'
import type { Action } from '../../screen-player/types'

const { screens, flow } = screenData
const [FIRST, SECOND, MINE] = ['685:18773', '685:18808', '685:18842']
const IN_SHELF = '685:18918'
const HOME = '685:17038'
const goes = (a: Action[]) => a.flatMap((one) => ('go' in one ? [one.go] : []))
/** 그 화면에서 이름으로 누르면 가는 곳 */
const tap = (id: string, name: string) => goes(flow.screens[id].hots.filter((h) => h.n === name).flatMap((h) => h.on).flatMap((on) => on.a))
/** 저절로 가는 곳 */
const waits = (id: string) => goes(flow.screens[id].hots.flatMap((h) => h.on).filter((on) => on.t.type === 'AFTER_DELAY').flatMap((on) => on.a))

test('Figma에서 읽히지 않은 연결: 표지는 첫 장으로, 책과 빈자리는 책장에 쏙으로 간다', () => {
  for (const name of ['내 책', '손가락 안내']) expect(tap(BOOK_COVER, name)).toEqual([readingOf(FIRST)])
  for (const name of ['내 책', '책이 들어갈 자리', '손가락 안내']) expect(tap(BOOK_SLOT, name)).toEqual([IN_SHELF])
})

test('늦게 나타나는 손가락 안내가 그 아래의 표지, 귀퉁이, 빈자리를 막지 않는다', () => {
  for (const id of [BOOK_COVER, FIRST, BOOK_SLOT]) expect(flow.screens[id].hots[0].n).toBe('손가락 안내')
})

test('읽어 주는 중에는 귀퉁이가 없고, 다 읽으면 저절로 귀퉁이가 있는 화면이 된다', () => {
  for (const page of [FIRST, SECOND, MINE]) {
    const id = readingOf(page)
    expect(isReading(id)).toBe(true)
    expect(isReading(page)).toBe(false)
    expect(screens[id].layers.some(isCorner)).toBe(false)
    expect(flow.screens[id].hots.some((h) => isCorner(h))).toBe(false)
    expect(waits(id)).toEqual([page])
    // 앞 장으로 돌아오면 귀퉁이가 있는 채로 첫 줄부터 다시 읽는다
    expect(waits(page)).toEqual(page === MINE ? [] : [page])
  }
})

test('읽어 주는 목소리는 보이는 화면마다 눌린다. 첫 장을 읽어 주는 중에도 그렇다', () => {
  for (const id of [FIRST, SECOND, MINE].flatMap((page) => [readingOf(page), page])) {
    const face = screens[id].layers.find((L) => L.n === '읽어 주는 목소리')
    const hot = flow.screens[id].hots.find((h) => h.n === '읽어 주는 목소리')
    expect(hot?.layer, id).toBe(face!.id)
    expect(hot?.on, id).toEqual(flow.screens[FIRST].hots.find((h) => h.n === '읽어 주는 목소리')!.on)
  }
})

test('다음 장은 읽어 주는 중으로, 앞 장은 다 읽은 화면으로 가고, 끝까지 넘기면 책장에 꽂기다', () => {
  expect(tap(FIRST, '다음 장 (귀퉁이)')).toEqual([readingOf(SECOND)])
  // 그린 그림이 없으면 내가 그린 친구 장을 건너뛰고, 책장에서 꺼낸 책이면 책장으로 돌아간다
  expect(tap(SECOND, '다음 장 (귀퉁이)')).toEqual([readingOf(MINE), BOOK_SLOT, SHELF])
  expect(flow.screens[SECOND].hots.filter(({ n }) => n.startsWith('다음 장')).map(({ guest }) => guest)).toEqual(['mine', 'none', 'pulled'])
  expect(tap(MINE, '다음 장 (귀퉁이)')).toEqual([BOOK_SLOT])
  expect(tap(FIRST, '앞 장 (귀퉁이)')).toEqual([])
  expect(tap(SECOND, '앞 장 (귀퉁이)')).toEqual([FIRST])
  expect(tap(MINE, '앞 장 (귀퉁이)')).toEqual([SECOND])
})

test('어느 화면에서든 홈으로 나가고 음악을 끌 수 있다. "또 볼래!"는 첫 장부터다', () => {
  const all = [BOOK_COVER, ...[FIRST, SECOND, MINE].flatMap((page) => [readingOf(page), page]), BOOK_SLOT, IN_SHELF]
  for (const id of all) {
    expect(tap(id, '홈'), id).toEqual([HOME])
    expect(flow.screens[id].hots.find((h) => h.n === '음악')?.on[0].a, id).toEqual([{ toggle: 'music' }])
  }
  expect(tap(IN_SHELF, '또 볼래! 버튼')).toEqual([readingOf(FIRST)])
  // 장면이 둘뿐이라 순서 맞추기로 가는 버튼은 두지 않는다
  expect(screens[IN_SHELF].layers.some((L) => L.n.startsWith('맞춰'))).toBe(false)
  expect(flow.screens[IN_SHELF].hots.find((h) => h.n.startsWith('맞춰'))?.on).toEqual([])
})

test('동화를 고르고 출발하면 그 동화의 주인공이 책에 나온다. 고르지 않았으면 빨간 모자다', () => {
  const PICKED = { hood: '685:19350', pig: '685:17269', turtle: '685:19375' }
  for (const [hero, id] of Object.entries(PICKED)) {
    const set = flow.screens[id].hots.find(({ n }) => n === '가자! 버튼')!.on.flatMap((on) => on.a).find((a) => 'set' in a && a.set === TALE)
    expect(heroOf({ [TALE]: (set as { v: number }).v }), hero).toBe(hero)
  }
  expect(heroOf({ [TALE]: 0 })).toBe('hood')
})

test('책에는 고른 동화의 주인공이 나오고, 공룡 책 그림은 남지 않는다', () => {
  const all = [BOOK_COVER, ...[FIRST, SECOND, MINE].flatMap((page) => [readingOf(page), page]), BOOK_SLOT, IN_SHELF]
  for (const hero of ['hood', 'pig', 'turtle']) {
    const keys = all.flatMap((id) => withTale(screens[id], hero).layers.flatMap((L) => imagesOf(L.k!)))
    for (const art of TALE_ART) expect(keys).toContain(`${art}-${hero}`)
    for (const key of keys) expect(existsSync(`public/assets/kid/layers/${key}.webp`), key).toBe(true)
  }
})

test('주소의 ?tale=은 개발할 때만 읽는다', () => {
  expect([demoTale('?tale=3', true), demoTale('?tale=3', false), demoTale('', true), demoTale('?tale=a', true)]).toEqual([3, 0, 0, 0])
})

test('책장에서 꺼낼 수 있는 책은 지나가는 장의 그림이 모두 있고, 지금 그린 그림을 얹지 않는다', () => {
  const pages = [FIRST, SECOND].flatMap((page) => [readingOf(page), page])
  expect([...pages, readingOf(MINE), BOOK_SLOT].filter(isNewOnly)).toEqual([readingOf(MINE), BOOK_SLOT])
  const heroes = [...new Set(BOOKS)].flatMap((book) => insideOf(book) ?? []).map((tale) => heroOf({ [TALE]: tale }))
  expect(heroes.sort()).toEqual(['dino', 'hood', 'pig', 'turtle'])
  for (const hero of heroes) for (const page of pages) {
    const { layers } = withGuest(withTale(screens[page], hero), { pulled: true })
    for (const { k } of layers) if (k) expect(existsSync(`public/assets/kid/layers/${k}.webp`), k).toBe(true)
    expect(layers.find((L) => L.n === '펼친 책')!.k).toMatch(new RegExp(`-${hero}$`))
  }
})

test('한 장은 그 장면을 담을 그림과 글을 쓰고, 세 쪽까지만 있는 쪽 표시는 뺀다', () => {
  for (const hero of ['dino', 'hood', 'pig', 'turtle']) {
    const { layers } = withLeaf(withTale(screens[SECOND], hero), { at: 4, text: '강을 건너요.', mark: '~page:5' })
    const spread = layers.find((L) => L.n === '펼친 책')!
    expect(spread).toMatchObject({ page: 5, k: `p807abc60ae-${hero}~page:5` })
    expect(existsSync(`public/assets/kid/layers/${spread.k!.split('~')[0]}.webp`)).toBe(true)
    expect(layers.find((L) => L.n === '내레이션 말풍선')).toMatchObject({ k: 'say-book', say: '강을 건너요.' })
    expect(layers.some((L) => L.n === '쪽 표시')).toBe(false)
  }
  // 막 완성한 책은 아이 그림이나 분홍 고래를 얹은 다음에 담는다
  for (const guest of [{ art: { n: 4, box: [0, 0, 1, 1] } }, { pink: true }]) {
    const { layers } = withLeaf(withGuest(withTale(screens[SECOND], 'hood'), guest), { at: 1, text: '글', mark: '~page:2' })
    expect(layers.find((L) => L.n === '펼친 책')!.k).toBe('p807abc60ae-hood~page:2')
  }
  expect(withLeaf(screens[SHELF], { at: 0, text: '글', mark: '' })).toBe(screens[SHELF])
})

test('막 완성한 책은 책장에 꽂히는 표지와 같고, 꽂힌 책은 옆 책과 크기가 같다', () => {
  for (const [hero, tale] of [['hood', 'red'], ['pig', 'pigs'], ['turtle', 'hare']]) for (const id of [BOOK_COVER, BOOK_SLOT, IN_SHELF]) {
    const { layers } = withTale(screens[id], hero)
    const mine = layers.find((L) => L.n === '내 책')!
    expect(mine.k).toBe(`shelf-cover-${tale}`)
    const next = layers.find((L) => L.n === '아기돼지 삼형제 책')
    if (id === IN_SHELF) expect([mine.y, mine.w, mine.h]).toEqual([next!.y, next!.w, next!.h])
  }
})
