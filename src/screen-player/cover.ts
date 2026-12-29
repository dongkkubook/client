// 책 표지: 책 틀 위에 그림을 놓고 제목을 글자로 쓴다. 틀은 같은 색의 책이 함께 쓴다.
// 이야기 고르기, 내 책장, 책장에 꽂기가 모두 여기서 만들어, 같은 책은 어디서나 똑같이 보인다. 자리는 app/play.css의 .kid-cover에 있다.
import { calm } from './calm'

/** 표지 → [틀의 색, 제목]. 그림은 book-art-<표지>, 틀은 book-body-<색>이다. 책등은 만든 방법을 나타낸다: 초록은 옛날 동화, 노랑은 내 맘대로, 하늘은 같이 만들기 */
const TALES = {
  whale: ['blue', '공룡과 파란 고래'],
  hare: ['purple', '토끼와 거북이'],
  pigs: ['orange', '아기돼지 삼형제'],
  flower: ['yellow', '꽃밭 친구들'],
  red: ['red', '빨간 모자'],
  family: ['sky', '가족 동화책'],
  dragon: ['yellow', '꼬마 용의 크레파스'],
  dino: ['yellow', '공룡과 토끼'],
} as const
export type Tale = keyof typeof TALES
export const titleOf = (tale: Tale) => TALES[tale][1]

/** 표지 한 장. tale이 있으면 정해진 그림이고, 없으면 노란 빈 틀이다 */
export type Cover = {
  tale?: Tale
  title: string
  /** 정해진 그림의 이름 뒤에 붙는 표시 */
  mark?: string
  /** 이야기의 장면으로 만든 그림. 있으면 이것만 쓴다 */
  picture?: string
  /** 그림 칸을 채우는 서버의 그림 */
  scene?: string | null
  /** 아이가 그린 그림. 정해진 그림이 있으면 그 앞에 붙이고, 없으면 칸 가운데에 놓는다 */
  drawing?: string | null
  /** 서버의 그림을 하나도 받지 못했을 때 대신 쓸 표지 */
  spare?: Tale
}
type Pic = (key: string) => HTMLElement

/** 화면 자료(screens.patch.json)에서 표지를 가리키는 키. 그림 파일이 아니라 위의 표지 이름이다 */
const KEY = 'shelf-cover-'
/** ~ 뒤는 그림을 새로 만들 때 쓰는 표시라 그림 파일의 이름 뒤로 옮긴다 (features/story/bookPicture.ts) */
const read = (key: string) => {
  if (!key.startsWith(KEY)) return
  const [tale, ...rest] = key.slice(KEY.length).split('~')
  return { tale: tale as Tale, mark: rest.map((one) => `~${one}`).join('') }
}

/** 표지 한 장에 드는 그림 파일 */
export const coverImages = (tale?: Tale, mark = '') => (tale ? [`book-body-${TALES[tale][0]}`, `book-art-${tale}${mark}`] : ['book-body-yellow'])
/** 층의 그림 키에 드는 그림 파일. 표지가 아니면 그 그림 하나다 */
export const imagesOf = (key: string) => {
  const cover = read(key)
  return cover ? coverImages(cover.tale, cover.mark) : [key]
}

/** 제목 칸에 이 글자 수까지 가장 크게 쓴다. 더 길면 줄이고, 가장 작게 써도 넘치면 말줄임표를 붙인다 */
const FULL = 9
const SMALLEST = 0.62

const remote = (src: string, className: string, lost: () => void) => {
  const image = document.createElement('img')
  image.alt = ''
  image.className = className
  image.draggable = false
  image.referrerPolicy = 'no-referrer'
  image.onerror = () => {
    image.remove()
    lost()
  }
  image.src = src
  return image
}

export function makeCover(pic: Pic, { tale, title, mark, picture, scene, drawing, spare }: Cover): HTMLElement {
  const cover = document.createElement('div')
  cover.className = 'kid-cover'
  const words = document.createElement('p')
  words.textContent = title
  words.style.setProperty('--fit', String(Math.max(SMALLEST, Math.min(1, FULL / title.length))))
  if (picture) {
    // 못 받으면 그림이 없을 때의 표지로 바꾼다
    const lost = () => cover.replaceChildren(...makeCover(pic, { tale, title, mark, scene, drawing, spare }).childNodes)
    cover.append(pic(coverImages(tale)[0]), remote(picture, 'kid-cover-art', lost), words)
    return cover
  }
  const paint = (one?: Tale) => {
    const [body, art] = coverImages(one, mark).map(pic)
    if (art) art.className = 'kid-cover-art'
    return art ? [body, art] : [body]
  }
  const lost = () => { if (!tale && spare && !cover.querySelector('.kid-cover-art, .kid-cover-drawing')) cover.replaceChildren(...paint(spare), words) }
  if (scene && !tale) cover.append(remote(scene, 'kid-cover-art', lost))
  if (drawing) cover.append(remote(drawing, `kid-cover-drawing${tale ? ' kid-cover-guest' : ''}`, lost))
  cover.prepend(...paint(!tale && !cover.childElementCount ? spare : tale))
  cover.append(words)
  return cover
}

/** 놓여 있는 표지에 이야기의 장면으로 만든 그림을 담는다. 다 받은 뒤에 앞 그림 위로 나타나고, 못 받으면 앞 그림 그대로다 */
export function showPicture(cover: HTMLElement, url: string, duration: number) {
  const old = cover.querySelectorAll('.kid-cover-art, .kid-cover-drawing')
  const image = remote(url, 'kid-cover-art', () => {})
  cover.lastElementChild!.before(image)
  const clear = () => old.forEach((one) => one.remove())
  image.onload = () => {
    if (calm) return clear()
    image.animate([{ opacity: 0 }, { opacity: 1 }], { duration, easing: 'ease-out' }).finished.then(clear, clear)
  }
}

/** 층의 그림 키로 만든 표지. 표지가 아니면 undefined */
export const coverOf = (pic: Pic, key: string) => {
  const cover = read(key)
  return cover && makeCover(pic, { ...cover, title: titleOf(cover.tale) })
}
