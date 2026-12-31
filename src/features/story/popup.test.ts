import { existsSync } from 'node:fs'
import { expect, test } from 'vitest'
import { screenData } from '../../app/screenData'
import type { Scene } from '../../api/storyClient'
import { TALE_SCREEN } from '../../figma/ids'
import { CAST } from './cast'
import type { GuestArt } from './guest'
import { askOf, MATE, NOTES, tellOf, withLive } from './live'
import { heroIn, placeOf, popupImages, stageKey, STAGES } from './popup'

const scene = (part: Partial<Scene> = {}): Scene => ({
  id: 'scene', scene_no: 7, status: 'ready', question: null, lines: ['하나', '둘', '셋'],
  background: { url: null, prefab_key: 'grandma_house', cast: ['wolf_run'], turns: [{ line: 3, prefab_key: 'grandma_room', cast: ['hero', 'wolf_wardrobe'] }] }, ...part,
})

test('적어 둔 줄부터 배경과 인물이 바뀌고, 묻는 동안에는 그대로다', () => {
  const [before, after] = [{ stage: 'grandma_house', cast: ['wolf_run'] }, { stage: 'grandma_room', cast: ['hero', 'wolf_wardrobe'] }]
  expect([0, 1, 2, 3].map((page) => placeOf(scene(), page))).toEqual([before, before, after, after])
  expect(placeOf(scene({ status: 'waiting_input' }), 3)).toEqual(before)
  expect(placeOf(scene({ background: { url: null, prefab_key: 'forest' } as Scene['background'] }), 0)).toEqual({ stage: 'forest', cast: [] })
})

test('인물을 적지 않으면 주인공이 나오고, 적었는데 주인공이 없으면 안 나온다', () => {
  const hero = (...cast: string[]) => heroIn({ stage: '', cast })
  expect([hero(), hero('hero', 'mother'), hero('wolf_run')]).toEqual([{}, {}, null])
  expect(hero('hero_surprised', 'wolf_dash')?.art).toBe('surprised')
})

const shown = (id: string, cast: string[], prefab_key: string, art?: GuestArt) => {
  const now = scene({ background: { url: null, prefab_key, cast, turns: [] } })
  const { layers } = withLive(screenData.screens[id], { scene: now, page: 0, again: false, stars: 0, asks: 0, book: [] }, art)
  return (name: string) => layers.find((L) => L.n.startsWith(name))
}

test('주인공은 무대가 정한 자리에 서고, 아이의 그림은 적어 둔 자리에 나온다', () => {
  const art = { n: 1, box: [0, 0, 100, 100] } as unknown as GuestArt
  const tell = tellOf(TALE_SCREEN.pigs.question)
  const [field, hill] = ['pig_field', 'pig_hill'].map((place) => shown(tell, ['hero', 'drawn_front'], place, art))
  const step = STAGES.pig_hill.hero[0] - STAGES.pig_field.hero[0]
  expect(hill('주인공 / ')!.x - field('주인공 / ')!.x).toBeCloseTo(step)
  // 자리를 따로 적은 그림은 주인공을 따라가지 않는다
  expect(hill(MATE)).toEqual(field(MATE))
  const alone = shown(tell, ['wolf_away'], 'pig_hill', art)
  expect([alone('주인공 / '), alone('그림자'), alone(MATE)]).toEqual([undefined, undefined, undefined])
})

test('묻는 화면에도 새 주인공이 서 있다', () => {
  for (const [{ question }, k] of [[TALE_SCREEN.hood, 'story-hood'], [TALE_SCREEN.pigs, 'story-pig'], [TALE_SCREEN.turtle, 'story-turtle']] as const) {
    expect(shown(askOf(question), [], 'forest')('주인공 / ')!.k).toBe(k)
  }
})

test('모르는 배경은 첫 장면의 마을로 두고, 인물이 있으면 이름만 가른다', () => {
  expect(stageKey('town', { stage: 'village', cast: [] })).toBe('town')
  expect(stageKey('town', { stage: 'village', cast: ['hero', 'mother'] })).toBe('town~village+mother')
})

test('무대와 인물과 쪽지의 그림이 다 있다', () => {
  const keys = Object.keys(STAGES).flatMap((stage) => {
    const k = stageKey('', { stage, cast: Object.keys(CAST) })!
    return [k, ...popupImages([{ n: '무대 배경', k }])]
  })
  const notes = Object.entries(NOTES).flatMap(([k, one]) => Object.values(one).map((name) => `${k}-${name}`))
  const missing = [...keys, ...notes, 'story-hood-surprised', 'story-hood-hug'].filter((key) => !existsSync(`public/assets/kid/layers/${key.replace(/~.*/, '')}.webp`))
  expect(missing).toEqual([])
})

test('문과 옷장은 닫힌 것과 열린 것 가운데 하나만 선다', () => {
  const has = (name: string, piece: string) => STAGES[name].pieces.some((p) => p.key === piece)
  expect([has('grandma_house', 'stage-house-house'), has('grandma_house', 'stage-house-house-open')]).toEqual([true, false])
  expect([has('grandma_room_open', 'stage-room-wardrobe'), has('grandma_room_open', 'stage-room-wardrobe-open')]).toEqual([false, true])
})
