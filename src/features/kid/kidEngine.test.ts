import { useSession } from '../../stores/session'
import { afterEach, expect, test, vi } from 'vitest'
import { endSession, sessionRevision, startSession } from '../../api/access'
import { storyClient, type Scene, type Story } from '../../api/storyClient'
import type { Guide } from './flow/guide'
import * as kidStore from './kidStore'
import { kidData } from './data'
import { cloudNext, cloudOf } from './data/clouds'
import type { ShelfEntry } from './data/myBooks'
import { DRAW } from './data/drawScreens'
import { FIRST, PAGES, readingOf, SHELF } from './data/storyBook'
import { createKidEngine } from './kidEngine'
import { useKid } from './kidStore'
import { bindInput } from './layers/input'

vi.mock('./layers/input', async (original) => ({ ...(await original<typeof import('./layers/input')>()), bindInput: vi.fn(() => () => {}) }))
// 그림은 모두 받은 것으로 친다
vi.mock('./layers/images', async (original) => ({
  ...(await original<typeof import('./layers/images')>()),
  createImageCache: () => ({ take: (key: string) => Object.assign(document.createElement('img'), { alt: key }), ready: () => true, ensure: async () => {}, keep() {}, clear() {} }),
}))

let end = () => {}
afterEach(() => {
  end()
  end = () => {}
  document.body.replaceChildren()
  vi.useRealTimers()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
  endSession(sessionRevision())
  Reflect.deleteProperty(Element.prototype, 'animate')
})

test('그리기의 확인에서 두 버튼을 함께 누르면 그림을 지키는 쪽을 듣는다', () => {
  const stage = document.createElement('div')
  const engine = createKidEngine({ stage, views: stage.appendChild(document.createElement('div')), onOpenParentGate() {} })
  const { wins } = vi.mocked(bindInput).mock.lastCall![2]
  for (const id of [DRAW.confirm, DRAW.leave]) {
    const [stay, lose] = kidData.flow.screens[id].hots.map((hot) => hot.layer)
    expect([wins(stay, lose), wins(lose, stay)]).toEqual([true, false])
  }
  engine.dispose()
})

const RIVER = cloudOf('685:20009', 'play')
const wait = (ms: number) => vi.advanceTimersByTimeAsync(ms)
/** 강을 건너는 장면을 연다. 무대는 열렸는지(onReady) 못 열었는지(onError)만 알린다 */
async function sail(news: 'onReady' | 'onError') {
  vi.useFakeTimers()
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)
  Element.prototype.animate = vi.fn(() => ({ finish() {}, cancel() {}, finished: Promise.resolve() })) as unknown as Element['animate']
  const stage = document.createElement('div')
  const engine = createKidEngine({ stage, views: stage.appendChild(document.createElement('div')), onOpenParentGate() {} })
  end = engine.dispose
  engine.open(RIVER)
  await wait(0)
  const props = useKid.getState().stage!
  props[news]!()
  await wait(0)
  expect(useKid.getState().cur).toBe(RIVER)
  return props.scene
}

test('강을 다 건너면 책으로 간다. 건너는 동안에는 시간이 지나도 넘어가지 않는다', async () => {
  const scene = await sail('onReady')
  await wait(20000)
  expect(useKid.getState().cur).toBe(RIVER)
  for (let t = 0; t < 25; t += 0.1) scene.motion!.poseAt(t)
  await wait(0)
  expect(useKid.getState().cur).toBe(cloudNext(RIVER))
})

test('무대를 열지 못하면 강에 갇히지 않고 8초 뒤 책으로 간다', async () => {
  await sail('onError')
  await wait(7000)
  expect(useKid.getState().cur).toBe(RIVER)
  await wait(2000)
  expect(useKid.getState().cur).toBe(cloudNext(RIVER))
})

