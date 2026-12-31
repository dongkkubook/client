import { expect, test } from 'vitest'
import { screenData } from '../../app/screenData'
import { FOREST, PLACE_ARRIVE, SCREEN, TALE_SCREEN } from '../../figma/ids'
import { DRAW } from '../drawing'
import { withFriend } from '../friends'
import { createForest } from './forest'
import { heardOf } from './heardSign'
import { withLive } from './live'
import { photosOf } from './photoPick'
import { stageOf } from './popup'
import { talkingOf, turnOf } from './talk'

const { screens, flow } = screenData
const files = Object.keys(import.meta.glob('/public/assets/kid/layers/*.webp')).map((path) => path.split('/').at(-1))

/** 덤불 뒤의 친구를 word로 답하고 나온 장면 */
const met = (word: string) => {
  const forest = createForest(() => word, () => undefined)
  forest.entered(PLACE_ARRIVE)
  forest.entered(FOREST.meet)
  forest.entered(heardOf(FOREST.meet))
  forest.entered(FOREST.met)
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
  for (const id of [FOREST.sought, FOREST.slip]) expect(stars(id)).toEqual(['star-on', 'star-on', 'star-off'])
  for (const id of [FOREST.crossed, FOREST.endMore]) expect(stars(id)).toEqual(['star-on', 'star-on', 'star-on'])
  expect([PLACE_ARRIVE, FOREST.meet].map(stars)).toEqual([undefined, undefined])
})

test('뒤로 가서 다시 답하면 새 답으로 바뀌고, 숲에 다시 도착하면 지난 답을 잊는다', () => {
  let word = ''
  const forest = createForest(() => word, () => undefined)
  const said = () => forest.line(FOREST.met)!.text
  const answer = (one: string) => {
    word = one
    forest.entered(FOREST.meet)
    forest.entered(heardOf(FOREST.meet))
    forest.entered(FOREST.met)
  }
  answer('토끼')
  word = ''
  forest.entered(`${FOREST.met}-rest`)
  forest.entered(FOREST.met) // 쉬었다가 돌아온 때
  expect(said()).toBe('덤불 뒤에서 토끼가 나왔어요!')
  answer('곰')
  expect(said()).toBe('덤불 뒤에서 곰이 나왔어요!')
  forest.entered(PLACE_ARRIVE)
  expect(said()).toBe('덤불 뒤에서 새 친구가 나왔어요!')
})

test('묻는 것은 답할 때까지 같은 것이고, 답하면 친구가 나오는 장면으로 간다', () => {
  const forest = createForest(() => undefined, () => undefined)
  expect(forest.asked(FOREST.meet)).toBe(forest.asked(talkingOf(FOREST.meet)))
  expect([forest.asked(PLACE_ARRIVE), forest.asked(FOREST.met)]).toEqual([undefined, undefined])
  expect(flow.screens[talkingOf(FOREST.meet)].hots.find(({ n }) => n === '다 했어요!')!.on[0].a).toMatchObject([{ go: FOREST.met }])
  expect([forest.next(FOREST.meet), forest.answers(FOREST.met), forest.answers(FOREST.metMore)]).toEqual([FOREST.met, true, false])
})

test('숲 장면은 준비된 무대를 쓰고, 홈은 나가기 확인을 먼저 띄우고, 이야기 중에는 멈출 수 있다', () => {
  const go = (id: string, name: string) => JSON.stringify(flow.screens[id].hots.find(({ n }) => n === name)?.on)
  for (const id of Object.values(FOREST)) {
    expect(stageOf(screens[id].layers[0].k)!.one).toBeDefined()
    expect(go(id, '홈')).toContain('leave')
    for (const { k } of screens[id].layers.flatMap((L) => [L, ...(L.parts ?? [])])) if (k) expect(files, k).toContain(`${k.split('~')[0]}.webp`)
  }
  expect(go(FOREST.met, '멈춤')).toBeDefined()
  expect(SCREEN.rest).toBeTruthy()
})

