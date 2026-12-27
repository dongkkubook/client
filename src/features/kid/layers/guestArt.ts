// 아이가 이야기에서 그린 그림을 강을 건너는 장면과 완성 책에 넘겨준다. 새로고침하거나 새 이야기를 시작하면 앞 그림은 남지 않는다.
import type { Command } from '../../../drawing-engine'
import { LAYER_BASE } from '../data'
import { ART_KEY, DECK, spotsOf, type GuestArt } from '../data/guest'
import { cutOut, fitIn, sheet, type Cutout } from './cutout'

/** 장면의 그림은 놓이는 크기의 1.5배로 만든다 */
const PX = 1.5

const toBlob = (canvas: HTMLCanvasElement, type = 'image/webp') => new Promise<Blob>((done, fail) => canvas.toBlob((blob) => (blob ? done(blob) : fail(new Error('그림을 만들지 못함'))), type, 0.92))

type Made = GuestArt & { cut: Cutout; flat: Cutout; blob: Blob; url: string }

export function createGuestArt() {
  let made: Made | null = null
  let turn = 0

  const make = async (commands: Command[], n: number): Promise<Made | null> => {
    const [cut, flat] = [cutOut(commands), cutOut(commands, 0)]
    if (!cut || !flat) return null
    const box = fitIn(cut, DECK)
    const river = sheet(box[2] * PX, box[3] * PX)!
    river.pen.drawImage(cut.image, 0, 0, river.canvas.width, river.canvas.height)
    const blob = await toBlob(river.canvas)
    return { n, box, cut, flat, blob, url: URL.createObjectURL(blob) }
  }
  const drop = () => {
    if (made) URL.revokeObjectURL(made.url)
    made = null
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
    /** 새 이야기의 그림으로 바꾼다. 그린 것이 없거나(null) 오려 내지 못하면 고래가 나온다 */
    async take(commands: Command[] | null) {
      const mine = ++turn
      const next = commands && (await make(commands, mine).catch(() => null))
      if (mine !== turn) return void (next && URL.revokeObjectURL(next.url))
      drop()
      made = next
    },
    /** 서버에 보낼 그림. 테두리 없이 그린 그대로다 */
    png: async () => made && toBlob(made.flat.image, 'image/png'),
    /** 무대가 그림을 받아 가는 주소 */
    urlOf: (key: string) => (made && key === `${ART_KEY}~${made.n}` ? made.url : `${LAYER_BASE}${key}.webp`),
    /** 그림 파일을 받을 때 끼어든다. 얹지 못하면 파일 그대로다 */
    async dress(key: string, load: () => Promise<Blob>) {
      const [file, n] = key.split('~')
      if (!n || made?.n !== Number(n)) return load()
      const now = made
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
