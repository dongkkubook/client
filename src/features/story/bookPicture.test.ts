import { afterEach, expect, test, vi } from 'vitest'
import type { ShelfBook } from '../../api/booksClient'
import type { Scene } from '../../api/storyClient'
import { screenData } from '../../app/screenData'
import { createBookPictures, closest, frameOf, gather, paintShot, shotOf, withEnding, type Shot } from './bookPicture'
import { TALES, tellOf } from './live'

const screen = screenData.screens[tellOf(TALES[0].question)]
type Actors = NonNullable<Scene['actors']>
const mine = { role: 'drawn', bundled_key: null, asset: null } as Actors[number]
const ending = (hero: string, prefab_key: string, cast: string[], more: Partial<Scene> = {}): Scene => ({
  id: 'last', scene_no: 12, status: 'ready', question: null, lines: ['하나', '둘'],
  background: { url: null, prefab_key, cast, turns: [] }, actors: [{ role: 'hero', bundled_key: hero, asset: null }, mine], ...more,
})
const names = (shot: Shot | null) => shot?.people.map(({ key }) => key)

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

test('세 동화의 마지막 장면에서 무대와 인물과 아이 그림을 가져온다', () => {
  const hood = shotOf(screen, ending('red_hood', 'grandma_room_open', ['hero_hug', 'grandma_hug', 'drawn']), 'me')
  expect([hood!.base.split('~')[0], names(hood)]).toEqual(['stage-room', ['cast-grandma-hug', 'story-hood-hug', 'me']])
  expect(hood!.people.map(({ mine }) => !!mine)).toEqual([false, false, true])
  const pigs = shotOf(screen, ending('pig', 'pig_hill', ['hero', 'pig_second_left', 'pig_first_left', 'drawn_front']), 'me')
  expect(names(pigs)).toEqual(['cast-pig-second', 'cast-pig-first', 'story-pig', 'me'])
  // 토끼와 거북이는 둘째 줄부터 인물이 바뀐다. 끝났을 때의 모습을 쓴다
  const hare = ending('tortoise', 'race_finish', ['rabbit_sad', 'tortoise_left'])
  hare.background.turns = [{ line: 2, prefab_key: 'race_finish', cast: ['rabbit_touch', 'tortoise_left', 'drawn_goal'] }]
  expect(names(shotOf(screen, hare, 'me'))).toEqual(['cast-rabbit-touch', 'cast-tortoise', 'me'])
})

test('아이 그림이 안 나오거나, 무대나 주인공을 모르면 만들지 않는다', () => {
  const none = (scene: Scene) => expect(shotOf(screen, scene, 'me')).toBeNull()
  none(ending('pig', 'pig_hill', ['hero']))
  none(ending('pig', 'pig_hill', ['hero', 'drawn'], { actors: [{ role: 'hero', bundled_key: 'pig', asset: null }] }))
  none(ending('pig', 'nowhere', ['hero', 'drawn']))
  none(ending('dinosaur', 'forest', []))
})

test('책의 속 장은 아이 그림이 없는 장면과 마을, 강도 만들고, 어두운 방은 어둡게 덮는다', () => {
  const page = (stage: string, cast: string[], art: string | null = null) => shotOf(screen, ending('red_hood', stage, cast), art, true)!
  expect(names(page('village', ['hero', 'mother']))).toEqual(['cast-mother', 'story-hood'])
  const river = page('river', [], 'me')
  expect([river.base.split('~')[0], river.pieces, names(river)]).toEqual(['p8c63801ab7', [], ['story-hood', 'me']])
  expect(page('grandma_room_dark', ['wolf_bed']).pieces.at(-1)).toMatchObject({ key: 'stage-room-dark', dark: true })
  expect(page('grandma_room', ['hero']).pieces.some(({ dark }) => dark)).toBe(false)
  // 좁은 한 쪽에는 아이 그림과 그 옆 사람만 담고, 옆 사람은 오른쪽에서 마주 본다
  const row = [100, 500, 720].map((x, i) => ({ key: `${i}`, x, y: 0, w: 100, h: 100, mine: i === 1 }))
  expect([closest(row).map(({ key }) => key), closest(row.slice(2)).length]).toEqual([['2', '1'], 1])
  expect(closest(row.slice(0, 2))[0]).toMatchObject({ key: '0', x: 900, flip: true })
  // 가로로 넓은 두 쪽에 담아도 무대 밖을 자르지 않는다
  expect(frameOf([{ x: 10, y: 10, w: 1100, h: 800 }], { w: 588, h: 386 })).toMatchObject({ x: 0, w: 1194 })
})

