// 책의 그림: 표지는 이야기의 마지막 장면을, 속 장은 그 장의 장면을 그 무대, 인물, 아이 그림으로 다시 세우고, 인물이 꽉 차게 잘라 한 장으로 만든다.
// 막 완성한 책은 이야기의 장면으로, 책장의 책은 서버가 준 마지막 장으로 만든다. 둘 다 여기서 만들어 같은 책은 똑같이 보인다.
import type { BookPage, ShelfBook } from '../../api/booksClient'
import type { Scene } from '../../api/storyClient'
import { LAYER_BASE } from '../../figma/assets'
import { browserIo, type Dress } from '../../screen-player/images'
import { H, W } from '../../screen-player/motion'
import type { ScreenDef } from '../../screen-player/types'
import { boundsOf, sheet, toBlob } from '../drawing'
import { ART_KEY, DECK, type GuestArt } from './guest'
import { MATE, withLive, type Telling } from './live'
import { stageOf } from './popup'

/** 표지의 그림 칸(px)과, 그보다 크게 만드는 배율 */
const FRAME = { w: 477, h: 395 }
/** 그림(px)에서 장면을 담는 칸: 펼친 책의 두 쪽, "우리가 그렸어요" 장의 오른쪽 쪽, 표지 뒤의 카드. turn은 왼쪽 위를 잡고 시계 방향으로 기운 정도(도) */
const SLOTS: Record<string, Rect & { turn?: number }> = {
  p807abc60ae: { x: 52, y: 54, w: 1176, h: 772 },
  p30cf561ad0: { x: 650, y: 54, w: 578, h: 772 },
  pe703dacf30: { x: 51, y: 101, w: 468, h: 321, turn: -7 },
}
/** 두 쪽에 걸친 그림 위로 보이는 책등의 왼쪽과 너비 */
const SPINE = [638, 4]
const SHARP = 1.25
/** 인물 사이, 인물과 그림 끝의 간격(px, 무대 기준) */
const GAP = 6
const SIDE = 22
/** 인물의 키보다 이만큼 높게 자르고, 발밑에는 높이의 이만큼을 남긴다 */
const HEAD = 1.38
const FEET = 0.07
/** 자르는 너비의 가장 작은 값. 한 명만 있어도 무대가 보인다 */
const NARROW = 400
/** 그림의 여백을 잴 때 줄여서 보는 너비(px) */
const PEEK = 96

/** 무대 위의 그림 한 장 */
type Piece = { key: string; x: number; y: number; w: number; h: number; flip?: boolean; /** 방을 어둡게 덮는다 */ dark?: boolean }
type Person = Piece & { /** 이 조각의 뒤에 선다 */ under?: string; /** 아이 그림 */ mine?: boolean }
export type Shot = { base: string; pieces: Piece[]; people: Person[] }
type Rect = { x: number; y: number; w: number; h: number }

/** 앱에 그림이 있는 주인공 */
const HEROES = ['red_hood', 'pig', 'tortoise']

/** 장면이 끝났을 때의 무대. 아이 그림이나 무대가 없거나 모르는 주인공이면 null이고, 정해진 표지를 쓴다. screen은 장면을 들려주는 화면이다. 속 장(page)은 아이 그림이 없는 장면과, 무대 조각이 없는 마을과 강도 만든다 */
export function shotOf(screen: ScreenDef, scene: Scene, art: string | null, page = false): Shot | null {
  const hero = scene.actors?.find(({ role }) => role === 'hero')
  if (!hero?.asset?.cutout_url && !HEROES.includes(hero?.bundled_key ?? '')) return null
  const [x, y, w, h] = DECK
  // 자리만 쓴다. 그림은 여백을 재서 이 칸에 맞춘다
  const spot: GuestArt = { n: 0, box: [x - w / 2, y - h / 2, w, h] }
  const { layers } = withLive(screen, { scene, page: scene.lines.length - 1, again: false, stars: 0, asks: 0, book: [] }, art ? spot : undefined)
  const back = layers.find(({ n }) => n === '무대 배경')?.k
  const stage = stageOf(back)
  const mate = layers.find(({ n }) => n === MATE)
  if (!back || (!page && !(stage?.one && mate))) return null
  const own = layers.filter(({ n }) => n.startsWith('주인공 / ')).map(({ k, x, y, w, h }) => ({ key: k!, x, y, w, h }))
  const { pieces = [], dark } = stage?.one ?? {}
  return {
    base: back,
    pieces: [...pieces, ...(dark ? [{ key: dark, x: 0, y: 0, w: W, h: H, dark: true }] : [])],
    people: [...(stage?.cast ?? []), ...own, ...(art && mate ? [{ key: art, x: mate.x, y: mate.y, w: mate.w, h: mate.h, mine: true }] : [])],
  }
}