/** 책장을 연다 */
async function openShelf(entries: readonly ShelfEntry[], initial = SHELF) {
  vi.useFakeTimers()
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)
  Element.prototype.animate = vi.fn(() => ({ finish() {}, cancel() {}, finished: Promise.resolve() })) as unknown as Element['animate']
  const stage = document.body.appendChild(document.createElement('div'))
  const views = stage.appendChild(document.createElement('div'))
  const engine = createKidEngine({ stage, views, onOpenParentGate() {} })
  end = engine.dispose
  const guide = vi.mocked(bindInput).mock.lastCall![1]
  const cur = () => useKid.getState().cur
  const tap = async (name: string) => {
    const spot = useKid.getState().hots.filter((hot) => hot.name === name)
    expect(spot).toHaveLength(1)
    guide.tap(spot[0].index)
    await wait(800)
  }
  engine.setBooks(entries)
  engine.open(initial)
  await wait(800)
  return { cur, tap, views, books: () => views.querySelectorAll<HTMLButtonElement>('.kid-book') }
}

test('내 책장에서 꺼낸 책은 펼쳐져 읽히고, 끝까지 넘기면 꽂지 않고 책장으로 돌아온다', async () => {
  const { cur, tap, books } = await openShelf(['whale', 'flower'])
  books()[1].click()
  expect(useKid.getState().toast).toBe('이 책은 아직 펼칠 수 없어요')
  books()[0].click()
  // 꺼내는 동안에는 뒤로도 눌리지 않는다
  await tap('뒤로')
  expect(cur()).toBe(SHELF)
  await wait(4000)
  expect(cur()).toBe(FIRST)
  await wait(4000)
  await tap('다음 장 (귀퉁이)')
  await wait(4000)
  await tap('다음 장 (귀퉁이)')
  expect(cur()).toBe(SHELF)
  expect(books()).toHaveLength(2)
  await tap('뒤로')
  expect(cur()).not.toBe(SHELF)
})

test('서버의 책은 장면 수만큼 글과 그림을 바꿔 가며 넘기고, 앞 장으로도 돌아간다. 받지 못하면 책장에 머문다', async () => {
  const id = '00000000-0000-4000-8000-000000000001'
  const send = vi.fn<typeof fetch>().mockRejectedValueOnce(new TypeError('offline')).mockResolvedValueOnce(Response.json({
    id, title: '거북이의 강', my_drawings: [], credits: null,
    pages: [['하나.', 'forest'], ['둘.', 'river'], ['', 'river'], ['셋.', 'forest']].map(([line, prefab_key], i) => ({ scene_no: i + 1, lines: [line], background: { url: null, prefab_key } })),
  }))
  vi.stubGlobal('fetch', send)
  vi.stubEnv('VITE_API_BASE_URL', 'http://localhost:8000')
  startSession('synthetic', '팀 테스트')
  const { cur, tap, views, books } = await openShelf([{ id, title: '거북이의 강', date: '', cover: null, voiceId: null, classic: 'tortoise_hare' }])
  books()[0].click()
  await wait(5000)
  expect([cur(), useKid.getState().toast]).toEqual([SHELF, '인터넷 구름이 잠시 쉬고 있어요'])

  books()[0].click()
  await wait(5000)
  expect(String(send.mock.lastCall![0])).toBe(`http://localhost:8000/v1/stories/${id}/book`)
  const text = () => [...views.querySelectorAll('.say-book p')].at(-1)!.textContent
  const [first, second] = PAGES
  await wait(4000)
  expect([cur(), text()]).toEqual([first, '하나.'])
  await tap('다음 장 (귀퉁이)')
  expect([cur(), text()]).toEqual([readingOf(second), '둘.'])
  await wait(4000)
  await tap('다음 장 (귀퉁이)')
  expect([cur(), text()]).toEqual([readingOf(second), '셋.'])
  await wait(4000)
  await tap('앞 장 (귀퉁이)')
  expect([cur(), text()]).toEqual([second, '둘.'])
  await tap('앞 장 (귀퉁이)')
  expect([cur(), text()]).toEqual([first, '하나.'])
  await tap('다음 장 (귀퉁이)')
  await wait(4000)
  await tap('다음 장 (귀퉁이)')
  await wait(4000)
  await tap('다음 장 (귀퉁이)')
  expect(cur()).toBe(SHELF)
})

