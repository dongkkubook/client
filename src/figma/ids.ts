// Figma가 화면, 층, 변수에 붙인 번호. 번호는 이 파일에만 적고, 다른 코드는 이름으로 쓴다. Figma에서 화면을 새로 만들면 여기만 고친다.

export const SCREEN = {
  /** 로딩 0%, 100%(SCR-11A), 시작(SCR-11B) */
  loading: '685:17003',
  loaded: '685:16968',
  start: '685:17234',
  /** 아이 홈(SCR-01), 새 동화를 만들러 온 홈(SCR-01A) */
  home: '685:17038',
  homeInvite: '1271:20038',
  /** 이야기 속 그리기(SCR-36, 04, 68, 37) */
  drawBlank: '685:19448',
  drawn: '685:17053',
  drawConfirm: '1078:18712',
  drawWiped: '685:19597',
  /** 친구 그리기(SCR-22, 23), 오리기(SCR-24), 오려 낸 뒤(SCR-25) */
  friendBlank: '685:17601',
  friendDrawn: '685:17749',
  friendCut: '685:17901',
  friendHello: '685:17988',
  /** 친구 바꾸기: 누구랑 바꿀지(SCR-66E), 고른 뒤(SCR-66F), 그대로 둘지(SCR-66G) */
  friendSwap: '819:21970',
  friendSwapOne: '819:22063',
  friendKeep: '837:21304',
  /** 내 차례(SCR-05A), 말하는 중(SCR-05B) */
  turn: '685:18232',
  talking: '685:18257',
  /** 도움을 떠올리기(SCR-05C) */
  thinking: '685:18402',
  /** 구름 문지르기(SCR-06A·B·C), 장면 꾸미기(SCR-07A) */
  cloud: '685:18449',
  cloudLast: '685:18506',
  cloudOpen: '685:18569',
  cloudPlay: '685:18617',
  /** 완성 책: 표지(SCR-08A), 첫 장을 읽어 주는 중(SCR-08B), 책장에 꽂기(SCR-08F), 책장에 쏙(SCR-08G) */
  bookCover: '685:18700',
  bookFirst: '685:18741',
  bookSlot: '685:18876',
  bookShelved: '685:18918',
  /** 내 책장(SCR-14), 빈 책장(SCR-17) */
  shelf: '685:17483',
  bareShelf: '685:19100',
  /** 이야기 나가기 확인(SCR-10B), 멈춤(SCR-67) */
  leaveAsk: '685:19124',
  rest: '1078:18421',
}

