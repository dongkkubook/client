import { expect, test } from 'vitest'
import { crossLayers, crossLines, wayOf, type Way } from './crossing'

const WAYS: Way[] = ['ladder', 'rope', 'balloon', 'rocket', 'wings', 'trampoline', 'grow']

test('준비한 여섯 가지는 낱말이 더 붙어도 찾고, 그 밖의 답은 커진다', () => {
  expect(['사다리', '밧줄', '줄', '풍선', '열기구', '빨간 로켓', '로켓 타고', '날개', '트램펄린', '줄넘기', '바나나', ''].map(wayOf)).toEqual(
    ['ladder', 'rope', 'rope', 'balloon', 'balloon', 'rocket', 'rocket', 'wings', 'trampoline', 'grow', 'grow', 'grow'])
})

test('말의 조사는 친구와 답에 맞춘다. 사다리만 두 장면이다', () => {
  expect(crossLines('ladder', '사다리', '강아지')).toEqual([['강아지가 사다리를', '꼭 잡아 줘요!'], ['사다리를', '한 칸씩 올라가요!']])
  expect(crossLines('rope', '밧줄', '곰')).toEqual([['곰이 밧줄을', '영차영차 당겨 줘요!']])
  expect(['우산', '바나나'].map((word) => crossLines('grow', word, '곰')[0][0])).toEqual(['우산이', '바나나가'])
})

test('그림이 좁거나 넓어도 주인공과 친구는 무대를 벗어나지 않는다', () => {
  for (const [w, h] of [[160, 189], [600, 100], [80, 600]]) for (const way of WAYS) for (const drawn of [true, way === 'grow']) {
    const thing = drawn ? { k: 'story-art~1', w, h } : undefined
    const layers = crossLayers(way, { hero: { k: 'hero', w, h }, friend: { say: '문어', w, h }, thing })
    const cast = layers.filter(({ id }) => id === 'cross-hero' || id === 'cross-friend')
    expect(cast).toHaveLength(2)
    for (const L of cast) expect([way, L.x >= 0, L.y >= 0, L.x + L.w <= 1194, L.y + L.h <= 834]).toEqual([way, true, true, true, true])
    expect(new Set(layers.map(({ n }) => n)).size).toBe(layers.length)
  }
})

test('아이가 그린 것은 준비한 물건 대신 나오고, 바구니 앞은 겹치지 않는다', () => {
  const cast = { hero: { k: 'hero', w: 160, h: 189 }, friend: { k: 'friend', w: 200, h: 200 } }
  const seen = (thing?: { k: string; w: number; h: number }) => crossLayers('balloon', { ...cast, thing }).map(({ k }) => k)
  expect(seen()).toEqual(['forest-balloon', 'friend', 'hero', 'forest-balloon-front'])
  expect(seen({ k: 'story-art~1', w: 90, h: 90 })).toEqual(['story-art~1', 'friend', 'hero'])
  // 두 장면의 이름이 같아야 이어지고, 몇째인지는 따로 적힌다
  const [first, second] = [0, 1].map((step) => crossLayers('ladder', cast, step))
  expect(first.map(({ n }) => n)).toEqual(second.map(({ n }) => n))
  expect(first.map(({ p }) => p)).not.toEqual(second.map(({ p }) => p))
})
