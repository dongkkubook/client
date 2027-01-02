import { kinds, type GameKind } from './types'
export const art = (key: string) => '/assets/kid/layers/' + key + '.webp'
export const actors = [
  { name: '초록이', src: art('draw-friend') }, { name: '토리', src: art('hint-rabbit') },
  { name: '고미', src: art('draw-friend-whale') }, { name: '다람이', src: art('cast-squirrel') },
  { name: '꼬미', src: art('draw-friend-turtle') }, { name: '삐요', src: art('hint-bird') },
]
export type Actor = { name: string; src: string; assetId?: string }
export type Place = 'forest' | 'beach' | 'flower' | 'snow' | 'space' | 'house'
export type Phase = 'world' | 'friend' | 'solve' | 'ending'
export type Page = {
  sceneNo?: number
  hero?: Actor
  line: string; place: Place; friend?: Actor; item?: Actor; wish?: string
  nextEvent?: string; kind?: GameKind; outcome?: string; seed: number
}
export type Book = {
  hero: Actor; pages: Page[]; world: string; friend?: Actor; events: number[]
  end: boolean; title: string; deck: GameKind[]
}
export type Draft = { text: string; sticker?: Actor }
export type Prompt = { phase: Phase; line: string; cue: string; options: GameKind[]; surprise?: boolean }
export type Plan = {
  decision: 'read' | 'play' | 'stay'; kind: GameKind | null
  line: string; after: string; label: string; nextEvent?: string | null; image?: string | null
}

