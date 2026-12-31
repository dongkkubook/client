// 종이에 쓰는 말: 글이 없는 그림(말풍선, 책의 말풍선, 안내 띠) 위에 글자를 얹는다. 글자가 들어갈 자리는 app/play.css에 있다.
import type { Say } from './types'

/** 종이마다 [글자 수, 글자 크기(px)]. 글이 길수록 작게 써서 종이를 넘지 않는다 */
const SIZES: [paper: string, sizes: [number, number][]][] = [
  ['say-bubble', [[24, 32], [40, 28], [72, 24], [Infinity, 20]]],
  ['say-book', [[40, 32], [69, 28], [Infinity, 23]]],
  ['say-strip', [[12, 26], [28, 18], [Infinity, 15]]],
  ['say-tag', [[3, 24], [5, 18], [6, 13], [Infinity, 10.5]]],
  ['swap-stay', [[Infinity, 32]]],
  ['place-sign', [[5, 64], [Infinity, 45]]],
  ['hint-photo', [[4, 54], [6, 46], [Infinity, 34]]],
]
/** 내 친구의 말풍선은 한 줄이라, 띄어쓰기와 부호를 빼고 센다 */
const FRIEND: [number, number][] = [[5, 32], [6, 29.5], [Infinity, 25.5]]
export const sizeOf = (key: string, text: string) => {
  if (key.startsWith('say-friend')) return FRIEND.find(([most]) => text.replace(/[^가-힣]/g, '').length <= most)![1]
  return SIZES.find(([paper]) => key.startsWith(paper))![1].find(([most]) => text.length <= most)![1]
}

/** 팻말에 적는 들은 말의 한 줄 글자 수. 여덟 글자가 넘으면 띄어 쓴 곳에서 두 줄로 나눈다 */
export const wordLine = (word: string) =>
  word.length <= 8 ? word.length : Math.min(word.length, ...[...word.matchAll(/ /g)].map(({ index }) => Math.max(index, word.length - index - 1)))
/** 그 크기. 길수록 줄여 팻말을 넘지 않는다 */
export const wordSize = (word: string) => Math.min(word.length > 8 ? 60 : 126, Math.floor(460 / wordLine(word)))

const add = (tag: string, text: string) => Object.assign(document.createElement(tag), { textContent: text })

/** 이름 말풍선: "야!"까지 한 줄에 쓰면 크게, 이름만 따로 쓰면 작게 쓰고, 길수록 줄인다 */
export const nameSize = (name: string, alone: boolean) => (alone ? (name.length <= 5 ? 58 : name.length <= 7 ? 44 : 38) : name.length <= 4 ? 84 : 68)

/** 대화창의 빨간 이름표에 쓰는 이름. 세 글자까지는 play.css의 크기이고, 길수록 줄여 이름표를 넘지 않는다 */
export const tagSize = (name: string) => (name.length > 3 ? `${Math.floor(82 / name.length)}px` : '')

/** 종이 글자의 색과, 글자마다 기운 정도(도)와 크기. 글자가 더 많으면 처음부터 되풀이한다 */
const LETTER_COLORS = ['#e8604f', '#e9791f']
const LETTER_LEANS = [[-6, 1], [4, 0.93], [-3, 0.98], [6, 0.92]]
/** 그림이 없는 낱말을 색종이 글자로 크게 세운다. 폭(w)과 높이(h) 안에서 가장 크게 쓴다 */
export function paperLetters(text: string, w: number, h: number) {
  const row = Object.assign(document.createElement('div'), { className: 'kid-letters' })
  row.style.fontSize = `${Math.floor(Math.min(h / 1.1, w / text.length))}px`
  row.append(...[...text].map((one, i) => {
    const letter = add('span', one)
    const [turn, scale] = LETTER_LEANS[i % LETTER_LEANS.length]
    Object.assign(letter.style, { color: LETTER_COLORS[i % LETTER_COLORS.length], rotate: `${turn}deg`, scale })
    return letter
  }))
  return row
}

/** 서버의 글은 한 덩어리로 쓴다. 앱의 말은 여러 조각이고, 둘째 조각을 노란 테이프로 강조한다 */
export function writeOn(pic: HTMLElement, key: string, say: string | Say) {
  const { name, lines, at, scale = 1 }: Say = typeof say === 'string' ? { lines: [say] } : say
  const [first, strong, ...rest] = lines
  const paper = document.createElement('div')
  paper.className = `kid-say ${key}`
  const words = add('p', strong ? '' : first)
  if (strong) {
    words.className = at ? 'kid-row' : 'kid-lines'
    if (at) words.style.left = `${at}px`
    const mark = add('mark', strong)
    if (key === 'say-name') {
      words.className = 'kid-name'
      mark.style.fontSize = `${nameSize(strong, !!rest.length)}px`
    }
    const start = add('span', first)
    if (key === 'heard-sign') start.style.fontSize = `${wordSize(first)}px`
    words.append(start, mark, ...rest.map((line) => add('span', line)))
  } else words.style.fontSize = `${sizeOf(key, first) * scale}px`
  const tag = name ? [add('b', name)] : []
  for (const one of tag) one.style.fontSize = tagSize(name!)
  paper.append(pic, ...tag, words)
  return paper
}