test.each(['확인', '취소', '종료', '빈 결과', '다시 말하기', '실패', '그림판', '재질문', '확인 음성'])('말할래! 녹음 후 %s · 확인한 낱말만 보낸다', async (action) => {
  const { useSession } = await import('../../stores/session')
  const id = '00000000-0000-4000-8000-000000000001'
  const scene = { id, scene_no: 1, status: 'waiting_input', lines: [], background: { prefab_key: 'forest' },
    question: { text: '무엇을 담을까?', hints: [{ keyword: '빵' }] } }
  let resolve!: (response: Response) => void
  const speech = new Promise<Response>(done => { resolve = done })
  const play = vi.fn(async () => {})
  const pause = vi.fn()
  const speak = vi.fn()
  vi.stubGlobal('Audio', class { play = play; pause = pause })
  vi.stubGlobal('speechSynthesis', { speak, cancel: vi.fn() })
  vi.stubGlobal('SpeechSynthesisUtterance', class { text: string; constructor(text: string) { this.text = text } })
  const result = () => Response.json({ result: 'accepted', keyword: '포도', confirm: { text: '포도를 담을까?', audio_url: action === '확인 음성' ? 'https://example.test/confirm.mp3' : null } })
  const send = vi.fn<typeof fetch>()
    .mockResolvedValueOnce(Response.json({ id, outline: ['participate'], current_scene: scene }))
    .mockResolvedValueOnce(Response.json(scene))
    .mockReturnValueOnce(speech)
    .mockResolvedValueOnce(Response.json({ result: 'accepted' }))
    .mockResolvedValueOnce(Response.json({ ...scene, status: 'generating' }))
  vi.stubGlobal('fetch', send)
  vi.stubEnv('VITE_API_BASE_URL', 'http://localhost:8000')
  startSession('synthetic', '팀 테스트')
  const stop = vi.fn()
  vi.stubGlobal('navigator', { mediaDevices: { getUserMedia: async () => ({ getTracks: () => [{ stop, addEventListener() {}, removeEventListener() {} }] }) } })
  vi.stubGlobal('AudioContext', class {
    createMediaStreamSource() { return { connect() {} } }
    createAnalyser() { return { fftSize: 8, getFloatTimeDomainData() {} } }
    close() {}
  })
  vi.stubGlobal('MediaRecorder', class {
    static isTypeSupported() { return true }
    mimeType = 'audio/webm'
    state = 'recording'
    ondataavailable?: (event: { data: Blob }) => void
    onstop?: () => void
    start() {}
    stop() { this.ondataavailable?.({ data: new Blob(['audio']) }); this.onstop?.() }
  })
  const { tap, views } = await openShelf([])
  const guide = vi.mocked(bindInput).mock.lastCall![1] as import('./flow/guide').Guide
  const profile = useSession.getState().profile
  useSession.setState({ profile: { id } })
  try {
    guide.follow('685:19973')
    await wait(1000)
    guide.follow('685:19992')
    await wait(1500)
    if (action === '그림판') await tap('그릴래!')
    await tap(action === '그림판' ? '말할래! (말로 바꾸기)' : '말할래!')
    await tap('큰 마이크')
    await tap('다 했어요!')
    expect(stop).toHaveBeenCalled()
    expect(send).toHaveBeenCalledTimes(3)
    expect(String(send.mock.calls[2][0])).toContain(`/scenes/${id}/speech`)
    expect((send.mock.calls[2][1]?.body as FormData).has('audio')).toBe(true)
    if (action === '재질문') {
      resolve(Response.json({ result: 'retry', keyword: null }))
      await wait(900)
      expect(views.textContent).toContain('다른 말로 해볼래요')
      expect(speak).toHaveBeenCalledWith(expect.objectContaining({ text: '다른 말로 해볼래요', lang: 'ko-KR' }))
      expect(send).toHaveBeenCalledTimes(3)
      await tap('큰 마이크')
      await tap('다 했어요!')
      expect((send.mock.calls[3][1]?.body as FormData).get('again')).toBe('true')
      return
    }
    if (action === '취소' || action === '종료') {
      if (action === '취소') await tap('뒤로')
      else { end(); end = () => {} }
      expect(send.mock.calls[2][1]?.signal?.aborted).toBe(true)
      resolve(result())
      await wait(500)
      expect(useKid.getState().toastOn).toBe(false)
      expect(send).toHaveBeenCalledTimes(3)
      return
    }
    if (action === '빈 결과' || action === '실패') {
      resolve(action === '실패' ? new Response(null, { status: 503 }) : Response.json({ result: 'accepted', keyword: '  ' }))
      await wait(800)
      expect(useKid.getState().cur).toBe(action === '실패' ? DRAW.blank : '685:20009-ask-turn')
      expect(send).toHaveBeenCalledTimes(3)
      return
    }
    resolve(result())
    await wait(100)
    expect(useKid.getState().toast).toBe('포도를 담을까?')
    if (action === '확인 음성') {
      expect(play).toHaveBeenCalledOnce()
      await tap('뒤로')
      expect(pause).toHaveBeenCalled()
      return
    }
    expect(speak).toHaveBeenCalledWith(expect.objectContaining({ text: '포도를 담을까?', lang: 'ko-KR' }))
    if (action === '그림판') {
      await wait(1000)
      await tap('다 했어요!')
      expect(useKid.getState().cur).toBe(DRAW.blank)
      expect(send).toHaveBeenCalledTimes(3)
      return
    }
    if (action === '다시 말하기') {
      await tap('뒤로')
      await tap('큰 마이크')
      expect(useKid.getState().cur).toBe('685:20009-ask-talking')
      expect(useKid.getState().toastOn).toBe(false)
      expect(send).toHaveBeenCalledTimes(3)
      return
    }
    await wait(1000)
    await tap('다 했어요!')
    useKid.getState().stage?.onReady?.()
    await wait(500)
    expect((send.mock.calls[3][1]?.body as FormData).get('keyword')).toBe('포도')
  } finally {
    useSession.setState({ profile })
  }
})