/** 아이 그림을 옆 사람 바로 곁에, 겹치지 않게 세운다. 나머지 인물 사이는 장면 그대로라 안고 있던 둘은 그대로 안고 있다. 인물마다 옆으로 옮길 거리를 돌려준다. 가운데는 그대로다 */
export function gather(boxes: (Rect & { mine?: boolean })[]): number[] {
  const order = boxes.map((box, i) => ({ ...box, i })).sort((a, b) => a.x + a.w / 2 - b.x - b.w / 2)
  const middle = order.reduce((sum, { x, w }) => sum + x + w / 2, 0) / order.length
  let shift = 0
  order.forEach((b, i) => {
    const a = order[i - 1]
    b.x += shift
    if (!a?.mine && !(a && b.mine)) return
    const by = a.x + a.w + GAP - b.x
    b.x += by
    shift += by
  })
  const last = order[order.length - 1]
  const back = middle - (order[0].x + last.x + last.w) / 2
  return boxes.map((box, i) => order.find((one) => one.i === i)!.x + back - box.x)
}

/** 아이 그림과 그 옆 사람. 넘기는 귀퉁이에 아이 그림이 가려지지 않게 옆 사람을 오른쪽에 세우고 마주 보게 한다. 아이 그림이 없으면 모두 */
export function closest(people: Person[]): Person[] {
  const mine = people.find((one) => one.mine)
  if (!mine) return people
  const middle = ({ x, w }: Person) => x + w / 2 - mine.x - mine.w / 2
  const [near] = people.filter((one) => one !== mine).sort((a, b) => Math.abs(middle(a)) - Math.abs(middle(b)))
  if (!near) return [mine]
  return [middle(near) < 0 ? { ...near, x: near.x - middle(near) * 2, flip: !near.flip } : near, mine]
}

/** 인물이 모두 들어가게 무대에서 자를 곳 */
export function frameOf(boxes: Rect[], size = FRAME): Rect {
  const [left, top] = [Math.min(...boxes.map(({ x }) => x)), Math.min(...boxes.map(({ y }) => y))]
  const [right, bottom] = [Math.max(...boxes.map(({ x, w }) => x + w)), Math.max(...boxes.map(({ y, h }) => y + h))]
  const ratio = size.w / size.h
  const w = Math.min(Math.max(right - left + SIDE * 2, (bottom - top) * HEAD * ratio, NARROW), H * ratio, W)
  const h = w / ratio
  const inside = (at: number, size: number, all: number) => Math.max(0, Math.min(all - size, at))
  return { x: inside((left + right - w) / 2, w, W), y: inside(bottom - h * (1 - FEET), h, H), w, h }
}

/** 투명한 여백을 뺀 곳(그림에서의 비율). 아무것도 없으면 만들지 않고 정해진 표지를 쓴다 */
function tight(image: ImageBitmap): Rect {
  const peek = sheet(PEEK, (PEEK * image.height) / image.width)!
  const { width, height } = peek.canvas
  peek.pen.drawImage(image, 0, 0, width, height)
  const box = boundsOf(peek.pen.getImageData(0, 0, width, height).data, width)
  if (!box) throw new Error('그림이 비어 있음')
  const [x, y, w, h] = box
  return { x: x / width, y: y / height, w: w / width, h: h / height }
}

/** 무대를 그려 그림 칸(size)에 맞는 그림 한 장으로 만든다. 연 그림은 만들지 못해도 모두 닫는다 */
export async function paintShot(shot: Shot, open: (key: string) => Promise<ImageBitmap>, size = FRAME): Promise<Blob> {
  const keys = [...new Set([shot.base, ...[...shot.pieces, ...shot.people].map(({ key }) => key)])]
  const images = new Map<string, ImageBitmap>()
  const opened = await Promise.allSettled(keys.map(async (key) => images.set(key, await open(key))))
  try {
    const lost = opened.find(({ status }) => status === 'rejected')
    if (lost) throw (lost as PromiseRejectedResult).reason
    return await toBlob(drawShot(shot, images, size))
  } finally {
    images.forEach((image) => image.close())
  }
}

