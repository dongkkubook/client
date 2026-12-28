// Figma가 화면, 층, 변수에 붙인 번호. 번호는 이 파일에만 적고, 다른 코드는 이름으로 쓴다. Figma에서 화면을 새로 만들면 여기만 고친다.
// 내 친구(friendPicks.ts)와 이름 말하기(drawFriend.ts)의 번호는 아직 그 파일에 있다.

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
  /** 완성 책: 표지(SCR-08A), 첫 장을 읽어 주는 중(SCR-08B), 책장에 꽂기(SCR-08F) */
  bookCover: '685:18700',
  bookFirst: '685:18741',
  bookSlot: '685:18876',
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
/** 동화마다: 첫 장면(SCR-45), 무슨 일이 생겼어요(SCR-47), 질문(SCR-46). 순서는 변수 "고른 동화"의 1, 2, 3과 같다 */
export const TALE_SCREEN = {
  hood: { start: '685:19973', event: '685:19992', question: '685:20009' },
  pigs: { start: '1054:17014', event: '1054:17332', question: '1054:17440' },
  turtle: { start: '1054:17600', event: '1054:17918', question: '1054:18026' },
}

/** 화면 안의 층: 새 종이 확인의 두 버튼 */
export const LAYER = { keepPaper: '1103:22250', wipePaper: '1102:22362' }

/** 변수 "고른 동화" */
export const VARIABLE = { tale: 'VariableID:726:16679' }