test('멀리 있거나 겹치던 아이 그림은 옆 사람 바로 곁에 서고, 안고 있던 인물은 그대로다. 자른 곳에 모두 들어간다', () => {
  const at = (x: number, w: number, mine = false) => ({ x, y: 400, w, h: 180, mine })
  const boxes = [at(700, 150), at(100, 200, true), at(800, 150)]
  const moved = gather(boxes).map((by, i) => ({ ...boxes[i], x: boxes[i].x + by }))
  const [first, me, second] = moved
  expect([first.x - me.x - me.w, second.x - first.x - first.w]).toEqual([expect.closeTo(6), expect.closeTo(-50)])
  const frame = frameOf(moved)
  expect(frame.w / frame.h).toBeCloseTo(477 / 395)
  for (const { x, y, w, h } of moved) expect([x >= frame.x, y >= frame.y, x + w <= frame.x + frame.w, y + h <= frame.y + frame.h]).toEqual([true, true, true, true])
  const [a, b, c] = [at(300, 200), at(400, 150, true), at(520, 100)].map((box, i, all) => ({ ...box, x: box.x + gather(all)[i] }))
  expect([b.x - a.x - a.w, c.x - b.x - b.w]).toEqual([expect.closeTo(6), expect.closeTo(6)])
  // 무대의 끝에 서 있어도 무대 밖을 자르지 않는다
  const edge = frameOf([{ x: 1100, y: 620, w: 90, h: 200 }])
  expect([edge.x + edge.w <= 1194, edge.y + edge.h <= 834]).toEqual([true, true])
})

test('막 완성한 책의 표지에만, 아이가 그렸고 장면이 끝났을 때 장면을 담는다', () => {
  const layer = (n: string, k: string) => ({ n, id: n, k, x: 0, y: 0, w: 1, h: 1 })
  const def = { id: 'book', code: '', name: '', layers: [layer('내 책', 'shelf-cover-red~3'), layer('토끼와 거북이 책', 'shelf-cover-hare')] }
  const now = { scene: ending('red_hood', 'forest', []), page: 0, again: false, stars: 0, asks: 0, book: [] }
  const art = { n: 3, box: [0, 0, 1, 1] }
  const keys = (...args: [typeof now | null, typeof art?]) => withEnding(def, ...args).layers.map(({ k }) => k)
  expect(keys(now, art)).toEqual(['shelf-cover-red~end:last~3', 'shelf-cover-hare'])
  for (const same of [keys(now), keys(null, art), keys({ ...now, scene: { ...now.scene, status: 'waiting_input' } }, art)]) expect(same).toEqual(['shelf-cover-red~3', 'shelf-cover-hare'])
})

test('그림 한 장을 못 받거나 그리다 멈춰도 연 그림은 모두 닫는다', async () => {
  const shot = shotOf(screen, ending('red_hood', 'grandma_room_open', ['hero_hug', 'grandma_hug', 'drawn']), 'me')!
  const all = new Set([shot.base, ...[...shot.pieces, ...shot.people].map(({ key }) => key)]).size
  const close = vi.fn()
  const image = { width: 10, height: 10, close } as unknown as ImageBitmap
  // 아이 그림이 먼저 실패하고 나머지는 뒤늦게 열린다
  const late = (key: string) => (key === 'me' ? Promise.reject(new Error('끊김')) : new Promise<ImageBitmap>((done) => setTimeout(() => done(image))))
  await expect(paintShot(shot, late)).rejects.toThrow('끊김')
  expect(close).toHaveBeenCalledTimes(all - 1)
  close.mockClear()
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)
  await expect(paintShot(shot, async () => image)).rejects.toThrow()
  expect(close).toHaveBeenCalledTimes(all)
})

