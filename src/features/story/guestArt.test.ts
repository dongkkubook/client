import { afterEach, expect, test, vi } from 'vitest'
import type { Command } from '../../drawing-engine'
import { ART_KEY } from './guest'
import { createGuestArt } from './guestArt'
import * as cutout from '../drawing/cutout'

const line: Command[] = [{ type: 'stroke', pen: 'crayon', color: '#000000', width: 0.02, points: [0.5, 0.5] }]
const file = async () => new Blob(['파일'])
const cut = { image: document.createElement('canvas'), w: 100, h: 100, scale: 3, pad: 10 }
const release = vi.fn()
/** 그림이 다 만들어질 때 부를 것 */
let finish: (() => void)[] = []

const fake = () => {
  vi.spyOn(cutout, 'cutOut').mockReturnValue(cut)
  vi.spyOn(cutout, 'sheet').mockImplementation(() => ({ canvas: document.createElement('canvas'), pen: { drawImage() {} } as unknown as CanvasRenderingContext2D }))
  vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation((done) => { finish.push(() => done(new Blob(['그림']))) })
  let n = 0
  vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: () => `blob:${++n}`, revokeObjectURL: release }))
}
afterEach(() => {
  finish = []
  release.mockClear()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

test('넘겨받은 그림은 장면에서 메모리의 주소로 쓰이고, 다음 이야기에서 빈 도화지면 앞 그림을 버린다', async () => {
  fake()
  const guest = createGuestArt()
  const taking = guest.take(line)
  finish[0]()
  await taking
  const { n } = guest.art()!
  expect([guest.urlOf(`${ART_KEY}~${n}`), guest.urlOf('story-hood')]).toEqual(['blob:1', '/assets/kid/layers/story-hood.webp'])
  expect(await (await guest.dress(`${ART_KEY}~${n}`, file)).text()).toBe('그림')
  await guest.take(null)
  expect(guest.art()).toBeUndefined()
  expect(release).toHaveBeenCalledWith('blob:1')
})

test('그림을 만드는 사이에 또 넘겨받으면 나중 것만 남는다', async () => {
  fake()
  const guest = createGuestArt()
  const both = [guest.take(line), guest.take(line)]
  finish.reverse().forEach((done) => done())
  await Promise.all(both)
  expect(guest.art()!.n).toBe(2)
  expect(release).toHaveBeenCalledTimes(1)
})

test('캔버스를 못 쓰거나 책에 얹지 못해도 멈추지 않고, 고래와 원래 책 그림이 나온다', async () => {
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)
  const broken = createGuestArt()
  await broken.take(line)
  expect(broken.art()).toBeUndefined()

  fake()
  const guest = createGuestArt()
  const taking = guest.take(line)
  finish[0]()
  await taking
  vi.stubGlobal('createImageBitmap', async () => { throw new Error() })
  expect(await (await guest.dress(`book-art-red~${guest.art()!.n}`, file)).text()).toBe('파일')
})

test('서버가 그린 그림은 부를 때 바뀌고, 못 받으면 고래 대신 빈자리가 된다', async () => {
  fake()
  vi.stubGlobal('createImageBitmap', async () => ({ width: 144, height: 94, close() {} }))
  vi.stubGlobal('fetch', async (url: string) => new Response('그림', { status: url.endsWith('ok') ? 200 : 403 }))
  const guest = createGuestArt()
  const get = async (url: string | null) => {
    const asked = guest.paint(url)
    await vi.waitFor(() => expect(finish.length).toBe(1))
    finish.pop()!()
    return asked
  }
  const first = await get('https://s3/ok')
  expect(guest.art()).toBeUndefined()
  first()
  expect(guest.art()).toMatchObject({ n: 1, said: true })
  // 아이가 그린 그림으로 서버에 보내지 않는다
  expect(await guest.png()).toBeNull()
  for (const url of ['https://s3/no', null]) {
    ;(await get(url))()
    expect(guest.art()?.said).toBe(true)
  }
  expect(release).toHaveBeenCalledTimes(2)
})

test('공개 전 취소한 말 그림은 Blob 주소를 만들지 않는다', async () => {
  fake()
  const create = vi.spyOn(URL, 'createObjectURL')
  const guest = createGuestArt()
  const waiting = guest.paint(null)
  await vi.waitFor(() => expect(finish).toHaveLength(1))
  finish.pop()!()
  await waiting
  guest.dispose()
  expect(create).not.toHaveBeenCalled()
})
