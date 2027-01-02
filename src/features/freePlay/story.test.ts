import { describe, expect, it } from 'vitest'
import { actors, appendPage, intended, localPlan, question, startBook, treasures, type Book, type Draft } from './story'
import { kinds } from './types'

function nextPage(book: Book, draft: Draft) {
  const prompt = question(book)
  return appendPage(book, prompt, draft, localPlan(book, prompt, draft))
}
function opening() {
  const book = startBook(actors[0], [])
  return nextPage(nextPage(book, { text: '강가' }), { text: '토끼' })
}

describe('자유동화에 아이의 의도를 반영한다', () => {
  it('같은 그림을 다른 동작으로 쓰고 다음 장에서도 꺼낼 수 있다', () => {
    const story = opening()
    const sticker = { name: '날개', src: 'data:image/png;base64,eA==' }
    const jump = nextPage(story, { text: '날개로 점프할래', sticker })
    const fly = nextPage(story, { text: '날개 달고 날아갈래', sticker })
    expect(jump.pages[3].kind).toBe('jump')
    expect(fly.pages[3].kind).toBe('fly')
    expect(treasures(jump)[0].src).toBe(sticker.src)
    expect(nextPage(jump, { text: '날아가', sticker: treasures(jump)[0] }).pages[4].item?.src).toBe(sticker.src)
    expect(intended('날지 말고 점프')).toBe('jump')
  })

  it('거절한 목표를 자동으로 완료하지 않는다', () => {
    const book = opening()
    expect(question(book).line).toContain('강이')
    const page = nextPage(book, { text: '강을 안 건널래. 여기서 쉴래' }).pages[3]
    expect(page.kind).toBeUndefined()
    expect(page.outcome).toBeUndefined()
  })

  it('맡기면 4개 놀이가 중복 없이 이어지고 마지막에 책이 완성된다', () => {
    let book = startBook(actors[0], [])
    for (let n = 0; n < 8; n++) book = nextPage(book, { text: '' })
    expect(book.end).toBe(true)
    expect(book.pages).toHaveLength(9)
    const games = book.pages.flatMap(p => p.kind ? [p.kind] : [])
    expect(games).toHaveLength(4)
    expect(new Set(games).size).toBe(4)
    expect(games.every(k => kinds.includes(k))).toBe(true)
  })

  it('AI가 보낸 다음 사건이 기본 사건보다 우선한다', () => {
    const story = opening()
    const following = appendPage(story, question(story), { text: '점프' }, {
      decision: 'play', kind: 'jump', label: '콩', line: '콩이 튀었어.', after: '친구를 만났어.',
      nextEvent: '콩에서 꼬마 요정이 나왔어!',
    })
    expect(question(following).line).toBe('콩에서 꼬마 요정이 나왔어!')
  })
})
