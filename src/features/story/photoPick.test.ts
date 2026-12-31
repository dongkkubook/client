import { expect, test } from 'vitest'
import { screenData } from '../../app/screenData'
import { createAskBack } from './askBack'
import { ASKS, TALK_IDS } from './drawTalk'
import { againLines, photoLines, photosFor, photosOf, pickedOf, withPhotos } from './photoPick'
import { talkingOf, turnOf } from './talk'
import type { Scene } from '../../api/storyClient'
import type { Action } from '../../screen-player/types'

const { screens, flow } = screenData
const files = Object.keys(import.meta.glob('/public/assets/kid/layers/*.webp')).map((path) => path.split('/').at(-1))
const ask = (...hints: string[]) => ({ text: '', audio_url: null, recall_cutout_url: null, hints: hints.map((key) => ({ key, keyword: key })) })
/** 옛날 동화 세 편의 질문 열두 개의 힌트 */
const QUESTIONS = [['bicycle', 'turtle'], ['candy_tree', 'rainbow'], ['umbrella', 'shield'], ['key', 'wand'], ['straw', 'leaf'], ['dog', 'bird'], ['sled', 'pony'], ['drum', 'feather'], ['squirrel', 'butterfly'], ['bridge', 'whale'], ['carrot', 'spaceship'], ['balloon', 'branch']]

test.each(QUESTIONS)('힌트가 %s, %s인 질문: 두 말을 모두 아니라고 해도 서로 다른 사진 두 장이 남고, 그림이 모두 있다', (first, second) => {
  const question = ask(first, second)
  const [all, spare] = [photosFor(question), photosFor(question, [first, second])]
  expect(all.map(({ key }) => key)).toEqual([first, second])
  expect(new Set([...all, ...spare].map(({ key }) => key)).size).toBe(4)
  for (const { key } of [...all, ...spare]) expect(files).toContain(`hint-${key}.webp`)
  expect(photosFor(question, [first])[0].key).toBe(second)
})

test('띄어 쓰기가 달라도 같은 말로 보고, 맞는 사진이 두 장이 안 되면 보여 주지 않는다', () => {
  const question = { ...ask(), hints: [{ key: 'key', keyword: '열쇠' }, { key: 'wand', keyword: '마법 지팡이' }] }
  expect(photosFor(question, ['마법지팡이']).map(({ keyword }) => keyword)).toEqual(['열쇠', '깃털'])
  expect([photosFor(ask('map', 'star')), photosFor(ask()), photosFor(null), photosFor(undefined)]).toEqual([[], [], [], []])
})

test('친구의 말은 받침에 맞추고, 질문의 마지막 문장만 높임말로 되풀이한다', () => {
  const lines = (...words: string[]) => photoLines(photosOf('장면'), words.map((keyword) => ({ key: '', keyword })))
  expect([lines('우산', '방패'), lines('사탕 나무', '무지개')].map((one) => one![0])).toEqual(['우산이랑 방패도 있어요!', '사탕 나무랑 무지개도 있어요!'])
  expect([photoLines('장면', []), lines('우산')]).toEqual([undefined, undefined])
  expect(['늑대가 달려오고 있어! 어떤 물건으로 막을까?', '첫째는 얼른 짓고 싶대. 어떤 가벼운 걸로 집을 지을까?', '무엇이 있을까요?', '', '아주아주 길어서 한 줄에 다 들어가지 않는 질문일까?'].map((text) => againLines(text)[1]))
    .toEqual(['어떤 물건으로 막을까요?', '어떤 가벼운 걸로 집을 지을까요?', '무엇이 있을까요?', '말해 봐요!', '말해 봐요!'])
})

test.each(ASKS)('%s의 사진: 누르면 "다 했어요!"가 가던 곳으로, 뒤로는 다시 말하기로 간다', (scene) => {
  const goals = (id: string, name: string) => JSON.stringify(flow.screens[id].hots.find(({ n }) => n === name)!.on.flatMap(({ a }): Action[] => a))
  const photos = photosFor(ask('umbrella', 'shield'))
  for (const [id, names, taps] of [[photosOf(scene), ['장면 카드 왼쪽', '장면 카드 오른쪽'], ['장면 카드 왼쪽', '장면 카드 오른쪽']], [pickedOf(scene), ['장면 카드 왼쪽'], []]] as const) {
    // 다녀오는 동안 그리던 그림을 버리지 않는다
    expect(TALK_IDS).toContain(id)
    expect(flow.screens[id].hots.map(({ n }) => n)).toEqual(['뒤로', '음악', ...taps])
    for (const name of taps) expect(goals(id, name)).toBe(goals(talkingOf(scene), '다 했어요!'))
    expect(goals(id, '뒤로')).toContain(`"${turnOf(scene)}"`)
    const { layers } = withPhotos(screens[id], photos)
    const keys = layers.flatMap((L) => [L, ...(L.parts ?? [])]).flatMap(({ k }) => k ?? [])
    expect(keys.filter((k) => k.startsWith('hint-') && !/photo|rope|clip/.test(k))).toEqual(names.map((_, i) => `hint-${photos[i].key}`))
    for (const k of keys) expect(files).toContain(`${k.split('~')[0]}.webp`)
  }
})

test('못 알아들은 일과 아니라고 한 말은 질문마다 세고, 답을 보내거나 장면이 바뀌면 처음부터 센다', () => {
  const back = createAskBack()
  const scene = (id: string) => ({ id, question: ask('umbrella', 'shield') }) as unknown as Scene
  const [one, two] = [scene('1'), scene('2')]
  back.at(one, false)
  expect([back.again(), back.miss(), back.miss()]).toEqual([false, false, true])
  back.at(one, false)
  expect(back.again()).toBe(true)
  for (const [next, sent] of [[one, true], [two, false]] as const) {
    back.refuse('umbrella')
    expect([back.stuck('umbrella'), back.miss()]).toEqual([false, true])
    back.at(next, sent)
    expect([back.again(), back.refused('umbrella'), back.miss()]).toEqual([false, false, false])
  }
  back.refuse('마법 지팡이')
  back.refuse('shield')
  expect([back.refused('마법지팡이'), back.stuck('shield'), back.stuck('umbrella')]).toEqual([true, true, false])
  expect(back.photos('umbrella').map(({ keyword }) => keyword)).toEqual(['냄비 뚜껑', '베개'])
})
