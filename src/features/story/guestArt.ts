// 아이가 이야기에서 그린 그림을 강을 건너는 장면과 완성 책에 넘겨준다. 새로고침하거나 새 이야기를 시작하면 앞 그림은 남지 않는다.
import type { Command } from '../../drawing-engine'
import { LAYER_BASE } from '../../figma/assets'
import { ART_KEY, DECK, spotsOf, type GuestArt } from './guest'
import { boundsOf, cutOut, fitIn, sheet, toBlob, type Cutout } from '../drawing'

/** 서버가 오린 그림의 둘레: 크림 테두리 6과 투명 여백 16 */
const EDGE = 22
/** 서버의 그림을 이만큼(ms) 기다린다 */
const LOAD_MS = 6000

/** 장면의 그림은 놓이는 크기의 1.5배로 만든다 */
const PX = 1.5

type Made = GuestArt & { cut: Cutout; flat: Cutout; blob: Blob; url: string }

/** 바탕이 투명한 그림에 크림색 종이 테두리를 두르고, 둘레의 빈 곳을 잘라 낸다 */
function onCream(image: ImageBitmap): Cutout | null {
  const PAPER = 9
  const [w, h] = [image.width + EDGE * 2, image.height + EDGE * 2]
  const page = sheet(w, h)
  if (!page) return null
  const { canvas, pen } = page
  for (let k = 0; k < 28; k++) pen.drawImage(image, EDGE + Math.cos((k / 14) * Math.PI) * PAPER, EDGE + Math.sin((k / 14) * Math.PI) * PAPER)
  pen.globalCompositeOperation = 'source-in'
  pen.fillStyle = '#fff5df'
  pen.fillRect(0, 0, w, h)
  pen.globalCompositeOperation = 'source-over'
  pen.drawImage(image, EDGE, EDGE)
  const box = boundsOf(pen.getImageData(0, 0, w, h).data, w)
  if (!box) return null
  const [x, y, wide, tall] = box
  const cut = sheet(wide + EDGE * 2, tall + EDGE * 2)
  if (!cut) return null
  cut.pen.drawImage(canvas, x, y, wide, tall, EDGE, EDGE, wide, tall)
  return { image: cut.canvas, w: wide, h: tall, scale: 1, pad: EDGE }
}

export function createGuestArt() {
  let made: Made | null = null
  /** 같은 이야기에서 앞에 그린 그림. 숲 이야기는 친구와 찾는 것을 따로 그린다 */
  let kept: Made[] = []
  let turn = 0
  /** AI가 그린 등장인물의 번호. 아이 그림의 번호와 겹치지 않게 뒤에서 센다 */
  let extra = 10_000

  const make = async (commands: Command[], n: number): Promise<Omit<Made, 'url'> | null> => {
    const [cut, flat] = [cutOut(commands), cutOut(commands, 0)]
    return cut && flat && pack(cut, flat, n)
  }
  const pack = async (cut: Cutout, flat: Cutout, n: number): Promise<Omit<Made, 'url'>> => {
    const box = fitIn(cut, DECK)
    const river = sheet(box[2] * PX, box[3] * PX)!
    river.pen.drawImage(cut.image, 0, 0, river.canvas.width, river.canvas.height)
    const blob = await toBlob(river.canvas)
    return { n, box, cut, flat, blob }
  }
  /** 서버가 오려 준 그림. 이미 테두리가 있다 */
  const load = async (url: string): Promise<Cutout> => {
    const response = await fetch(url, { signal: AbortSignal.timeout(LOAD_MS), credentials: 'omit' })
    if (!response.ok) throw new Error('그림을 불러오지 못함')
    const bitmap = await createImageBitmap(await response.blob())
    const { canvas, pen } = sheet(bitmap.width, bitmap.height)!
    pen.drawImage(bitmap, 0, 0)
    bitmap.close()
    return { image: canvas, w: canvas.width - EDGE * 2, h: canvas.height - EDGE * 2, scale: 1, pad: EDGE }
  }
  const drop = () => {
    for (const one of made ? [...kept, made] : kept) URL.revokeObjectURL(one.url)
    made = null
    kept = []
  }

  /** 책 그림 위에 아이 그림을 얹는다 */
  const paste = async (file: string, page: Blob, { cut, flat }: Made) => {
    const bitmap = await createImageBitmap(page)
    const { canvas, pen } = sheet(bitmap.width, bitmap.height)!
    pen.drawImage(bitmap, 0, 0)
    bitmap.close()
    for (const { box, turn: lean = 0, flat: isFlat } of spotsOf(file)) {
      const [x, y, w, h] = box
      const one = isFlat ? flat : cut
      pen.save()
      pen.translate(x, y)
      pen.rotate((lean * Math.PI) / 180)
      pen.drawImage(one.image, ...fitIn(one, [0, 0, w, h], isFlat))
      pen.restore()
    }
    return toBlob(canvas)
  }

  return {
    art: (): GuestArt | undefined => made ?? undefined,
    /** 새 이야기의 그림으로 바꾼다. 그린 것이 없거나(null) 오려 내지 못하면 고래가 나온다. more면 앞의 그림도 남긴다 */
    async take(commands: Command[] | null, more = false) {
      const mine = ++turn
      const packed = commands && (await make(commands, mine).catch(() => null))
      const next = packed && { ...packed, url: URL.createObjectURL(packed.blob) }
      if (mine !== turn) return void (next && URL.revokeObjectURL(next.url))
      if (!more) drop()
      else if (made) kept.push(made)
      made = next
    },
    /** 말로 답한 것을 서버가 그린 그림을 받아 둔다. 돌려준 것을 부르면 바뀐다. 그림이 없거나(null) 못 받으면 투명한 그림이라 아무도 안 보인다 */
    async paint(url: string | null) {
      const cut = await (url ? load(url) : Promise.reject()).catch((): Cutout | null => {
        const empty = sheet(2, 2)
        return empty && { image: empty.canvas, w: 2, h: 2, scale: 1, pad: 0 }
      })
      const next = cut && (await pack(cut, cut, 0).catch(() => null))
      return () => {
        drop()
        made = next && { ...next, url: URL.createObjectURL(next.blob), n: ++turn, said: true }
      }
    },
    /** AI가 그린 등장인물을 크림색 종이로 오려 아이 그림 곁에 둔다. 새 이야기를 시작하면 함께 사라진다 */
    async add(png: Blob): Promise<GuestArt | undefined> {
      const bitmap = await createImageBitmap(png)
      const cut = onCream(bitmap)
      bitmap.close()
      if (!cut) return
      const packed = await pack(cut, cut, ++extra)
      kept.push({ ...packed, url: URL.createObjectURL(packed.blob), said: true })
      return packed
    },
    /** 서버에 보낼 그림. 테두리 없이 그린 그대로다 */
    png: async () => (made && !made.said ? toBlob(made.flat.image, 'image/png') : null),
    /** 무대가 그림을 받아 가는 주소 */
    urlOf: (key: string) => (made && key === `${ART_KEY}~${made.n}` ? made.url : `${LAYER_BASE}${key}.webp`),
    /** 그림 파일을 받을 때 끼어든다. 얹지 못하면 파일 그대로다 */
    async dress(key: string, load: () => Promise<Blob>) {
      const [file, n] = key.split('~')
      const now = [...kept, made].find((one) => one?.n === Number(n))
      if (!now) return load()
      if (file === ART_KEY) return now.blob
      const page = await load()
      return paste(file, page, now).catch(() => page)
    },
    dispose() {
      turn++
      drop()
    },
  }
}
export type GuestArtMaker = ReturnType<typeof createGuestArt>