/** 홈의 책이 펼쳐지는 동안(SCR-01) */
export const OPENING_SCREENS = ['685:19319', '685:19321', '685:19323']
/** 완성 책을 다 읽은 뒤: 첫 장, 둘째 장, 내가 그린 친구 */
export const PAGE_SCREENS = ['685:18773', '685:18808', '685:18842']
/** 주인공 고르기: 고르기 전 → 인형을 고른 뒤 */
export const HERO_SCREENS = { '714:15973': '714:16246', '726:14963': '726:15233', '726:15818': '726:16086' }
/** "내가 만들어요!"의 주인공 고르기(SCR-13, SCR-19). 빨간 모자의 두 화면에서 만든다 (features/friends/heroPick.ts) */
export const FRIEND_HERO = { before: 'friend-714:15973', after: 'friend-714:16246', easel: 'friend-714:15973-easel' }
/** 이젤이 있는 누가 나올까요마다: 고르기 전, 인형을 고른 뒤, 이젤을 고른 뒤. 맨 앞이 "내가 만들어요!"이고, 그 뒤는 변수 "고른 동화"의 1, 2, 3과 같다 */
export const EASEL_PICKS = [Object.values(FRIEND_HERO), ...Object.entries(HERO_SCREENS).map(([before, after]) => [before, after, `${before}-easel`])]
/** 이젤에서 그리는 주인공. 친구 그리기의 화면들에서 만든다 (features/friends/heroDraw.ts). turn과 talking은 이름을 말할 때와 말하는 중(SCR-60, 60B), named는 이름이 붙은 뒤(SCR-61)다 (features/friends/heroName.ts) */
export const HERO_PAPER = { blank: 'hero-685:17601', drawn: 'hero-685:17749', confirm: 'hero-draw-confirm', wiped: 'hero-draw-wiped', cut: 'hero-685:17901', hello: 'hero-685:17988', turn: 'hero-685:17988-turn', talking: 'hero-685:17988-talking', named: '746:16871' }
/** 내 친구에서 그린 친구를 오려 낸 뒤와 이름 말하기. named는 HERO_PAPER의 것을 그대로 베낀다 */
export const FRIEND_PAPER = { hello: SCREEN.friendHello, turn: `${SCREEN.friendHello}-turn`, talking: `${SCREEN.friendHello}-talking`, named: 'friend-746:16871' }
/** "내가 만들어요!"의 장소 고르기: 자리마다 한 장씩(마지막은 빈 종이), 빈 종이에서 "가자!"를 누른 뒤. Figma에는 아직 없다 (features/places/places.ts) */
export const PLACE_SCREENS = [1, 2, 3, 4, 5, 6, 7].map((n) => `place-${n}`)
export const PLACE_ASK = 'place-ask'
/** 장소에서 "가자!"를 눌러 도착한 무대 (features/places/arrival.ts) */
export const PLACE_ARRIVE = 'place-arrive'
/** 자유 동화의 숲 이야기: 덤불 뒤의 친구, 친구가 찾는 것, 길을 막은 언덕, 언덕을 넘는 방법, 걸어가기, 버섯 숲에서 찾기, 집. 이름의 -ask는 묻는 장면, -tell은 들려주는 장면으로 이야기의 다른 장면과 뜻이 같다 (features/story/forest.ts) */
export const FOREST = {
  meet: 'forest-meet-ask', met: 'forest-meet-tell', metMore: 'forest-meet-tell-more',
  seek: 'forest-seek-ask', sought: 'forest-seek-tell', soughtMore: 'forest-seek-tell-more',
  hill: 'forest-hill-tell', climb: 'forest-hill-tell-climb', slip: 'forest-hill-tell-slip',
  cross: 'forest-cross-ask', crossed: 'forest-cross-tell', crossedMore: 'forest-cross-tell-more',
  walk: 'forest-walk-tell', hide: 'forest-hide-tell', found: 'forest-found-tell', dance: 'forest-found-tell-dance', end: 'forest-end-tell', endMore: 'forest-end-tell-more',
}
/** 그중 아이에게 묻는 장면 */
export const FOREST_ASKS = [FOREST.meet, FOREST.seek, FOREST.cross]
/** 종이 인형극(줄거리 없는 자유 동화): n은 장면, i는 그 장면의 줄. 이름이 forest-로 시작해 숲 이야기처럼 고른 주인공이 나온다 (features/story/paperPlay.ts) */
export const PLAY = {
  tell: (n: number, i: number) => `forest-play-${n}-${i}-tell`,
  /** 장면이 끝나고 묻는 화면 */
  ask: (n: number) => `forest-play-${n}-ask`,
  /** n번째 장면 다음을 AI가 쓰는 동안. 0은 주인공이 이름을 막 들은 때다 */
  wait: (n: number) => `forest-play-${n}-wait-tell`,
  end: 'forest-play-end-tell',
}
/** 한 편의 가장 많은 장면 수와, 한 장면의 가장 많은 줄 수 */
export const [PLAY_SCENES, PLAY_LINES] = [12, 3]
export const PLAY_ASKS = Array.from({ length: PLAY_SCENES }, (_, i) => PLAY.ask(i + 1))
/** PoC: 아이를 고르지 않았을 때 쓰는 번호. 이때만 시험 서버가 말을 듣는다 */
export const NO_CHILD = 'poc'
export const isPlay = (id: string) => id.startsWith('forest-play-')
/** 숲 이야기의 화면인지 */
export const isForest = (id: string) => id.startsWith('forest-')
/** 동화마다: 첫 장면(SCR-45), 무슨 일이 생겼어요(SCR-47), 질문(SCR-46). 순서는 변수 "고른 동화"의 1, 2, 3과 같다 */
export const TALE_SCREEN = {
  hood: { start: '685:19973', event: '685:19992', question: '685:20009' },
  pigs: { start: '1054:17014', event: '1054:17332', question: '1054:17440' },
  turtle: { start: '1054:17600', event: '1054:17918', question: '1054:18026' },
}

/** 내 친구(SCR-66): 친구 1명, 2명, 3명 */
export const FRIEND_SCREENS = ['827:21818', '819:21877', '819:21784']

/** 화면 안의 층: 이름이 붙은 뒤의 "바꿀래!", 새 종이 확인의 두 버튼, 홈의 친구 액자 */
export const LAYER = { rename: '746:16900', keepPaper: '1103:22250', wipePaper: '1102:22362', homeFrame: '685:17040' }

/** 변수 "고른 동화", "친구 수" */
export const VARIABLE = { tale: 'VariableID:726:16679', friendCount: 'VariableID:828:21241', emptyShelf: 'VariableID:3b158a668bbc094b2ac2c568425649f2c1e9ad99/657:2' }