const ART = { n: 7, box: [0, 0, 300, 150] }
/** 묻는 장면에서 그림판으로 간 때 */
const board = (word?: string) => {
  const forest = createForest(() => word, () => ART)
  forest.entered(PLACE_ARRIVE)
  forest.entered(FOREST.meet)
  forest.entered(DRAW.blank)
  forest.entered(DRAW.drawn)
  return forest
}
const friendOf = (forest: ReturnType<typeof createForest>) => forest.dress(screens[FOREST.met]).layers.find((L) => L.n === '같이 온 친구')!

test('그림판의 버튼은 옛날 동화가 아니라 숲으로 이어지고, 별 세 칸과 숲의 물음이 보인다', () => {
  const forest = board()
  const { question } = TALE_SCREEN.hood
  expect([DRAW.drawn, question, turnOf(question)].map((to) => forest.reroute(to, DRAW.drawn, false))).toEqual([DRAW.drawn, FOREST.meet, turnOf(FOREST.meet)])
  expect(forest.naming()).toBe(false)
  const { layers } = withLive(forest.dress(screens[DRAW.drawn]), null)
  expect(layers.find((L) => L.n === '진행 별')!.parts!.filter(({ k }) => k === 'star-off')).toHaveLength(3)
  expect(layers.map((L) => L.n)).not.toContain('이야기 장면 쪽지')
  expect(forest.dress(screens[DRAW.blank]).layers.find((L) => L.n === '안내 띠')!.say).toBe('덤불 뒤에 누가 있을까요?')
  // 옛날 동화에서 온 그림판은 그대로다
  expect(createForest(() => undefined, () => undefined).reroute(question, DRAW.drawn, false)).toBe(question)
  expect(createForest(() => undefined, () => undefined).dress(screens[DRAW.drawn])).toBe(screens[DRAW.drawn])
})

test('다 그리면 누구인지 묻고, 들은 이름과 아이의 그림으로 이어 간다. 못 알아들으면 새 친구다', () => {
  const cloud = `${TALE_SCREEN.hood.question}-cloud`
  for (const [word, said] of [['괴물', '덤불 뒤에서 괴물이 나왔어요!'], [undefined, '덤불 뒤에서 새 친구가 나왔어요!']]) {
    const forest = board(word)
    expect(forest.reroute(cloud, DRAW.drawn, false)).toBe(turnOf(FOREST.meet))
    forest.entered(turnOf(FOREST.meet))
    expect([forest.naming(), forest.line(turnOf(FOREST.meet))!.text]).toEqual([true, '나는 누구일까요? 말해 봐요!'])
    // 그린 친구가 말풍선 안에서 묻고, 말하는 중에는 오른쪽에 선다. 정한 친구의 이름표로 바뀌지 않는다
    const asker = withFriend(forest.dress(screens[turnOf(FOREST.meet)]), { id: '', name: '퐁이', key: 'pung' }).layers
    expect(asker.at(-1)).toMatchObject({ k: 'story-art~7', x: 729.5, y: 791 - 102.5 })
    expect(asker.find((L) => L.n === '안내 친구 내레이션')).toMatchObject({ k: 'say-bubble-mine', say: { name: '?', lines: ['나는 누구일까요?', '말해 봐요!'] } })
    expect(forest.dress(screens[talkingOf(FOREST.meet)]).layers.at(-1)).toMatchObject({ k: 'story-art~7', x: 936 })
    forest.entered(talkingOf(FOREST.meet))
    forest.entered(FOREST.met)
    expect([forest.line(FOREST.met)!.text, forest.naming()]).toEqual([said, false])
    const { k, y, w, h } = friendOf(forest)
    expect([k, ...[y, w, h].map(Math.round)]).toEqual(['story-art~7', 462, 220, 110])
  }
})