const file = async () => new Blob(['파일'])
const book = (id: string, cutout: string | null = 'https://art.example/me.png') => ({ id, cutout }) as ShelfBook
const options = () => ({
  screen, scene: () => ending('red_hood', 'grandma_room_open', ['hero_hug', 'grandma_hug', 'drawn']) as Scene | undefined,
  page: (key: string) => (key.endsWith('~page:last') ? { scene: ending('dinosaur', 'forest', []), drawing: null } : undefined),
  dress: async (key: string) => new Blob([key]),
  read: vi.fn(async () => ({ scene: ending('red_hood', 'forest', []), drawing: 'https://art.example/me.png' })),
  ready: vi.fn(), paint: vi.fn(async () => new Blob(['장면'])),
})
const stubUrl = () => {
  let n = 0
  const revoked = vi.fn()
  vi.stubGlobal('URL', Object.assign(class extends URL {}, { createObjectURL: () => `blob:${++n}`, revokeObjectURL: revoked }))
  return revoked
}

test('막 완성한 책의 그림을 장면으로 만들고, 만들지 못하거나 다른 이야기로 넘어갔으면 정해진 표지에 아이 그림을 얹는다', async () => {
  const given = options()
  const read = async (one = given) => (await createBookPictures(one).dress('book-art-red~end:last~3', file)).text()
  expect(await read()).toBe('장면')
  expect(await read({ ...given, paint: vi.fn(async () => { throw new Error() }) })).toBe('book-art-red~3')
  expect(await read({ ...given, scene: () => ({ ...given.scene()!, id: 'other' }) })).toBe('book-art-red~3')
  expect(await read({ ...given, scene: () => undefined })).toBe('book-art-red~3')
  // 속 장을 만들지 못하면 아이 그림만 얹은 책 그림이다
  const pictures = createBookPictures(given)
  expect(['p807abc60ae-hood~page:last', 'p807abc60ae-hood'].map(pictures.handles)).toEqual([true, false])
  expect(await (await pictures.dress('p807abc60ae-hood~page:last', file)).text()).toBe('p807abc60ae-hood~page:last')
})

test.each([['둘째 그림이 열리지 않으면', 1], ['그리다 멈추면', 2]])('책 속 장을 만들 때 %s 연 그림을 모두 닫는다', async (_, opens) => {
  const close = vi.fn()
  let n = 0
  // 아이 그림을 빼고 한 번 더 해 보므로 두 번 만든다
  vi.stubGlobal('createImageBitmap', async () => {
    if (n++ % 2 >= opens) throw new Error()
    return { width: 10, height: 10, close }
  })
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)
  const given = options()
  await createBookPictures({ ...given, page: (key) => (key.includes('~page:') ? { scene: given.scene()!, drawing: null } : undefined) }).dress('p807abc60ae-hood~page:last', file)
  expect(close).toHaveBeenCalledTimes(opens * 2)
})

test('책장의 책은 한 권씩 한 번만 만들고, 실패한 책은 목록을 다시 읽을 때 다시 하고, 없어진 책의 그림은 버린다', async () => {
  const revoked = stubUrl()
  const given = options()
  given.read.mockRejectedValueOnce(new Error('끊김'))
  const pictures = createBookPictures(given)
  const [a, b, empty] = [book('a'), book('b'), book('c', null)]
  pictures.set([a, b, empty])
  await vi.waitFor(() => expect(given.ready).toHaveBeenCalledExactlyOnceWith('b', 'blob:1'))
  expect([pictures.of('a'), pictures.of('b'), pictures.of('c')]).toEqual([undefined, 'blob:1', undefined])
  pictures.set([a, b, empty])
  await vi.waitFor(() => expect(pictures.of('a')).toBe('blob:2'))
  // 그림이 없는 책은 묻지도 않는다
  expect(given.read).toHaveBeenCalledTimes(3)
  pictures.set([a])
  expect([revoked.mock.calls, pictures.of('b')]).toEqual([[['blob:1']], undefined])
  pictures.dispose()
  expect(revoked).toHaveBeenLastCalledWith('blob:2')
})
