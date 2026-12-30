// 장소의 바닥: 모양 그림은 여섯 곳이 함께 쓰고 색만 바꿔 칠한다. place-floor는 색 없는 종이 결, place-floor-cut은 어디가 풀밭(빨강)이고 길(초록)이며 길의 어느 조각(파랑)인지 나눈 그림이다.

/** land는 풀밭의 세 단, way는 길의 테두리·바탕·돌·바느질, front는 무대 앞면에 늘어진 두 단 */
type Colors = { land: string[]; way: string[]; front: string[] }
const COLORS: Record<string, Colors> = {
  forest: { land: ['#4F9A4A', '#5BA653', '#69B35C'], way: ['#3B7F3F', '#C99C68', '#DDBB8C', '#FFF6E2'], front: ['#3B7F3F', '#5BA653'] },
  flower: { land: ['#94CC5E', '#A3D86C', '#B2E27C'], way: ['#6FB24B', '#F0C6A8', '#F8DCC8', '#FFFBF0'], front: ['#6FB24B', '#A3D86C'] },
  village: { land: ['#83B85A', '#90C466', '#9DCE74'], way: ['#8E8A7C', '#D5CDBB', '#EAE4D6', '#FFFDF6'], front: ['#5F9A4A', '#90C466'] },
  beach: { land: ['#EFD4A0', '#F3DDAF', '#F8E6C0'], way: ['#C79A60', '#DDB27C', '#F0D9AE', '#FFFDF6'], front: ['#DDB77C', '#F3DDAF'] },
  snow: { land: ['#E3F0F6', '#F0F7FA', '#FAFDFD'], way: ['#B4D3E2', '#E3CFB2', '#F3E7D3', '#FFFDF6'], front: ['#B9D9E8', '#F3F9FB'] },
  space: { land: ['#C9C0DC', '#D6CDE6', '#E4DEF0'], way: ['#A99BC6', '#E0C9AC', '#F0E0CA', '#FFFDF6'], front: ['#A99BC6', '#D9D1E8'] },
  blank: { land: ['#F1E6CE', '#F7EEDA', '#FCF6E8'], way: ['#CDB68F', '#E4C99E', '#F1E0C0', '#FFFDF6'], front: ['#D9C49C', '#F7EEDA'] },
}
/** 무대 앞면의 골판지와 그 밝은 줄 */
const CARD = '#C99A66'
const CREAM = [0.91 * 255, 0.788 * 255, 0.608 * 255]
/** 그림에서 무대 앞면이 시작하는 높이의 비율 */
const EDGE = (590 - 454) / 380
/** 색을 그대로 두는 종이 결의 밝기 */
const PLAIN = 0.75

/** 값 0~1에 색 여럿을 고르게 늘어놓은 띠 */
const band = (colors: string[], stops = colors.map((_, i) => i / (colors.length - 1))) => {
  const rgb = colors.map((hex) => [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16)))
  return Array.from({ length: 256 }, (_, v) => {
    const to = Math.max(1, stops.findIndex((stop) => v / 255 <= stop))
    const t = (v / 255 - stops[to - 1]) / (stops[to] - stops[to - 1])
    return rgb[to].map((c, i) => rgb[to - 1][i] + (c - rgb[to - 1][i]) * t)
  })
}

/** 종이 결(grain)에 색을 칠한다. 둘 다 한 점이 네 칸(RGBA)이다 */
export function tint(grain: Uint8ClampedArray, cut: Uint8ClampedArray, { land, way, front }: Colors) {
  const [ground, face, path] = [band(land), band([CARD, ...front]), band(way, [0, 0.5, 0.75, 1])]
  const edge = Math.round((grain.length / 4) * EDGE) * 4
  for (let i = 0; i < grain.length; i += 4) {
    const light = grain[i] / 255 / PLAIN
    const on = cut[i + 1] / 255
    const base = (i < edge ? ground : face)[cut[i]]
    const road = path[cut[i + 2]]
    // 앞면에서 아무것도 늘어지지 않은 곳은 골판지다. 밝은 줄은 흰색이 아니라 크림색이 된다
    const near = Math.min(1, cut[i] / 25.5)
    const bare = i < edge ? 0 : (1 - on) * (1 - near * near * (3 - 2 * near))
    const shine = Math.min(1, Math.max(0, (light - 1) / 0.27))
    for (let c = 0; c < 3; c++) {
      const paper = (base[c] + (road[c] - base[c]) * on) * light
      const card = base[c] * Math.min(light, 1) + (CREAM[c] - base[c]) * shine
      grain[i + c] = paper + (card - paper) * bare
    }
  }
}

const FLOOR = 'place-floor'
export const floorOf = (place: string) => `${FLOOR}~${place}`
export const isFloor = (key: string) => key.startsWith(`${FLOOR}~`)

/** 바닥 그림을 받을 때 끼어들어 그 장소의 색으로 칠한다 (screen-player/images.ts) */
export const createFloorArt = (base: string) => ({
  async dress(key: string, load: () => Promise<Blob>) {
    const files = await Promise.all([load(), fetch(`${base}${FLOOR}-cut.webp`).then((file) => file.blob())])
    const [grain, cut] = await Promise.all(files.map(async (file) => {
      const picture = await createImageBitmap(file)
      const canvas = Object.assign(document.createElement('canvas'), { width: picture.width, height: picture.height })
      const pen = canvas.getContext('2d', { willReadFrequently: true })!
      pen.drawImage(picture, 0, 0)
      picture.close()
      return { canvas, pen, image: pen.getImageData(0, 0, canvas.width, canvas.height) }
    }))
    tint(grain.image.data, cut.image.data, COLORS[key.split('~')[1]])
    grain.pen.putImageData(grain.image, 0, 0)
    return new Promise<Blob>((done, fail) => grain.canvas.toBlob((blob) => (blob ? done(blob) : fail(new Error('바닥을 칠하지 못함'))), 'image/webp', 0.92))
  },
})