test('그리다가 이름을 말했으면 다시 묻지 않고, 그림 없이 다시 답하면 앞의 그림은 나오지 않는다', () => {
  const forest = board('토끼')
  expect(forest.reroute(`${TALE_SCREEN.hood.question}-cloud`, DRAW.drawn, true)).toBe(FOREST.met)
  // 들어가기 전에 그림을 받을 때도 같은 그림이다
  expect(friendOf(forest).k).toBe('story-art~7')
  forest.entered(FOREST.met)
  expect(friendOf(forest).k).toBe('story-art~7')
  forest.entered(FOREST.meet)
  forest.entered(heardOf(FOREST.meet))
  forest.entered(FOREST.met)
  expect(friendOf(forest).k).toMatch(/^cast-rabbit/)
})

test('답이 없으면 15초 뒤 말로 돕고, 또 15초 뒤 사진으로 간다. 나갔다 오면 처음부터 묻는다', () => {
  const forest = createForest(() => undefined, () => undefined)
  const line = () => forest.line(FOREST.meet)
  forest.entered(FOREST.meet)
  expect(line()).toEqual({ text: '덤불 뒤에 누가 있을까요?', next: FOREST.meet, wait: 15000 })
  forest.entered(FOREST.meet)
  expect(line()).toEqual({ text: '토끼일까요? 새일까요?', next: photosOf(FOREST.meet), wait: 15000 })
  forest.entered(`${FOREST.meet}-leave`)
  forest.entered(FOREST.meet)
  expect(line()!.next).toBe(FOREST.meet)
})

/** 친구와 찾는 것을 차례로 답한 이야기. 앞에 *가 붙은 답은 그린 것이다 */
const seeking = (friend: string, goal: string) => {
  let [word, n] = ['', 0]
  const forest = createForest(() => word, () => ({ n, box: [0, 0, 100, 100] }))
  forest.entered(PLACE_ARRIVE)
  for (const [ask, next, said] of [[FOREST.meet, FOREST.met, friend], [FOREST.seek, FOREST.sought, goal]]) {
    word = said.replace('*', '')
    n++
    forest.entered(ask)
    if (said !== word) forest.reroute(`${TALE_SCREEN.hood.question}-cloud`, DRAW.drawn, true)
    forest.entered(said === word ? heardOf(ask) : DRAW.drawn)
    forest.entered(next)
  }
  const { layers } = forest.dress(screens[FOREST.sought])
  const [mate, goalArt] = ['같이 온 친구', '찾는 것'].map((name) => layers.find((L) => L.n === name)!)
  return { forest, said: forest.line(FOREST.sought)!.text, mate, goal: goalArt }
}

test('친구가 찾는 것을 받침에 맞게 말하고 구름 속에 보여 준다. 그림이 없으면 종이 글자다', () => {
  expect([['문어', '별'], ['곰', '사과'], ['', '']].map(([a, b]) => seeking(a, b).said)).toEqual(['문어가 별을 찾고 있대요!', '곰이 사과를 찾고 있대요!', '새 친구가 이것을 찾고 있대요!'])
  expect(seeking('문어', '노란 별').goal.k).toBe('hint-star')
  expect(seeking('문어', '토끼').goal.k).toMatch(/^cast-rabbit/)
  expect(seeking('문어', '아이스크림').goal).toMatchObject({ k: undefined, say: '아이스크림' })
  const { x, y, w, h } = seeking('문어', '별').goal
  expect([x > 740, y > 175, x + w < 1040, y + h < 330]).toEqual([true, true, true, true])
})

test('친구와 찾는 것을 둘 다 그리면 저마다의 그림이 나오고, 엄마를 찾으면 친구의 그림으로 보여 준다', () => {
  const both = seeking('*문어', '*별')
  expect([both.mate.k, both.goal.k]).toEqual(['story-art~1', 'story-art~2'])
  expect(seeking('*문어', '엄마').goal.k).toBe('story-art~1')
  expect(seeking('*문어', '*엄마').goal.k).toBe('story-art~2')
})

