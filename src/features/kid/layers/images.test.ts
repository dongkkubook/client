import { expect, test, vi } from 'vitest'
import { browserIo, createImageCache, type ImageIo } from './images'

type Fake = { url: string; ready: boolean }

function setup() {
  const fetched: { fileUrl: string; resolve: () => void; reject: (e: Error) => void; release: ReturnType<typeof vi.fn<() => void>> }[] = []
  const io: ImageIo<Fake> = {
    fetch: (fileUrl) =>
      new Promise((resolve, reject) => {
        const n = fetched.length
        const release = vi.fn<() => void>()
        fetched.push({ fileUrl, resolve: () => resolve({ url: `blob:${n}`, release }), reject, release })
      }),
    spawn: async (url) => ({ url, ready: true }),
    now: (url) => ({ url, ready: false }),
  }
  const cache = createImageCache('/assets/kid/layers/', io)
  /** 밀린 일을 다 끝낸다 */
  const settle = async () => {
    for (let i = 0; i < 10; i++) await Promise.resolve()
  }
  return { cache, fetched, settle }
}

test('그림은 부른 것만 내려받고, 같은 그림은 한 번만 내려받는다', async () => {
  const { cache, fetched } = setup()
  expect(cache.ready(['p1'])).toBe(false)

  const waiting = cache.ensure(['p1', 'p2'])
  cache.ensure(['p1'])
  expect(fetched.map((q) => q.fileUrl)).toEqual(['/assets/kid/layers/p1.webp', '/assets/kid/layers/p2.webp'])

  fetched[0].resolve()
  fetched[1].resolve()
  await waiting
  expect(cache.ready(['p1', 'p2'])).toBe(true)
  expect(cache.ready(['p1', 'p3'])).toBe(false)
})

test('층에는 미리 다 불러 둔 그림 요소를 넣고, 꺼낸 자리는 다시 채운다', async () => {
  const { cache, fetched, settle } = setup()
  const waiting = cache.ensure(['p1'])
  fetched[0].resolve()
  await waiting

  expect(cache.take('p1')).toEqual({ url: 'blob:0', ready: true })
  expect(cache.ready(['p1'])).toBe(false)
  await settle()
  expect(cache.ready(['p1'])).toBe(true)
  expect(cache.take('p1').ready).toBe(true)
})

test('한 화면이 같은 그림을 여러 번 쓰면 그만큼 준비한다', async () => {
  const { cache, fetched } = setup()
  const once = cache.ensure(['cloud', 'bg'])
  fetched[0].resolve()
  fetched[1].resolve()
  await once
  expect(cache.ready(['cloud', 'cloud', 'cloud', 'bg'])).toBe(false)

  await cache.ensure(['cloud', 'cloud', 'cloud', 'bg'])
  expect(cache.ready(['cloud', 'cloud', 'cloud', 'bg'])).toBe(true)
  expect([cache.take('cloud'), cache.take('cloud'), cache.take('cloud')].every((image) => image.ready)).toBe(true)
})

test('준비되지 않은 그림을 꺼내면 바로 만든 것을 준다', async () => {
  const { cache, fetched } = setup()
  expect(cache.take('p1')).toEqual({ url: '/assets/kid/layers/p1.webp', ready: false })

  const waiting = cache.ensure(['p1'])
  fetched[0].resolve()
  await waiting
  cache.take('p1')
  expect(cache.take('p1')).toEqual({ url: 'blob:0', ready: false })
})

test('못 불러온 그림이 있어도 기다림은 끝나고, 그 그림은 파일 주소로 넣는다', async () => {
  const { cache, fetched } = setup()
  const waiting = cache.ensure(['broken'])
  fetched[0].reject(new Error('404'))
  await expect(waiting).resolves.toBeUndefined()
  expect(cache.ready(['broken'])).toBe(true)
  expect(cache.take('broken').url).toBe('/assets/kid/layers/broken.webp')
})

test('쥐고 있을 그림만 남기고 나머지는 놓는다. 오는 중에 놓은 그림은 오자마자 놓는다', async () => {
  const { cache, fetched, settle } = setup()
  cache.ensure(['p1', 'p2', 'p3'])
  fetched[0].resolve()
  fetched[1].resolve()
  await settle()

  cache.keep(['p2', 'p4'])
  expect(fetched[0].release).toHaveBeenCalledOnce()
  expect(fetched[1].release).not.toHaveBeenCalled()
  expect(cache.ready(['p2'])).toBe(true)
  expect(cache.ready(['p1'])).toBe(false)

  fetched[2].resolve()
  await settle()
  expect(fetched[2].release).toHaveBeenCalledOnce()
  expect(cache.ready(['p3'])).toBe(false)

  cache.clear()
  expect(fetched[1].release).toHaveBeenCalledOnce()
})

test('"~"가 붙은 그림은 앞의 파일을 받아 고쳐서 쓰고, 다 못 받으면 파일을 그대로 쓴다', async () => {
  const { cache, fetched } = setup()
  const waiting = cache.ensure(['book-boat~2'])
  expect(fetched[0].fileUrl).toBe('/assets/kid/layers/book-boat.webp')
  fetched[0].reject(new Error())
  await waiting
  expect(cache.take('book-boat~2').url).toBe('/assets/kid/layers/book-boat.webp')

  vi.stubGlobal('fetch', async () => new Response('파일'))
  const made: Blob[] = []
  vi.spyOn(URL, 'createObjectURL').mockImplementation((blob) => `blob:${made.push(blob as Blob)}`)
  await browserIo(async (key, load) => new Blob([key, await (await load()).text()])).fetch('/a.webp', 'a~1')
  expect(await made[0].text()).toBe('a~1파일')
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

test('장면을 여는 필수 그림은 시간 초과 후 다시 받아야 준비된다', async () => {
  vi.useFakeTimers()
  try {
    const { cache, fetched } = setup()
    const keys = ['cloud-open', 'frame']
    const first = cache.ensure(keys)
    fetched[0].reject(new Error('timeout'))
    fetched[1].resolve()
    await first
    expect(cache.ready(keys)).toBe(true)
    expect(cache.ready(keys, true)).toBe(false)
    const retry = cache.retryFailed(keys)
    await vi.advanceTimersByTimeAsync(3000)
    await retry
    const next = cache.ensure(keys)
    expect(fetched).toHaveLength(3)
    expect(fetched[2].fileUrl).toContain('cloud-open.webp')
    expect(cache.ready(keys, true)).toBe(false)
    fetched[2].resolve()
    await next
    expect(cache.ready(keys, true)).toBe(true)
  } finally {
    vi.useRealTimers()
  }
})