test('서버 장면의 장소와 주인공을 바꾸고 낭독이 끝난 줄만 한 번 넘긴다', async () => {
  vi.spyOn(kidStore, 'childId').mockReturnValue('child')
  const scene = (scene_no: number, prefab_key: string, bundled_key: string, line_urls: (string | null)[]): Scene => ({
    id: String(scene_no), scene_no, status: 'ready', question: null,
    lines: line_urls.map((_, i) => `장면${scene_no} 줄${i}`),
    background: { prefab_key, url: null },
    actors: [{ role: 'hero', bundled_key, asset: null }],
    narration: { status: 'ready', url: null, voice_id: null, line_urls },
  })
  const first = scene(1, 'forest', 'red_hood', ['a', 'b'])
  const second = scene(2, 'river', 'pig', ['c', 'd', null, 'e'])
  const story = (current: Scene): Story => ({
    id: 'story', outline: ['watch', 'watch'], status: 'in_progress', current_scene: { ...current, kind: 'watch' },
  })
  vi.spyOn(storyClient, 'start').mockResolvedValue(story(first))
  const next = vi.spyOn(storyClient, 'next').mockResolvedValue(story(second))
  const pending = scene(1, 'forest', 'red_hood', [null, null])
  pending.narration!.status = 'generating'
  const get = vi.spyOn(storyClient, 'scene').mockResolvedValueOnce(pending).mockResolvedValueOnce(first).mockResolvedValueOnce(second)
  const tracks: HTMLAudioElement[] = []
  vi.stubGlobal('Audio', class {
    constructor(src: string) {
      const track = document.createElement('audio')
      track.src = src
      track.play = vi.fn(async () => { if (src === 'd') throw new DOMException('blocked', 'NotAllowedError') })
      track.pause = vi.fn()
      track.load = vi.fn()
      tracks.push(track)
      return track
    }
  })
  const { views, tap } = await openShelf([])
  const guide = vi.mocked(bindInput).mock.lastCall![1] as Guide
  guide.follow('685:19973')
  await wait(900)
  expect(get).toHaveBeenCalledTimes(1)
  expect(tracks).toHaveLength(0)
  await wait(11100)
  expect(get).toHaveBeenCalledTimes(2)
  const has = (key: string) => !!views.querySelector(`img[alt="${key}"]`)
  expect(has('story-hood') && has('p628366d644')).toBe(true)
  expect(tracks.map(t => t.getAttribute('src'))).toEqual(['a'])
  const finish = tracks[0].onended!
  finish.call(tracks[0], new Event('ended'))
  finish.call(tracks[0], new Event('ended'))
  await wait(9000)
  expect(tracks[1].getAttribute('src')).toBe('b')
  expect(next).not.toHaveBeenCalled()
  expect(get).toHaveBeenCalledTimes(2)
  const stale = tracks[1].onended!
  await wait(1500)
  await tap('다음 이야기')
  expect(next).toHaveBeenCalledOnce()
  expect(tracks[1].pause).toHaveBeenCalledOnce()
  expect(tracks[1].onended).toBeNull()
  stale.call(tracks[1], new Event('ended'))
  await wait(9000)
  expect(has('story-pig') && has('p8c63801ab7~still')).toBe(true)
  expect(views.querySelector('.kid-story-fill')).toBeNull()
  expect(tracks[2].getAttribute('src')).toBe('c')
  tracks[2].dispatchEvent(new Event('error'))
  await wait(1500)
  await tap('다음 이야기')
  expect(tracks[3].play).toHaveBeenCalledOnce()
  await wait(1500)
  await tap('다음 이야기')
  expect(tracks).toHaveLength(4)
  await wait(1500)
  await tap('다음 이야기')
  expect(tracks[4].getAttribute('src')).toBe('e')
  end()
  end = () => {}
  expect(tracks[4].onended).toBeNull()
})