test('찾는 것을 물을 때는 친구의 이름으로 묻고, 그림이 있는 물건은 모두 파일이 있다', () => {
  const { forest } = seeking('문어', '별')
  forest.entered(FOREST.seek)
  expect(forest.line(FOREST.seek)!.text).toBe('문어가 무엇을 찾고 있을까요?')
  expect(forest.asked(FOREST.seek)!.question.text).toBe('문어가 무엇을 찾고 있을까요?')
  for (const word of ['별', '선물 상자', '당근', '열쇠', '꽃', '버섯', '우산', '풍선', '자전거', '자동차', '버스', '깃털', '무지개', '나비', '고래', '북', '베개', '방패', '지팡이', '썰매', '돛단배', '조랑말', '나뭇잎', '나뭇가지', '우주선', '열기구', '사다리']) expect(files, word).toContain(`${seeking('문어', word).goal.k}.webp`)
})

/** 세 가지를 모두 답하고 방법의 장면에 들어간 이야기 */
const crossing = (friend: string, goal: string, way: string) => {
  let word = ''
  const forest = createForest(() => word, () => undefined)
  forest.entered(PLACE_ARRIVE)
  for (const [ask, next, said] of [[FOREST.meet, FOREST.met, friend], [FOREST.seek, FOREST.sought, goal], [FOREST.cross, FOREST.crossed, way]]) {
    word = said
    for (const id of [ask, heardOf(ask), next]) forest.entered(id)
  }
  return forest
}
const layersOf = (forest: ReturnType<typeof createForest>, id: string) => forest.dress(screens[id]).layers

test('말풍선을 따라가면 도착부터 집까지 이어지고, 세 답이 뒤의 말에 나온다', () => {
  const forest = crossing('문어', '별', '사다리')
  const said: string[] = []
  for (let id: string | undefined = FOREST.crossed; id; id = forest.line(id)!.next && forest.reroute(forest.line(id)!.next!, id, false)) {
    forest.entered(id)
    said.push(forest.line(id)!.text)
  }
  expect(said).toEqual(['문어가 사다리를 꼭 잡아 줘요!', '사다리를 한 칸씩 올라가요!', '언덕을 넘어서 타박타박 걸어가요!', '별이 어디 숨었을까요? 별을 찾아서 눌러 봐요!', '별이 버섯 뒤에 숨어 있어요!', '버섯 숲에서 별을 찾았어요!', '문어가 빙글빙글 춤을 춰요!', '우리는 집에 잘 돌아왔어요!', '다음에 또 놀러 가요!'])
  const next = (id: string) => forest.line(id)!.next
  expect([FOREST.metMore, FOREST.soughtMore, FOREST.hill, FOREST.climb, FOREST.slip].map(next)).toEqual([FOREST.seek, FOREST.hill, FOREST.climb, FOREST.slip, FOREST.cross])
})

test('한마디로 넘는 방법은 둘째 장면을 건너뛰고, 준비하지 않은 답은 엄청 커진다', () => {
  const rocket = crossing('문어', '별', '로켓')
  expect(rocket.reroute(FOREST.crossedMore, FOREST.crossed, false)).toBe(FOREST.walk)
  const banana = crossing('문어', '별', '바나나')
  expect(banana.line(FOREST.crossed)!.text).toBe('바나나가 엄청 커졌어요!')
  expect(layersOf(banana, FOREST.crossed).find(({ id }) => id === 'cross-thing')).toMatchObject({ say: '바나나' })
  for (const forest of [rocket, banana]) for (const { k } of layersOf(forest, FOREST.crossed)) if (k) expect(files, k).toContain(`${k.split('~')[0]}.webp`)
})

test('친구가 먼저 넘어 볼 때 걷는 친구는 미끄러지고, 나는 친구는 밀리고, 뛰는 친구는 닿지 않는다', () => {
  expect(['문어', '파란 새', '토끼'].map((word) => crossing(word, '별', '사다리').line(FOREST.slip)!.text)).toEqual(['아이쿠, 자꾸 미끄러져요!', '바람이 너무 세요! 아이쿠, 자꾸 밀려나요!', '언덕이 너무 높아요! 폴짝 뛰어도 안 닿아요!'])
})

