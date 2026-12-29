import { CLOUD_STEPS } from '../minigames/clouds'
import { existsSync } from 'node:fs'
import { expect, test } from 'vitest'
import { screenData } from '../../app/screenData'
import { imagesOf } from '../../screen-player/cover'
import { cloudOf } from './cloudScreens'
import { isFor, SPOTS, withGuest, type Guest } from './guest'
import { withTale } from '../shelf/bookScreens'

const { screens, flow } = screenData
const ART: Guest = { art: { n: 3, box: [190, 230, 300, 320] } }
const RIVERS = ['685:20009', '1054:17440', '1054:18026'].flatMap((question) => CLOUD_STEPS.map((step) => cloudOf(question, step)))
const BOOKS = ['685:18700', '685:18741', '685:18773', '685:18808', '685:18842', '685:18876', '685:18918']

test.each<[string, Guest]>([['아이 그림', ART], ['파란 고래', {}], ['분홍 고래', { pink: true }]])('새 친구가 %s일 때 세 동화의 강과 책에 쓰는 그림 파일이 모두 있다', (_, guest) => {
  for (const hero of ['hood', 'pig', 'turtle']) {
    const keys = [...RIVERS, ...BOOKS].flatMap((id) => withGuest(withTale(screens[id], hero), guest).layers.flatMap(({ k }) => (k ? imagesOf(k) : [])))
    for (const key of keys.filter((one) => !one.startsWith('story-art~'))) expect(existsSync(`public/assets/kid/layers/${key.split('~')[0]}.webp`), key).toBe(true)
    for (const art of Object.keys(SPOTS)) expect(keys.some((key) => key.startsWith(art) && key.endsWith('~3')), art).toBe(!!guest.art)
  }
})

test('그림이 있으면 배가 주인공 뒤에 놓이고, 주인공과 누를 자리도 배 위로 옮겨 간다', () => {
  for (const id of RIVERS) {
    const [on, off] = [ART, {}].map((guest) => withGuest(screens[id], guest).layers)
    const at = on.findIndex(({ n }) => n === '배')
    expect(on.slice(at, at + 3).map(({ n }) => n.split(' / ')[0])).toEqual(['배', '주인공', '아이 그림'])
    expect(off.some(({ n }) => n === '배')).toBe(false)
    const hero = on[at + 1]
    for (const [guest, y] of [[ART, hero.b![1]], [{}, hero.b![1] - 122]] as const) {
      const spots = flow.screens[id].hots.filter((hot) => hot.n.startsWith('주인공') && isFor(hot, guest))
      if (id.endsWith('play')) expect(spots.map(({ box }) => box![1])).toEqual([y])
    }
  }
})
