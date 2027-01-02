// 화면 담당 엮기: 화면 바꾸는 쪽(screen-player/switcher.ts)에 기능마다의 담당과 화면을 꾸미는 순서를 건넨다. 기능을 아는 곳은 여기뿐이다. React를 모른다.
import type { ShelfBook } from '../api/booksClient'
import { FRIEND_PAPER } from '../figma/ids'
import { createDrawingPart, DRAW, HERO_DRAW, withNote } from '../features/drawing'
import { createFriendsPart, CUT, respond, respondWith, withFriend, withFriendArt, type EaselArtMaker, type FriendArtMaker, type HomeFriend } from '../features/friends'
import { createHomePart, HOME, type HomeScreen } from '../features/home'
import { createPlacesPart, hasHero, type PlacesPartOptions } from '../features/places'
import { createShelfPart, withTale, type ShelfEntry } from '../features/shelf'
import { createStoryPart, TALK_IDS, withGuest, type Guest, type GuestArtMaker, type PaperPlay, type StoryStageControl } from '../features/story'
import type { Microphone } from '../native/microphone'
import type { Guide } from '../screen-player/guide'
import type { ImageCache } from '../screen-player/images'
import { createSwitcher } from '../screen-player/switcher'
import type { ScreenDef } from '../screen-player/types'

export type PlayerOptions = {
  screens: Record<string, ScreenDef>
  images: ImageCache
  /** 층 대신 three.js로 그리는 홈. 이 화면만 스스로 그리고 스스로 움직인다 */
  home: HomeScreen
  /** 정한 친구 */
  friend: () => HomeFriend
  /** 자유 동화의 주인공 */
  companion?: () => HomeFriend
  speak?: PlacesPartOptions['speak']
  /** 고른 동화의 주인공 */
  hero: () => string
  /** 화면에 서버의 글을 담는다. 서버와 만드는 이야기가 아니면 그대로다 */
  tell?: (def: ScreenDef) => ScreenDef
  /** 아이 그림을 이야기와 책에 넘겨주는 곳 */
  art: GuestArtMaker
  /** 친구 그리기나 이젤에서 오려 낸 그림 */
  made: FriendArtMaker
  /** 그리던 주인공을 이젤에 거는 곳 */
  easel?: EaselArtMaker
  /** 액자에 지금 아이의 친구들을 건다 */
  faces?: (def: ScreenDef) => ScreenDef
  /** 그림에 맞는 그리기 화면으로 간다 */
  draw: (id: string) => void
  /** 마이크를 못 쓸 때 갈 그리기 화면 */
  draws: () => string
  /** 진짜 마이크 */
  mic: Microphone
  /** 마이크를 못 쓸 때 알린다 */
  noMic: () => void
  /** "다 했어요!"가 나오거나 숨었다 */
  refresh: () => void
  /** 이야기의 사건과 질문에서 배경과 주인공을 그리는 무대 */
  story: StoryStageControl
  /** 줄거리 없는 종이 인형극 */
  play?: PaperPlay
  /** 내 책장에 꽂힌 책 */
  books: () => readonly ShelfEntry[]
  /** 음악을 켰는지 */
  music: () => boolean
  resting: Guide['resting']
  /** 누르지 않고 다음 화면으로 간다 (구름을 다 걷었을 때) */
  go: (id: string, hurried?: boolean) => void
  /** 책장의 책을 눌렀다 */
  openBook: (book: ShelfEntry) => void
  /** 서버의 책을 받아 온다. 펼칠 수 있으면 true */
  loadBook?: (book: ShelfBook) => Promise<boolean>
  /** 이야기의 장면으로 만든 책 표지의 그림 */
  picture?: (id: string) => string | undefined
  /** 스스로 움직이던 화면이 자리를 잡았다. 이제 누를 곳을 놓는다 */
  arrive: (id: string, hurried: boolean) => void
}

export function createPlayer(root: HTMLElement, { screens, images, home, friend, companion = friend, speak = () => {}, hero, tell = (def) => def, art, made, easel, faces = (def) => def, draw, draws, mic, noMic, refresh, story, play, books, music, openBook, loadBook, picture, resting, go, arrive }: PlayerOptions) {
  const { desk, start } = createSwitcher(root, { screens, images, music, resting, go })
  // 말하기와 오리기에서는 그리던 그림으로 돌아올 수 있다
  const board = createDrawingPart({ draw, refresh, keeps: [...TALK_IDS, CUT, ...Object.values(FRIEND_PAPER)] })
  const shelf = createShelfPart(desk, { books, openBook, loadBook, picture, home: HOME, isHome: (one) => home.ids.includes(one) })
  /** 꺼낸 책은 이미 완성한 책이라 지금 그린 그림을 얹지 않는다 */
  const guest = (): Guest => (shelf.pulled() ? { pulled: true } : { art: art.art(), pink: friend().key === 'whale' })
  const tale = createStoryPart(desk, { stage: story, mic, noMic, draws, art, drawn: () => board.drawn(DRAW), guest, music, arrive, respond, perform: (view, id, fresh) => void play?.act(view, id, fresh), still: play?.pause })
  const places = createPlacesPart(desk, { move: respondWith, speak })
  return {
    ...start({
      // 정한 친구가 말하고, 도화지의 쪽지와 완성 책에는 고른 동화가, 이야기에는 새 친구가 담긴다
      dress: [
        places.dress, // 넘겨 볼 장소
        faces, // 액자
        (def) => withFriend(def, hasHero(def.id) ? companion() : friend()), // 정한 친구. 자유 동화에서는 고른 주인공이 직접 말한다
        (def) => withTale(def, hero()), // 완성 책의 동화
        (def) => withNote(def, hero()), // 도화지의 쪽지
        (def) => withGuest(def, guest()), // 이야기의 손님(아이 그림)
        (def) => withFriendArt(def, made.art()), // 오린 그림
        (def) => easel?.hang(def, board.drawn(HERO_DRAW)) ?? def, // 이젤의 그림
        tell, // 서버 글
      ],
      // 홈을 치운 뒤에 무대를 준비하고, 책장이 꺼낸 책을 내려놓은 뒤에 이야기가 화면을 읽는다. 오려 낸 주인공이 있는지 본 뒤에 이름을 들을 마이크를 켠다
      parts: [createHomePart(desk, { home, inStory: tale.inStory }), shelf, createFriendsPart(desk, { made, drawn: board.drawn }), tale, board, places],
    }),
    syncShelf: shelf.sync,
    pictured: shelf.pictured,
    rub: tale.rub,
    rubs: tale.rubs,
    resume: board.resume,
  }
}