test('찾은 가족은 누구의 가족인지 말하고, 새의 엄마만 엄마라고 한다', () => {
  const found = (friend: string, goal: string) => crossing(friend, goal, '사다리').line(FOREST.found)!.text
  expect([['문어', '엄마'], ['다람쥐', '동생'], ['새', '아빠'], ['파란 새', '엄마'], ['문어', '토끼 엄마'], ['문어', '별']].map(([a, b]) => found(a, b))).toEqual(['문어 엄마를', '다람쥐 동생을', '아빠를', '엄마를', '토끼 엄마를', '별을'].map((one) => `버섯 숲에서 ${one} 찾았어요!`))
})

test('찾는 것을 물을 때 친구는 두 버튼 옆에 있고, 넘어 볼 때는 콩이가 걱정하고, 다람쥐만 뒤집는다', () => {
  const forest = crossing('다람쥐', '별', '사다리')
  const layers = layersOf(forest, FOREST.seek)
  const [mate, draw] = ['같이 온 친구', '그릴래!'].map((name) => layers.find((L) => L.n === name)!)
  expect(mate.x).toBeGreaterThan(draw.x + draw.w)
  expect(layers.indexOf(mate)).toBeGreaterThan(layers.findIndex((L) => L.n === '어두운 층'))
  const paper = (id: string, key?: string) => withFriend({ ...screens[id], layers: layersOf(forest, id) }, { id: '', name: '콩이', key }).layers.find((L) => L.n === '안내 친구 내레이션')!.k
  expect([paper(FOREST.slip), paper(FOREST.climb), paper(FOREST.slip, 'whale')]).toEqual(['say-bubble-worry', 'say-bubble', 'say-bubble-whale'])
  expect(['다람쥐', '토끼', '문어'].map((one) => !!layersOf(crossing(one, '별', '사다리'), FOREST.climb).find((L) => L.n === '같이 온 친구')!.flip)).toEqual([true, false, false])
})

test('찾던 것은 버섯 뒤에 반쯤 숨고, 누르거나 두 번 조용하면 찾는다. 가족은 큰 버섯 뒤에 크게 숨는다', () => {
  const hide = (friend: string, goal: string) => {
    const forest = crossing(friend, goal, '사다리')
    forest.entered(FOREST.hide)
    const layers = layersOf(forest, FOREST.hide)
    const at = layers.findIndex((L) => L.n === '숨은 것')
    const [first, cream] = [forest.line(FOREST.hide)!, layers.find((L) => L.k === 'stage-mushroom-mid-cream')!]
    expect(layers.indexOf(cream)).toBeGreaterThan(at)
    expect([layers[at].x < cream.x, layers[at].x + layers[at].w > cream.x]).toEqual([true, true])
    forest.entered(FOREST.hide)
    for (const end of ['rest', 'leave']) expect(() => forest.dress(screens[`${FOREST.hide}-${end}`])).not.toThrow()
    return { first, then: forest.line(FOREST.hide)!, hidden: layers[at] }
  }
  const star = hide('문어', '별')
  expect(star.first).toEqual({ text: '별이 어디 숨었을까요? 별을 찾아서 눌러 봐요!', next: FOREST.hide, wait: 15000 })
  expect(star.then).toEqual({ text: '별이 버섯 뒤에 숨어 있어요!', next: FOREST.found, wait: 15000 })
  expect(hide('문어', '아이스크림').hidden).toMatchObject({ say: '아이스크림' })
  const mother = hide('토끼', '엄마')
  expect(mother.first.text).toBe('토끼 엄마가 어디 있을까요? 엄마를 찾아서 눌러 봐요!')
  expect(mother.hidden.h).toBeGreaterThan(star.hidden.h * 2)
  expect(hide('새', '엄마').first.text).toBe('엄마가 어디 있을까요? 엄마를 찾아서 눌러 봐요!')
  const hot = flow.screens[FOREST.hide].hots.find(({ n }) => n === '숨은 것')!
  const [left, top, wide, tall] = hot.box!
  expect(hot.on[0].a).toMatchObject([{ go: FOREST.found }])
  for (const { hidden: { x, y, w, h } } of [star, mother]) expect([x >= left, y >= top, x + w <= left + wide, y + h <= top + tall]).toEqual([true, true, true, true])
})