// 이름, 기본 소품, 아이가 표현한 동작, 놀이 시작과 완료 문장
type Move = [string, string, RegExp, string, string]
export const moves: Record<GameKind, Move> = {
  jump: ['폴짝 건너기', 'hint-sled', /점프|뛰어넘|폴짝|껑충|뛰어서/, '한 발씩, 멀리멀리 뛰어 보자!', '폴짝! 마지막 발자국 자리에 작은 꽃이 피었어요.'],
  fly: ['하늘 날기', 'forest-wings', /날아|날자|날게|날고|비행|훨훨|하늘로/, '바람을 타고 하늘로 올라가 볼까?', '구름을 스치고 내려오자 머리 위에 무지개가 걸렸어요.'],
  run: ['힘껏 달리기', 'hint-car', /달리|달려|뛰어가|뛰자|쌩쌩|운전|질주/, '물방울보다 더 빠르게 달려 보자!', '타다닥! 물방울을 뒤로하고 두 친구가 나란히 멈췄어요.'],
  sail: ['배 타기', 'hint-sailboat', /헤엄|노를|저어|둥둥|항해|띄워|배를? ?타/, '물결을 따라 반짝이는 곳으로 가자!', '찰랑찰랑, 물살을 가르니 별빛이 발끝으로 흘러왔어요.'],
  bridge: ['다리 잇기', 'hint-bridge', /(?<!사)다리[를로가]|(?<!사)다리$|이어 붙|연결|널빤지/, '빈 곳을 하나씩 이어 길을 내 보자!', '마지막 조각이 딱 맞자 두 발로 걸을 길이 열렸어요.'],
  ladder: ['꼭대기 오르기', 'hint-ladder', /기어올|올라|오르|등반/, '한 칸, 또 한 칸. 위에 뭐가 보일까?', '꼭대기에서 구름 뒤에 숨은 세상이 한눈에 보였어요.'],
  spin: ['바람 일으키기', 'hint-leaf', /돌려|돌리|돌아|빙글|회전|소용돌이|바람을/, '빙글빙글, 우리만의 바람을 만들자!', '따뜻한 바람이 불어와 잠자던 잎사귀가 춤을 췄어요.'],
  rub: ['숨은 친구 찾기', 'hint-feather', /문질|닦|걷어|지워|간질|찾아|쓸어/, '뿌연 안개 너머에 누가 숨어 있을까?', '안개가 사르르 걷히고 반가운 얼굴이 쏙 나타났어요.'],
  trace: ['빛길 그리기', 'hint-wand', /그려|그리|따라|길을 내|선을 이|길을 만들/, '손끝으로 반짝이는 길을 그려 보자!', '마지막 빛과 만나자 길 전체가 환하게 빛났어요.'],
  bounce: ['통통 튀기', 'forest-trampoline', /튕|튀어|통통|트램펄린|반동/, '통통! 한 번 더 높이 튀어 볼까?', '통통 튀어 오른 두 친구가 구름 끝을 살짝 건드렸어요.'],
  catch: ['별 담기', 'hint-gift', /받아|받을|담아|담을|모으|모아|잡아|주워/, '하늘에서 쏟아지는 별을 모아 보자!', '바구니 가득 담긴 별들이 작은 등불처럼 빛났어요.'],
  stack: ['블록 쌓기', 'hint-mushroom', /쌓|포개|탑을|블록/, '차곡차곡 쌓으면 어디까지 닿을까?', '쌓아 올린 조각들이 알록달록한 탑이 되었어요.'],
  aim: ['쏘옥 날리기', 'hint-star', /쏘|쏴|던지|던져|맞혀|발사|당겨/, '쭉 당겼다 놓으면 고리까지 닿을 거야!', '쏘옥! 고리를 통과하자 맑은 종소리가 울렸어요.'],
  rhythm: ['별빛 연주', 'hint-drum', /연주|노래|음악|두드|춤|소리|박자|리듬/, '반짝이는 순서대로 별을 깨워 보자!', '별들이 하나씩 깨어나 두 친구를 위해 노래했어요.'],
}
const objects: [RegExp, string, string, GameKind?][] = [
  [/날개/, '날개', 'forest-wings', 'fly'], [/비행기|로켓|우주선/, '로켓', 'forest-rocket', 'fly'],
  [/풍선|열기구/, '풍선', 'hint-balloon', 'fly'], [/자동차|버스|기차/, '자동차', 'hint-car', 'run'],
  [/자전거/, '자전거', 'hint-bicycle', 'run'], [/보트|뗏목|배[를가에로 ]|배$/, '배', 'hint-sailboat', 'sail'],
  [/우산/, '우산', 'hint-umbrella'], [/구름/, '구름', 'forest-cloud'], [/무지개/, '무지개', 'hint-rainbow'],
  [/사다리/, '사다리', 'hint-ladder', 'ladder'], [/다리/, '다리', 'hint-bridge', 'bridge'],
  [/요술|지팡이|마법/, '마법 지팡이', 'hint-wand'], [/북|드럼/, '북', 'hint-drum', 'rhythm'],
  [/나뭇잎|잎사귀/, '나뭇잎', 'hint-leaf'], [/버섯/, '버섯', 'hint-mushroom'], [/별/, '별', 'hint-star'],
  [/고래/, '고래', 'hint-whale'], [/토끼/, '토끼', 'hint-rabbit'], [/공룡/, '공룡', 'draw-friend'],
  [/강아지|멍멍/, '강아지', 'hint-dog'], [/거북/, '거북이', 'hint-turtle'], [/새|삐약/, '작은 새', 'hint-bird'],
]
const locations: [RegExp, Place][] = [
  [/우주|달나라|은하|달에|외계|별|행성|밤하늘/, 'space'], [/바다|물속|해변|강가|섬|호수|수중/, 'beach'],
  [/눈|얼음|겨울|북극|남극/, 'snow'], [/집|마을|학교|성에|도시/, 'house'],
  [/꽃|정원|사탕|무지개|봄/, 'flower'], [/나무|숲|정글|산에/, 'forest'],
]
const events: [string, GameKind[]][] = [
  ['길 끝에 커다란 강이 나타났어. 건너편에서 작은 불빛이 반짝여!', ['jump', 'sail', 'bridge', 'fly', 'run', 'trace']],
  ['높은 구름에 편지 한 장이 걸렸어. 손이 닿을까?', ['ladder', 'bounce', 'fly', 'stack', 'aim', 'spin']],
  ['앗, 장난꾸러기 안개가 친구를 쏙 숨겼어!', ['rub', 'spin', 'trace', 'rhythm']],
  ['길을 알려 주던 별들이 잠들었어. 주위가 깜깜해졌어.', ['rhythm', 'catch', 'trace', 'aim']],
  ['커다란 물웅덩이 너머에서 웃음소리가 들려!', ['jump', 'bounce', 'run', 'sail', 'bridge']],
  ['비밀의 문이 꼭 닫혔어. 문 위에 동그란 고리가 달려 있어!', ['aim', 'rhythm', 'spin', 'ladder', 'stack']],
  ['누군가 하늘에 별 가루를 쏟았어. 손끝으로 반짝반짝 내려와!', ['catch', 'trace', 'rhythm', 'spin']],
  ['길이 뚝 끊겼어. 저 멀리 작은 발자국들이 보이네?', ['bridge', 'trace', 'jump', 'fly', 'ladder', 'stack']],
  ['조용한 언덕에 숨은 우체국이 있대. 꼭대기까지 길이 없네!', ['stack', 'ladder', 'fly', 'bounce', 'run']],
  ['바람이 멎어서 숲속 축제가 멈췄어. 다들 우리를 바라봐!', ['spin', 'rhythm', 'bounce', 'aim']],
]
export const randomSeed = () => Math.floor(Math.random() * 1_000_000)
function shuffle<T>(values: readonly T[]): T[] {
  const bag = [...values]
  for (let i = bag.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[bag[j], bag[i]] = [bag[i], bag[j]]
  }
  return bag
}
export function startBook(hero: Actor, recent: GameKind[]): Book {
  const order = shuffle(kinds)
  return {
    hero, world: '', events: shuffle(events.map((_, i) => i)), end: false,
    title: hero.name + '의 모험', deck: [...order.filter(k => !recent.includes(k)), ...order.filter(k => recent.includes(k))],
    pages: [{ line: `“안녕! 나는 ${hero.name}. 오늘은 세상에 하나뿐인 모험을 떠날 거야!”`, seed: randomSeed(), place: 'forest' }],
  }
}
export function treasures(book: Book): Actor[] {
  const bag = new Map<string, Actor>()
  for (const page of book.pages) if (page.item) bag.set(page.item.src, page.item)
  return [...bag.values()].reverse()
}
export const lastPage = (book: Book) => book.pages[book.pages.length - 1]
export function question(book: Book): Prompt {
  const n = book.pages.length
  if (n === 1 || n === 5) return {
    phase: 'world', line: n === 1 ? '첫 모험은 어디에서 시작할까?' : `“${book.friend?.name}, 우리 이제 어디로 갈까?”`,
    cue: '가고 싶은 곳이나 일어날 일을 이야기해 줘', options: [],
  }
  if (n === 2) return { phase: 'friend', line: '바스락! 누군가 다가오고 있어. 누구일까?', cue: '함께할 친구를 그리거나 이름을 알려 줘', options: [] }
  if (n >= 8) return { phase: 'ending', line: '우리 모험의 마지막 장에는 어떤 일이 생길까?', cue: '마지막 이야기를 들려줘', options: [] }
  const i = n - (n < 5 ? 3 : 4)
  const [event, options] = events[book.events[i]]
  const prefix = i === 0 || i === 2 ? `‘${book.world.slice(0, 20)}’에서 생긴 일` : `${book.friend?.name}의 발견`
  return { phase: 'solve', line: lastPage(book).nextEvent || event, cue: prefix, options, surprise: i === 1 || i === 3 }
}
export const rejectsGoal = (text: string) => /안\s*(건너|건널|갈래|가고|할래|해|놀래|하고|뛰|날|타|달릴|가\b)|[가-힣]지\s*(않|말래)|싫어|그만할|말고\s*여기|돌아갈|쉬고\s*싶/.test(text)
export function intended(text: string): GameKind | undefined {
  const command = text.replace(/[^,.!?]*(?:말고|지 말자|대신에?)/g, '')
  let last = -1
  let result: GameKind | undefined
  for (const kind of kinds) {
    const match = moves[kind][2].exec(command)
    if (match && match.index >= last) {
      result = kind
      last = match.index
    }
  }
  return result ?? objects.find(([pattern]) => pattern.test(command))?.[3]
}
export function suggest(book: Book, prompt: Prompt) {
  const used = book.pages.map(page => page.kind)
  return book.deck.find(k => prompt.options.includes(k) && !used.includes(k)) ?? book.deck.find(k => !used.includes(k)) ?? 'jump'
}
export function localPlan(book: Book, prompt: Prompt, draft: Draft): Plan {
  const { phase } = prompt
  const { text, sticker } = draft
  const object = objects.find(([pattern]) => pattern.test(text))
  const read = (line: string, label: string): Plan => ({ decision: 'read', kind: null, line, after: line, label })
  if (phase === 'world') {
    const name = text || sticker?.name || (book.friend ? '달빛 마을' : '반짝이는 꽃동산')
    return read(`“${name}!” ${book.friend ? '둘이 손을 잡자, 눈앞에 새로운 길이 펼쳐졌어요.' : '그 말이 끝나자 발밑에 작은 길이 나타났어요.'}`, name)
  }
  if (phase === 'friend') {
    const name = (text.replace(/^(이름은|나는|친구는)\s*/, '').replace(/(이야|라고 해|예요|이에요)[.!]?$/, '') || sticker?.name || '토리').slice(0, 16)
    return read(`“반가워, ${name}!” 두 친구가 발을 맞추자 땅속에서 두근두근 소리가 났어요.`, name)
  }
  if (phase === 'ending') {
    const ending = text || (sticker ? '이 그림을 우리만의 보물로 남기자' : '내일도 함께 모험을 떠나자')
    return read(`“${ending}” ${book.hero.name} 일행은 오늘의 멋진 모험을 책으로 남겼어요.`, '마지막 선물')
  }
  if (rejectsGoal(text)) return read(`“${text}” 두 친구는 걸음을 멈췄어요. 잠시 쉬니 옆길이 하나 보였어요.`, '다른 길')
  const kind = intended(text) ?? suggest(book, prompt)
  const label = object?.[1] || sticker?.name || (text ? text.slice(0, 12) : moves[kind][0])
  const intro = text ? `“${text}” ` : sticker ? `${label}에 반짝이는 힘이 생겼어! ` : ''
  const eventIndex = events.findIndex(([event]) => event === prompt.line)
  const effect = [
    '강 건너 불빛이 반짝이며 대답했어요.', '구름에서 편지가 살랑살랑 내려왔어요.',
    '친구가 안개 속에서 손을 흔들었어요.', '잠들었던 별들이 길을 밝혔어요.',
    '웃음소리의 주인공은 물방울 요정이었어요.', '딸깍, 비밀의 문이 살짝 열렸어요.',
    '별 가루가 작은 별자리로 이어졌어요.', '작은 발자국들이 다음 길을 알려 줬어요.',
    '언덕 위 우체국의 빨간 지붕이 보였어요.', '멈춰 있던 축제에 다시 웃음소리가 퍼졌어요.',
  ][eventIndex]
  const after = [moves[kind][4], effect].filter(Boolean).join(' ')
  return { decision: 'play', kind, line: intro + moves[kind][3], after, label }
}
export function appendPage(book: Book, prompt: Prompt, draft: Draft, plan: Plan): Book {
  const { text, sticker } = draft
  const { phase } = prompt
  const next = { ...book }
  const kind = plan.kind ?? undefined
  const found = objects.find(([pattern]) => pattern.test(text + ' ' + plan.label))
  const src = sticker?.src || plan.image || (found && art(found[2]))
  let place = lastPage(book).place
  if (phase === 'world') {
    next.world = plan.label
    // 아이가 먼저 사건을 말하면 그 곳에서 이어가되, 이미 겪은 사건은 반복하지 않는다.
    const topic = [/강을|강가|강이|개울|시냇물/, /구름|편지/, /안개|숨바꼭질/, /밤하늘|밤이/, /웅덩이/, /비밀|문이/, /별똥별/, /발자국/, /우체국|언덕/, /축제/]
    const which = topic.findIndex(pattern => pattern.test(text))
    const slot = book.friend ? 2 : 0
    const from = book.events.indexOf(which)
    if (from > slot) {
      next.events = [...book.events]
      next.events[slot] = which
      next.events[from] = book.events[slot]
    }
    place = locations.find(([pattern]) => pattern.test(text + plan.label))?.[1] ?? (book.pages.length === 1 ? 'flower' : place === 'space' ? 'beach' : 'space')
  }
  if (phase === 'friend') {
    const friend = actors.find(a => plan.label.includes(a.name))
      ?? actors.find(a => a.src !== book.hero.src && a.src !== actors[0].src) ?? actors[0]
    next.friend = { name: plan.label.slice(0, 18), src: src || friend.src }
  }
  if (phase === 'ending') {
    next.end = true
    next.title = [book.hero.name, book.friend?.name].filter(Boolean).join(' · ') + '의 모험'
  }
  const itemSrc = phase === 'friend' ? undefined : kind ? src || art(moves[kind][1]) : sticker?.src || plan.image
  const item = itemSrc ? { src: itemSrc, name: plan.label } : undefined
  const page: Page = { line: plan.line, nextEvent: plan.nextEvent?.trim(), place, item, friend: next.friend, wish: text, kind, seed: randomSeed(), outcome: kind ? plan.after : undefined }
  next.pages = [...book.pages, page]
  return next
}