function drawShot({ base, pieces, people }: Shot, images: ReadonlyMap<string, ImageBitmap>, size: typeof FRAME): HTMLCanvasElement {
  const cast = people.map((one) => {
    const image = images.get(one.key)!
    const seen = tight(image)
    let { x, y, w, h } = one
    if (one.mine) {
      // 보이는 곳이 칸의 바닥에 닿게 맞춘다. 기기에서 오린 것과 서버가 오린 것은 여백이 다르다
      const scale = Math.min(one.w / (seen.w * image.width), one.h / (seen.h * image.height))
      ;[w, h] = [image.width * scale, image.height * scale]
      ;[x, y] = [one.x + one.w / 2 - (seen.x + seen.w / 2) * w, one.y + one.h - (seen.y + seen.h) * h]
    }
    const left = one.flip ? 1 - seen.x - seen.w : seen.x
    return { ...one, x, y, w, h, box: { x: x + left * w, y: y + seen.y * h, w: seen.w * w, h: seen.h * h, mine: one.mine } }
  })
  gather(cast.map(({ box }) => box)).forEach((by, i) => {
    cast[i].x += by
    cast[i].box.x += by
  })
  const frame = frameOf(cast.map(({ box }) => box), size)
  const page = sheet(size.w * SHARP, size.h * SHARP)
  if (!page) throw new Error('캔버스를 쓸 수 없음')
  const { canvas, pen } = page
  const zoom = canvas.width / frame.w
  pen.setTransform(zoom, 0, 0, zoom, -frame.x * zoom, -frame.y * zoom)
  const draw = ({ key, x, y, w, h, flip, dark }: Piece) => {
    pen.save()
    if (dark) pen.globalCompositeOperation = 'multiply'
    pen.translate(flip ? x + w : x, y)
    if (flip) pen.scale(-1, 1)
    pen.drawImage(images.get(key)!, 0, 0, w, h)
    pen.restore()
  }
  draw({ key: base, x: 0, y: 0, w: W, h: H })
  for (const piece of pieces) {
    cast.filter(({ under }) => under === piece.key).forEach(draw)
    draw(piece)
  }
  cast.filter(({ under }) => !under).forEach(draw)
  return canvas
}

const MARK = '~end:'
/** 막 완성한 책의 표지에 마지막 장면을 담는다. 그림이 놓인 표지(withGuest)만 바꾼다 */
export const withEnding = (def: ScreenDef, now: Telling | null, art?: GuestArt): ScreenDef =>
  !art || now?.scene.status !== 'ready' ? def : { ...def, layers: def.layers.map((L) => (L.n === '내 책' && L.k?.includes('~') ? { ...L, k: `${L.k.split('~')[0]}${MARK}${now.scene.id}~${art.n}` } : L)) }

export type BookPicturesOptions = {
  /** 장면을 들려주는 화면 */
  screen: ScreenDef
  /** 지금 이야기의 장면 */
  scene: () => Scene | undefined
  /** 아이 그림을 얹는 곳 (guestArt.ts) */
  dress: Dress
  /** 펼친 책의 그림 이름 → 거기에 담을 장 */
  page: (key: string) => BookPage | undefined
  /** 서버의 책에서 마지막 장을 읽는다 */
  read: (book: ShelfBook, signal: AbortSignal) => Promise<BookPage | undefined>
  /** 책장의 책 한 권의 그림이 다 됐다 */
  ready: (id: string, url: string) => void
  /** 스스로 무대를 정하는 장. 종이 인형극이 쓴다 */
  own?: (scene: Scene) => Shot | undefined
  paint?: typeof paintShot
}