test('엄마를 찾으면 버섯 숲에서도 집에서도 친구의 그림이 친구보다 크게, 동생이면 작게 나온다', () => {
  const size = (goal: string, scene: string = FOREST.found) => {
    const layers = layersOf(crossing('토끼', goal, '사다리'), scene)
    const [mate, found] = ['같이 온 친구', '찾는 것'].map((name) => layers.find((L) => L.n === name)!)
    expect(found.k).toBe(mate.k)
    return found.h / mate.h
  }
  expect(size('엄마')).toBeGreaterThan(1.2)
  expect(size('동생')).toBeLessThan(0.7)
  for (const goal of ['엄마', '동생']) expect(size(goal, FOREST.endMore)).toBeCloseTo(size(goal))
})

test('어떤 방법으로 넘어도 주인공과 친구가 위쪽의 별과 버튼에 가리지 않는다', () => {
  const tops = withLive(screens[FOREST.crossed], null).layers.filter(({ n }) => ['진행 별', '멈춤', '음악'].includes(n))
  expect(tops).toHaveLength(3)
  for (const way of ['사다리', '밧줄', '열기구', '로켓', '날개', '트램펄린', '우산']) for (const friend of ['문어', '토끼', '거북이']) {
    const riders = layersOf(crossing(friend, '별', way), FOREST.crossedMore).filter(({ id }) => ['cross-hero', 'cross-friend'].includes(id))
    expect(riders).toHaveLength(2)
    for (const L of riders) for (const top of tops) expect(L.x < top.x + top.w && L.x + L.w > top.x && L.y < top.y + top.h - 12, `${way} ${friend} ${top.n} ${[L.x, L.y, L.w, L.h].map(Math.round)} / ${[top.x, top.y, top.w, top.h].map(Math.round)}`).toBe(false)
  }
})

test('길게 답해도 넘는 방법을 찾고, 말풍선에는 줄인 말이 나온다', () => {
  const cross = (heard: string) => {
    const forest = createForest(() => heard, () => undefined, (word) => word.split(' ').at(-1))
    for (const id of [PLACE_ARRIVE, FOREST.cross, heardOf(FOREST.cross), FOREST.crossed]) forest.entered(id)
    return forest.line(FOREST.crossed)!.text
  }
  expect(cross('로켓 타고 날아가기')).toBe('로켓을 타고 슝 날아가요!')
  expect(cross('사다리로')).toBe('새 친구가 사다리를 꼭 잡아 줘요!')
  expect(cross('노란 바나나')).toBe('바나나가 엄청 커졌어요!')
  expect(['TV', '숫자 2', '숫자 3'].map(cross)).toEqual(['TV가 엄청 커졌어요!', '2가 엄청 커졌어요!', '3이 엄청 커졌어요!'])
})

test('종이 글자인 친구가 엄마를 찾으면 구름 속에 친구 이름이 아니라 엄마가 나온다', () => {
  expect(layersOf(crossing('문어', '엄마', '사다리'), FOREST.sought).find((L) => L.n === '찾는 것')).toMatchObject({ say: '엄마' })
})

test('그린 것의 이름은 말로 답하기와 다른 물음이라, 앞에서 아니라고 한 말을 함께 쓰지 않는다', () => {
  const forest = createForest(() => null, () => undefined)
  forest.entered(PLACE_ARRIVE)
  forest.entered(FOREST.meet)
  const asked = forest.asked(FOREST.meet)
  expect(forest.asked(turnOf(FOREST.meet))).toBe(asked)
  forest.entered(DRAW.blank)
  forest.reroute(`${TALE_SCREEN.hood.question}-cloud`, DRAW.drawn, false)
  expect(forest.naming()).toBe(true)
  expect(forest.asked(turnOf(FOREST.meet))).not.toBe(asked)
})
