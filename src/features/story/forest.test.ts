import { expect, test } from 'vitest'
import { screenData } from '../../app/screenData'
import { FOREST, PLACE_ARRIVE, SCREEN } from '../../figma/ids'
import { createForest } from './forest'
import { withLive } from './live'
import { talkingOf } from './talk'

const { screens, flow } = screenData
const files = Object.keys(import.meta.glob('/public/assets/kid/layers/*.webp')).map((path) => path.split('/').at(-1))

/** 덤불 뒤의 친구를 word로 답하고 나온 장면 */
const met = (word: string) => {
  const forest = createForest()
  forest.entered(PLACE_ARRIVE)
  forest.entered(FOREST.meet)
  forest.entered(FOREST.met, word)
  const { layers } = forest.dress(screens[FOREST.met])
  return { said: forest.line(FOREST.met)!.text, friend: layers.find((L) => L.n === '같이 온 친구')!, line: layers.find((L) => L.n === '안내 친구 내레이션')!.txt }
}

test('답한 친구가 받침에 맞는 말과 그림으로 나오고, 그림이 없으면 종이 글자로 선다', () => {
  expect(['토끼', '다람쥐', '곰', ''].map((word) => met(word).said)).toEqual(['덤불 뒤에서 토끼가 나왔어요!', '덤불 뒤에서 다람쥐가 나왔어요!', '덤불 뒤에서 곰이 나왔어요!', '덤불 뒤에서 새 친구가 나왔어요!'])
  expect(met('곰').line).toBe('덤불 뒤에서 / 곰이 나왔어요!')
  for (const word of ['토끼', '새', '강아지', '다람쥐', '거북이', '노란 토끼']) {
    const { k, x, y, w, h } = met(word).friend
    expect(files).toContain(`${k}.webp`)
    expect([x + w / 2, y + h].map(Math.round)).toEqual([822, 572])
  }
  expect(['문어', ''].map((word) => { const { k, say } = met(word).friend; return [k, say] })).toEqual([[undefined, '문어'], [undefined, '새 친구']])
})

test('별은 세 칸이고 친구가 나오면 한 칸이 찬다. 도착과 묻는 장면에는 없다', () => {
  const stars = (id: string) => withLive(screens[id], null).layers.find((L) => L.n === '진행 별')?.parts?.flatMap(({ k }) => (/star-o/.test(k!) ? [k] : []))
  for (const id of [FOREST.met, FOREST.metMore]) expect(stars(id)).toEqual(['star-on', 'star-off', 'star-off'])
  expect([PLACE_ARRIVE, FOREST.meet].map(stars)).toEqual([undefined, undefined])
})

test('뒤로 가서 다시 답하면 새 답으로 바뀌고, 숲에 다시 도착하면 지난 답을 잊는다', () => {
  const forest = createForest()
  const said = () => forest.line(FOREST.met)!.text
  forest.entered(FOREST.met, '토끼')
  forest.entered(FOREST.met) // 쉬었다가 돌아온 때
  expect(said()).toBe('덤불 뒤에서 토끼가 나왔어요!')
  forest.entered(FOREST.met, '곰')
  expect(said()).toBe('덤불 뒤에서 곰이 나왔어요!')
  forest.entered(PLACE_ARRIVE)
  expect(said()).toBe('덤불 뒤에서 새 친구가 나왔어요!')
})

test('묻는 것은 답할 때까지 같은 것이고, 답하면 친구가 나오는 장면으로 간다', () => {
  const forest = createForest()
  expect(forest.asked(FOREST.meet)).toBe(forest.asked(talkingOf(FOREST.meet)))
  expect([forest.asked(PLACE_ARRIVE), forest.asked(FOREST.met)]).toEqual([undefined, undefined])
  expect(flow.screens[talkingOf(FOREST.meet)].hots.find(({ n }) => n === '다 했어요!')!.on[0].a).toMatchObject([{ go: FOREST.met }])
  expect([forest.next(FOREST.meet), forest.answers(FOREST.met), forest.answers(FOREST.metMore)]).toEqual([FOREST.met, true, false])
})

test('숲 장면은 도착한 무대를 그대로 쓰고, 홈은 나가기 확인을 먼저 띄우고, 이야기 중에는 멈출 수 있다', () => {
  const go = (id: string, name: string) => JSON.stringify(flow.screens[id].hots.find(({ n }) => n === name)?.on)
  for (const id of Object.values(FOREST)) {
    expect(screens[id].layers[0]).toEqual(screens[PLACE_ARRIVE].layers[0])
    expect(go(id, '홈')).toContain('leave')
    for (const { k } of screens[id].layers.flatMap((L) => [L, ...(L.parts ?? [])])) if (k) expect(files, k).toContain(`${k.split('~')[0]}.webp`)
  }
  expect(go(FOREST.met, '멈춤')).toBeDefined()
  expect(SCREEN.rest).toBeTruthy()
})