export function createBookPictures({ screen, scene, page, dress, read, ready, own, paint = paintShot }: BookPicturesOptions) {
  const io = browserIo(dress)
  /** 그림 요소로 열면 캔버스에 그릴 때 화면이 멈춘 채 풀린다(6배 느린 CPU에서 1초). 이렇게 열면 뒤에서 풀린다 */
  const open = async (key: string) => {
    const { url, release } = await io.fetch(`${LAYER_BASE}${key.split('~')[0]}.webp`, key)
    try {
      return await createImageBitmap(await (await fetch(url)).blob())
    } finally {
      release()
    }
  }
  const make = (from: Scene, art: string) => {
    const shot = shotOf(screen, from, art)
    return shot && paint(shot, open)
  }
  /** 책이나 카드의 그림 칸에 장면을 담는다 */
  const fill = async (key: string, { scene, drawing }: BookPage, file: Blob) => {
    const [name, n] = key.split('~')
    const { x, y, w, h, turn = 0 } = SLOTS[name.split('-')[0]]
    // 아이 그림을 얹은 책이면 같은 그림을 쓴다
    const shot = own?.(scene) ?? shotOf(screen, scene, drawing && `${ART_KEY}~${Number(n) ? n : `scene:${drawing}`}`, true)
    if (!shot) return file
    // 한 쪽은 좁아서, 새 친구와 그 옆 사람만 담는다
    if (w < h) shot.people = closest(shot.people)
    const images: ImageBitmap[] = []
    try {
      for (const one of [file, await paint(shot, open, { w: w / SHARP, h: h / SHARP })]) images.push(await createImageBitmap(one))
      const [paper, picture] = images
      const { canvas, pen } = sheet(paper.width, paper.height)!
      pen.drawImage(paper, 0, 0)
      pen.translate(x, y)
      pen.rotate((turn * Math.PI) / 180)
      pen.drawImage(picture, 0, 0, w, h)
      if (x < SPINE[0] && x + w > SPINE[0]) {
        pen.fillStyle = 'rgba(0,0,0,.25)'
        pen.fillRect(SPINE[0] - x, 0, SPINE[1], h)
      }
      return await toBlob(canvas)
    } finally {
      images.forEach((image) => image.close())
    }
  }

  const left = new AbortController()
  let books: readonly ShelfBook[] = []
  let busy = false
  /** 책 → 만든 그림의 주소. 장면으로 만들 수 없는 책은 null */
  const done = new Map<string, string | null>()
  /** 이번 목록에서 실패한 책. 목록을 다시 읽으면 다시 해 본다 */
  let failed = new Set<string>()
  /** 책장이 뜨기 전에 한 권씩 만든다 */
  const work = async () => {
    if (busy) return
    busy = true
    for (;;) {
      const book = books.find(({ id, cutout }) => cutout && !done.has(id) && !failed.has(id))
      if (!book || left.signal.aborted) break
      try {
        const end = await read(book, left.signal)
        const blob = end?.drawing && (await make(end.scene, `${ART_KEY}~scene:${end.drawing}`))
        if (left.signal.aborted) break
        if (!books.some(({ id }) => id === book.id)) continue
        const url = blob ? URL.createObjectURL(blob) : null
        done.set(book.id, url)
        if (url) ready(book.id, url)
      } catch {
        failed.add(book.id)
      }
    }
    busy = false
  }

  return {
    /** 책장의 책 목록이 바뀌었다. 없어진 책의 그림은 버린다 */
    set(next: readonly ShelfBook[]) {
      books = next
      failed = new Set()
      for (const [id, url] of done) {
        if (next.some((book) => book.id === id)) continue
        if (url) URL.revokeObjectURL(url)
        done.delete(id)
      }
      void work()
    },
    of: (id: string) => done.get(id) ?? undefined,
    handles: (key: string) => key.includes(MARK) || !!page(key),
    /** 책 속 장의 그림이나, 막 완성한 책의 표지를 만든다. 장면으로 만들지 못하면 정해진 표지에 아이 그림을 얹는다 */
    async dress(key: string, load: () => Promise<Blob>) {
      const leaf = page(key)
      if (leaf) {
        const file = await dress(key, load)
        // 아이 그림을 못 받으면 그림 없이라도 그 장면을 보여 준다
        return fill(key, leaf, file).catch(() => fill(key, { ...leaf, drawing: null }, file)).catch(() => file)
      }
      const [file, mark, n] = key.split('~')
      const now = scene()
      const shot = now && `~${mark}` === `${MARK}${now.id}` ? make(now, `${ART_KEY}~${n}`) : null
      return (await shot?.catch(() => null)) ?? dress(`${file}~${n}`, load)
    },
    dispose() {
      left.abort()
      for (const url of done.values()) if (url) URL.revokeObjectURL(url)
      done.clear()
    },
  }
}