const child = '00000000-0000-4000-8000-000000000002'
const savedPages = Array.from({ length: 12 }, (_, i) => ({
  scene_no: i + 1, lines: [String(i + 1)], background: { prefab_key: 'forest', url: null },
})).reverse()

test('책을 다시 열 때마다 저장된 열두 장을 장면 번호 순으로 읽는다', async () => {
  const send = vi.fn(async () => Response.json({ pages: savedPages }))
  vi.stubGlobal('fetch', send)
  vi.stubEnv('VITE_API_BASE_URL', 'http://localhost:8000')
  startSession('synthetic', '팀 테스트')
  const { books, tap, views, cur } = await openShelf([{ id: child, title: '책', date: '', cover: null, voiceId: null, classic: 'red_hood' }])
  for (let read = 1; read <= 2; read++) {
    books()[0].click()
    await wait(5000)
    expect(send).toHaveBeenCalledTimes(read)
    for (let n = 1; n <= 12; n++) {
      await wait(4000)
      expect([...views.querySelectorAll('.say-book p')].at(-1)?.textContent).toBe(String(n))
      await tap('다음 장 (귀퉁이)')
    }
    expect(cur()).toBe(SHELF)
  }
})

test.each([['pung', true], ['kong', true], ['', false]] as const)('가자!에서 확정한 친구 %s 선택을 보낸다', async (pick, expected) => {
  const send = vi.fn<typeof fetch>().mockRejectedValue(new TypeError('offline'))
  vi.stubGlobal('fetch', send)
  vi.stubEnv('VITE_API_BASE_URL', 'http://localhost:8000')
  startSession('synthetic', '팀 테스트')
  const previous = useSession.getState()
  try {
    useSession.setState({ profile: { id: child }, friendPicks: new Map([[child, pick]]) })
    const { tap } = await openShelf([], '714:16246')
    await tap('가자!')
    expect(JSON.parse(String(send.mock.calls[0][1]?.body))).toMatchObject({ with_mascot: expected, classic_key: 'red_hood' })
  } finally {
    useSession.setState(previous)
  }
})

test('글이 한 장뿐인 저장 책은 한 번 넘기면 예시 장면 없이 책장에 돌아온다', async () => {
  vi.stubGlobal('fetch', async () => Response.json({ pages: [savedPages[11], { ...savedPages[10], lines: [] }] }))
  vi.stubEnv('VITE_API_BASE_URL', 'http://localhost:8000')
  startSession('synthetic', '팀 테스트')
  const { books, tap, cur } = await openShelf([{ id: child, title: '책', date: '', cover: null, voiceId: null, classic: 'red_hood' }])
  books()[0].click()
  await wait(9000)
  expect(cur()).toBe(PAGES[0])
  await tap('다음 장 (귀퉁이)')
  expect(cur()).toBe(SHELF)
})
