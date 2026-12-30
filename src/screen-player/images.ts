// 그림을 필요한 만큼만 불러 둔다. 지금 화면과 한 번 누르면 갈 수 있는 화면의 그림만 쥐고 나머지는 놓는다.
// 화면이 바뀌는 순간에 <img>를 새로 만들면 한 박자 늦게 떠서 깜빡인다. 그래서 다 불러진 그림 요소를
// 쓸 만큼 미리 만들어 두었다가 그대로 넣고, 꺼내 쓰면 다시 채운다.

/** 그림 요소를 만드는 방법. 시험에서는 가짜로 바꾼다 */
export type ImageIo<E> = {
  /** 파일을 받아 메모리 안의 주소를 만든다 */
  fetch(fileUrl: string, key: string): Promise<{ url: string; release(): void }>
  /** 그림 요소를 만들고 다 불러질 때까지 기다린다 */
  spawn(url: string): Promise<E>
  /** 기다리지 않고 바로 만든다 (미리 만들어 둔 것이 없을 때) */
  now(url: string): E
}

/** 이 시간(ms) 안에 못 받은 그림은 못 불러온 것으로 보고 화면을 넘긴다 */
const FETCH_TIMEOUT = 9000

const element = (url: string) => {
  const image = new Image()
  image.decoding = 'sync'
  image.alt = ''
  image.draggable = false
  image.src = url
  return image
}

/** 받은 파일을 화면에 쓰기 전에 고칠 수 있다 (완성 책에 아이 그림을 얹을 때) */
export type Dress = (key: string, load: () => Promise<Blob>) => Promise<Blob>

export const browserIo = (dress: Dress = (_, load) => load()): ImageIo<HTMLImageElement> => ({
  async fetch(fileUrl, key) {
    const marker = '~scene:'
    const at = key.indexOf(marker)
    const blob = await dress(key, async () => {
      if (at >= 0) {
        try {
          const response = await fetch(key.slice(at + marker.length), { signal: AbortSignal.timeout(FETCH_TIMEOUT), credentials: 'omit' })
          if (response.ok) {
            const file = await response.blob()
            const bitmap = await createImageBitmap(file)
            bitmap.close()
            return file
          }
        } catch {
          // 만료된 주소나 읽지 못한 그림은 기존 Figma 그림으로 보여 준다.
        }
      }
      const response = await fetch(fileUrl, { signal: AbortSignal.timeout(FETCH_TIMEOUT) })
      if (!response.ok) throw new Error(`그림을 불러오지 못함: ${fileUrl}`)
      return response.blob()
    })
    const url = URL.createObjectURL(blob)
    return { url, release: () => URL.revokeObjectURL(url) }
  },
  spawn: (url) =>
    new Promise((resolve, reject) => {
      const image = element(url)
      image.onerror = () => reject(new Error('그림을 열지 못함'))
      image.onload = () => {
        // 미리 풀어 둔다. 가려진 창에서는 풀기가 멈추므로 기다리지는 않는다
        image.decode().catch(() => {})
        resolve(image)
      }
    }),
  now: element,
})

type Held<E> = {
  source: { url: string; release(): void } | null
  /** 다 불러진, 아직 쓰지 않은 그림 요소 */
  spares: E[]
  /** 한 화면이 이 그림을 가장 많이 쓰는 수 */
  want: number
  making: number
  dropped: boolean
  failed: boolean
  /** 지금까지 부탁한 것이 다 찼을 때 풀리는 기다림 */
  full: Promise<void>
}

const count = (keys: string[]) => {
  const n = new Map<string, number>()
  for (const key of keys) n.set(key, (n.get(key) ?? 0) + 1)
  return n
}

export function createImageCache<E = HTMLImageElement>(base: string, io: ImageIo<E> = browserIo() as unknown as ImageIo<E>) {
  const held = new Map<string, Held<E>>()
  /** "~" 뒤는 파일에 얹을 것이라 파일 이름이 아니다 */
  const fileUrl = (key: string) => `${base}${key.split('~')[0]}.webp`

  /** 모자란 만큼 그림 요소를 더 만든다 */
  const fill = async (entry: Held<E>) => {
    const { source } = entry
    if (!source || entry.dropped || entry.failed) return
    const jobs: Promise<void>[] = []
    while (entry.spares.length + entry.making < entry.want) {
      entry.making++
      jobs.push(
        io.spawn(source.url).then((image) => {
          entry.making--
          if (!entry.dropped) entry.spares.push(image)
        }, () => {
          entry.making--
          entry.failed = true
        }),
      )
    }
    await Promise.all(jobs)
  }
  const refill = (entry: Held<E>) => { entry.full = entry.full.then(() => fill(entry)) }

  const load = (key: string, want: number) => {
    const known = held.get(key)
    if (known) {
      known.want = Math.max(known.want, want)
      refill(known)
      return known.full
    }
    const entry: Held<E> = { source: null, spares: [], want, making: 0, dropped: false, failed: false, full: Promise.resolve() }
    held.set(key, entry)
    entry.full = io.fetch(fileUrl(key), key).then(
      (source) => {
        if (entry.dropped) return source.release()
        entry.source = source
        return fill(entry)
      },
      // 못 불러온 그림이 있어도 화면은 넘어가게 한다. 그때는 파일 주소로 넣는다
      () => { entry.failed = true },
    )
    return entry.full
  }

  const keep = (keys: Iterable<string>) => {
    const wanted = new Set(keys)
    for (const [key, entry] of held) {
      if (wanted.has(key)) continue
      entry.dropped = true
      entry.spares = []
      entry.source?.release()
      held.delete(key)
    }
  }

  return {
    /** 층에 넣을 그림 요소 */
    take(key: string): E {
      const entry = held.get(key)
      const spare = entry?.spares.pop()
      if (entry && spare) {
        refill(entry)
        return spare
      }
      return io.now(entry?.source?.url ?? fileUrl(key))
    },
    /** 그 화면이 쓰는 그림(같은 그림을 여러 번 쓰면 그만큼)이 모두 준비됐는지 */
    ready: (keys: string[], required = false) =>
      [...count(keys)].every(([key, n]) => {
        const entry = held.get(key)
        return !!entry && (entry.failed ? !required : entry.spares.length >= n)
      }),
    /** 그림을 부르고 다 준비될 때까지 기다린다 */
    async ensure(keys: string[]) {
      await Promise.all([...count(keys)].map(([key, n]) => load(key, n)))
    },
    /** 실패한 요청만 비워 다음 준비 때 다시 받는다. 이미 떠난 화면의 그림은 다시 부르지 않는다. */
    async retryFailed(keys: string[]) {
      const failed = [...new Set(keys)].flatMap((key) => {
        const entry = held.get(key)
        return entry?.failed ? [{ key, entry }] : []
      })
      if (!failed.length) return
      await new Promise((resolve) => setTimeout(resolve, 3000))
      for (const { key, entry } of failed) {
        if (held.get(key) !== entry) continue
        entry.dropped = true
        entry.source?.release()
        held.delete(key)
      }
    },
    /** 이 그림들만 쥐고 나머지는 놓는다 */
    keep,
    clear: () => keep([]),
  }
}

export type ImageCache = ReturnType<typeof createImageCache<HTMLImageElement>>
