// 서버의 글을 쓰는 종이: 글이 없는 그림(말풍선, 책의 말풍선, 안내 띠) 위에 글자를 얹는다. 글자가 들어갈 자리는 kid.css에 있다.

/** 종이마다 [글자 수, 글자 크기(px)]. 글이 길수록 작게 써서 종이를 넘지 않는다 */
const SIZES: [paper: string, sizes: [number, number][]][] = [
  ['say-bubble', [[24, 32], [40, 28], [72, 24], [Infinity, 20]]],
  ['say-book', [[40, 32], [69, 28], [Infinity, 23]]],
  ['say-strip', [[12, 26], [28, 18], [Infinity, 15]]],
]
export const sizeOf = (key: string, text: string) => SIZES.find(([paper]) => key.startsWith(paper))![1].find(([most]) => text.length <= most)![1]

export function writeOn(pic: HTMLElement, key: string, text: string) {
  const paper = document.createElement('div')
  paper.className = `kid-say ${key}`
  const words = document.createElement('p')
  words.textContent = text
  words.style.fontSize = `${sizeOf(key, text)}px`
  paper.append(pic, words)
  return paper
}
