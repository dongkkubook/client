// @vitest-environment node
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

const send = vi.fn<typeof fetch>()
const childId = '00000000-0000-4000-8000-000000000001'
const story = {
  id: '00000000-0000-4000-8000-000000000002', status: 'completed', title: '파란 고래',
  completed_at: '2026-12-20T16:30:00Z', updated_at: '2026-12-22T01:00:00Z',
  cover: { background: { url: 'https://cdn.test/bg', prefab_key: null }, cutout_url: 'https://cdn.test/whale' },
}
beforeEach(() => {
  vi.stubEnv('VITE_API_BASE_URL', 'http://localhost:8000')
  vi.stubEnv('VITE_TEST_TOKEN', 'synthetic')
  vi.stubGlobal('fetch', send)
})

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
  vi.resetModules()
  send.mockReset()
})

it('선택한 아이의 완성된 책만 요청하고 원본 순서와 표지, 날짜 종류를 유지한다', async () => {
  const { booksClient } = await import('./booksClient')
  const second = { ...story, id: '00000000-0000-4000-8000-000000000003', title: null, completed_at: null,
    cover: { background: { url: 'https://example.com/placeholder' }, cutout_url: 'http://insecure.test/a' } }
  send.mockResolvedValueOnce(Response.json({ stories: [story, second] }))
  const books = await booksClient.books(childId, new AbortController().signal)
  const [url, init] = send.mock.calls[0]
  expect(String(url)).toBe(`http://localhost:8000/v1/children/${childId}/stories?status=completed`)
  expect(init?.method ?? 'GET').toBe('GET')
  expect(books).toMatchObject([
    { id: story.id, title: story.title, date: expect.stringMatching(/^완성일 .*21/),
      cover: 'https://cdn.test/bg', cutout: 'https://cdn.test/whale', voiceId: null },
    { id: second.id, title: '제목 없는 동화', date: expect.stringMatching(/^수정일 .*22/), cover: null, cutout: null },
  ])
  send.mockResolvedValueOnce(Response.json({ stories: [] }))
  expect(await booksClient.books(childId, new AbortController().signal)).toEqual([])
})

it.each([{}, { stories: [null] }, { stories: [story, story] }, { stories: [{ ...story, id: '../other' }] },
  { stories: [{ ...story, status: 'in_progress' }] }, { stories: [{ ...story, completed_at: 'bad' }] },
])('불완전한 목록은 책 삭제의 근거로 쓰지 않는다 %#', async data => {
  const { booksClient } = await import('./booksClient')
  send.mockResolvedValueOnce(Response.json(data))
  await expect(booksClient.books(childId, new AbortController().signal)).rejects.toMatchObject({ code: 'INVALID_RESPONSE' })
})

it('선택한 책 하나만 삭제하고 204 성공, 명확한 거절, 미확정 응답을 구분한다', async () => {
  const { booksClient } = await import('./booksClient')
  const signal = new AbortController().signal
  const remove = () => booksClient.deleteBook(childId, story.id, signal)
  send.mockResolvedValueOnce(new Response(null, { status: 204 }))
    .mockResolvedValueOnce(Response.json({ code: 'LOGIN_REQUIRED' }, { status: 401 }))
    .mockResolvedValueOnce(Response.json({ code: 'INTERNAL_ERROR' }, { status: 500 }))
    .mockResolvedValueOnce(Response.json({}))
    .mockRejectedValueOnce(new TypeError())
  await expect(remove()).resolves.toBe('deleted')
  const [url, init] = send.mock.calls[0]
  expect(String(url)).toBe(`http://localhost:8000/v1/stories/${story.id}`)
  expect(init?.method).toBe('DELETE')
  expect(init?.body).toBeUndefined()
  await expect(remove()).resolves.toBe('failed')
  const { startSession } = await import('./access')
  startSession('synthetic-next', '테스트')
  await expect(remove()).rejects.toMatchObject({ status: 500 })
  await expect(remove()).rejects.toMatchObject({ code: 'INVALID_RESPONSE' })
  await expect(remove()).rejects.toMatchObject({ code: 'NETWORK_ERROR' })
})

it('자녀 또는 책 식별자가 잘못되면 요청하지 않는다', async () => {
  const { booksClient } = await import('./booksClient')
  const signal = new AbortController().signal
  await expect(booksClient.books('../', signal)).rejects.toMatchObject({ code: 'INVALID_REQUEST' })
  await expect(booksClient.deleteBook(childId, '../', signal)).rejects.toMatchObject({ code: 'INVALID_REQUEST' })
  await expect(booksClient.deleteBook('', story.id, signal)).rejects.toMatchObject({ code: 'INVALID_REQUEST' })
  expect(send).not.toHaveBeenCalled()
})

it('자녀 목록을 화면 형식으로 바꾸고 빈 목록도 구분한다', async () => {
  const { profileClient } = await import('./profileClient')
  const child = { id: '00000000-0000-4000-8000-000000000001', nickname: '별', age: 5 }
  send.mockResolvedValueOnce(Response.json({ children: [{ ...child, filter_level: 'active_protection' }] }))
  const signal = new AbortController().signal
  expect(await profileClient.list(signal)).toEqual([{ ...child, filterLevel: 'active_protection' }])
  const [url, init] = send.mock.calls[0]
  expect(String(url)).toBe('http://localhost:8000/v1/children')
  expect(new Headers(init?.headers).get('Authorization')).toBe('Bearer synthetic')
  expect(init?.redirect).toBe('error')
  send.mockResolvedValueOnce(Response.json({ children: [] }))
  expect(await profileClient.list(signal)).toEqual([])
})

const dupChild = { id: childId, nickname: '별', age: 5, filter_level: 'active_protection' }
it.each([{}, { children: [null] }, { children: [{ age: 8 }] }, { children: [dupChild, dupChild] }])('잘못된 응답은 등록 화면으로 보내지 않는다 %j', async data => {
  const { profileClient } = await import('./profileClient')
  send.mockResolvedValueOnce(Response.json(data))
  await expect(profileClient.list(new AbortController().signal)).rejects.toMatchObject({ code: 'INVALID_RESPONSE' })
})

it.each(['', 'http://example.com', 'https://example.com/docs'])('잘못된 서버 설정이면 전송하지 않는다 %s', async base => {
  vi.stubEnv('VITE_API_BASE_URL', base)
  const { apiRequest } = await import('./request')
  await expect(apiRequest('/v1/children')).rejects.toMatchObject({ code: 'INVALID_API_URL' })
  expect(send).not.toHaveBeenCalled()
})

it('일반 배포 모드에서는 테스트 토큰을 보내지 않는다', async () => {
  vi.stubEnv('MODE', 'production')
  const { apiRequest } = await import('./request')
  await expect(apiRequest('/v1/children')).rejects.toMatchObject({ code: 'LOGIN_REQUIRED' })
  expect(send).not.toHaveBeenCalled()
})

it('JSON과 폼 전송을 구분하고 204 본문을 읽지 않는다', async () => {
  const { apiRequest } = await import('./request')
  send.mockImplementation(async () => new Response(null, { status: 204 }))
  await expect(apiRequest('/v1/example', { method: 'PATCH', body: { age: 6 } })).resolves.toBeUndefined()
  expect(send.mock.calls[0][1]?.body).toBe('{"age":6}')
  const body = new FormData()
  await apiRequest('/v1/example', { method: 'POST', body })
  expect(send.mock.calls[1][1]?.body).toBe(body)
  expect(new Headers(send.mock.calls[1][1]?.headers).has('Content-Type')).toBe(false)
})

it('서버의 개발자용 문구를 전달하지 않고 게이트웨이 오류를 구분한다', async () => {
  const { apiRequest } = await import('./request')
  send.mockResolvedValueOnce(Response.json({ code: 'LOGIN_REQUIRED', message: 'private' }, { status: 401 }))
  await expect(apiRequest('/v1/children')).rejects.toMatchObject({ status: 401, message: 'LOGIN_REQUIRED' })
  await expect(apiRequest('/v1/children')).rejects.toMatchObject({ code: 'LOGIN_REQUIRED' })
  expect(send).toHaveBeenCalledOnce()
  const { startSession } = await import('./access')
  startSession('synthetic-next', '테스트')
  send.mockResolvedValueOnce(new Response('bad gateway', { status: 502 }))
  await expect(apiRequest('/v1/children')).rejects.toMatchObject({ status: 502, code: 'NETWORK_ERROR' })
})

it('화면 이탈과 9초 시간 초과를 구분한다', async () => {
  const { apiRequest } = await import('./request')
  vi.useFakeTimers()
  send.mockImplementation((_, init) => new Promise((_, reject) => {
    init?.signal?.addEventListener('abort', () => reject(init.signal?.reason))
  }))
  const controller = new AbortController()
  const request = apiRequest('/v1/children', { signal: controller.signal })
  controller.abort()
  await expect(request).rejects.toMatchObject({ name: 'AbortError' })
  const timeout = expect(apiRequest('/v1/children')).rejects.toMatchObject({ code: 'TIMEOUT' })
  await vi.advanceTimersByTimeAsync(9000)
  await timeout
  expect(vi.getTimerCount()).toBe(0)
})

it.each(['FUTURE_CODE', 'NETWORK_ERROR', 'TIMEOUT', null, 123])('명세에 없는 서버 코드 %j는 내부 오류로 처리한다', async code => {
  const { apiRequest } = await import('./request')
  send.mockResolvedValueOnce(Response.json({ code }, { status: 409 }))
  await expect(apiRequest('/v1/children')).rejects.toMatchObject({ code: 'INTERNAL_ERROR', status: 409 })
})

it('연결 끊김과 JSON이 아닌 응답은 네트워크 장애로 구분한다', async () => {
  const { apiRequest } = await import('./request')
  send.mockRejectedValueOnce(new TypeError('offline'))
  await expect(apiRequest('/v1/children')).rejects.toMatchObject({ code: 'NETWORK_ERROR', status: 0 })
  send.mockResolvedValueOnce(new Response('<html></html>', { status: 504 }))
  await expect(apiRequest('/v1/children')).rejects.toMatchObject({ code: 'NETWORK_ERROR', status: 504 })
})

it('동의한 문구가 이전 판이면 미동의로 처리하고 현재 판만 전송한다', async () => {
  const { onboardingClient } = await import('./onboardingClient')
  const signal = new AbortController().signal
  send.mockResolvedValueOnce(Response.json({ agreed: true, version: 'old', latest_version: '2026-12' }))
  expect(await onboardingClient.readConsent(signal)).toBe(false)
  expect(send).toHaveBeenCalledTimes(1)
  send.mockResolvedValueOnce(Response.json({ agreed: true }))
  await onboardingClient.grantConsent(signal)
  const [url, init] = send.mock.calls[1]
  expect(String(url)).toBe('http://localhost:8000/v1/consents/child-ai')
  expect(init).toMatchObject({ method: 'PUT', body: JSON.stringify({ version: '2026-12' }) })
})

it.each([
  { agreed: true, latest_version: 'next', version: 'next' },
  { agreed: true, latest_version: '2026-12', version: null },
  { agreed: 'true', latest_version: '2026-12', version: '2026-12' },
])('확인할 수 없는 동의 응답으로 진행하지 않는다 %j', async consent => {
  const { onboardingClient } = await import('./onboardingClient')
  send.mockResolvedValueOnce(Response.json(consent))
  await expect(onboardingClient.readConsent(new AbortController().signal)).rejects.toMatchObject({ code: 'INVALID_RESPONSE' })
  expect(send).toHaveBeenCalledTimes(1)
})

it('등록 ID를 유지하고 수정 시 애칭과 나이만 전송한다', async () => {
  const { profileClient } = await import('./profileClient')
  const signal = new AbortController().signal
  const input = { id: crypto.randomUUID(), nickname: '별', age: 5 } as const
  const response = { ...input, filter_level: 'active_protection' }
  send.mockResolvedValueOnce(Response.json(response, { status: 201 }))
  const child = await profileClient.create(input, signal)
  expect(send.mock.calls[0][1]).toMatchObject({ method: 'POST', body: JSON.stringify(input) })
  expect(child.filterLevel).toBe('active_protection')
  send.mockResolvedValueOnce(Response.json({ ...response, age: 7 }))
  const updated = await profileClient.update(input.id, { ...child, age: 7 }, signal)
  expect(updated.age).toBe(7)
  expect(send.mock.calls[1][1]).toMatchObject({ method: 'PATCH', body: JSON.stringify({ nickname: '별', age: 7 }) })
  send.mockResolvedValueOnce(new Response(null, { status: 204 }))
  expect(await profileClient.remove(input.id, signal)).toBe('deleted')
  expect(send.mock.calls[2][1]?.method).toBe('DELETE')
  for (const [url] of send.mock.calls.slice(1)) expect(String(url)).toBe('http://localhost:8000/v1/children/' + input.id)
})

it.each([
  [5, 'active_protection'],
  [6, 'balanced_protection'],
  [7, 'balanced_protection'],
] as const)('등록 재시도 중 %i세로 변경하면 PATCH 한 번에 기본 안전 단계까지 보낸다', async (age, level) => {
  const { profileClient } = await import('./profileClient')
  const fields = { nickname: '달', age }
  const body = { ...fields, filter_level: level }
  send.mockResolvedValueOnce(Response.json({ id: childId, ...body }))
  await profileClient.update(childId, { ...fields, applyAgeDefault: true }, new AbortController().signal)
  expect(send).toHaveBeenCalledTimes(1)
  expect(send.mock.calls[0][1]).toMatchObject({ method: 'PATCH', body: JSON.stringify(body) })
})

it('등록 복구 응답의 안전 단계가 새 나이와 맞지 않으면 저장 완료로 받아들이지 않는다', async () => {
  const { profileClient } = await import('./profileClient')
  const fields = { nickname: '별', age: 5, applyAgeDefault: true } as const
  send.mockResolvedValueOnce(Response.json({ id: childId, nickname: '별', age: 5, filter_level: 'balanced_protection' }))
  await expect(profileClient.update(childId, fields, new AbortController().signal)).rejects.toMatchObject({ code: 'INVALID_RESPONSE' })
})

it.each([400, 401, 403, 404, 422, 429])('프로필 삭제를 거절한 %i 응답은 실패로 구분한다', async status => {
  const { profileClient } = await import('./profileClient')
  send.mockResolvedValueOnce(Response.json({ code: 'INVALID_REQUEST' }, { status }))
  expect(await profileClient.remove(childId, new AbortController().signal)).toBe('failed')
})

it.each(['VITE_API_BASE_URL', 'VITE_TEST_TOKEN'])('%s 누락으로 전송하지 못한 삭제는 실패로 구분한다', async key => {
  vi.stubEnv(key, '')
  const { profileClient } = await import('./profileClient')
  expect(await profileClient.remove(childId, new AbortController().signal)).toBe('failed')
  expect(send).not.toHaveBeenCalled()
})

it('프로필 삭제 거절과 결과를 알 수 없는 응답을 구분한다', async () => {
  const { profileClient } = await import('./profileClient')
  const signal = new AbortController().signal
  send.mockResolvedValueOnce(Response.json({ code: 'INTERNAL_ERROR' }, { status: 500 }))
  await expect(profileClient.remove(childId, signal)).rejects.toMatchObject({ status: 500 })
  send.mockResolvedValueOnce(Response.json({}))
  await expect(profileClient.remove(childId, signal)).rejects.toMatchObject({ code: 'INVALID_RESPONSE' })
})

it('잘못된 삭제 경로와 다른 아이의 저장 응답을 거부한다', async () => {
  const { profileClient } = await import('./profileClient')
  const signal = new AbortController().signal
  expect(await profileClient.remove('../account', signal)).toBe('failed')
  expect(send).not.toHaveBeenCalled()
  const fields = { nickname: '별', age: 5 } as const
  send.mockResolvedValueOnce(Response.json({ ...fields, id: crypto.randomUUID(), filter_level: 'active_protection' }))
  await expect(profileClient.update(crypto.randomUUID(), fields, signal)).rejects.toMatchObject({ code: 'INVALID_RESPONSE' })
})

it('W-23은 선택한 자녀의 안전 단계만 저장하고 그 자녀의 누계 두 값만 읽는다', async () => {
  const { safetyClient } = await import('./profileClient')
  const signal = new AbortController().signal
  const id = crypto.randomUUID()
  const path = 'http://localhost:8000/v1/children/' + id
  for (const level of ['active_protection', 'balanced_protection', 'respect_imagination'] as const) {
    send.mockResolvedValueOnce(Response.json({ id, nickname: '별', age: 5, filter_level: level }))
    await safetyClient.saveLevel(id, level, signal)
    const [url, options] = send.mock.lastCall!
    expect(String(url)).toBe(path)
    expect(options?.method).toBe('PATCH')
    expect(JSON.parse(String(options?.body))).toEqual({ filter_level: level })
  }
  send.mockResolvedValueOnce(Response.json({ softened: 3, blocked: 1, extra: '무시' }))
  await expect(safetyClient.summary(id, signal)).resolves.toEqual({ softened: 3, blocked: 1 })
  expect(String(send.mock.lastCall![0])).toBe(path + '/safety-summary')
  expect(send.mock.lastCall![1]?.method ?? 'GET').toBe('GET')
  send.mockResolvedValueOnce(Response.json({ softened: 0, blocked: 0 }))
  await expect(safetyClient.summary(id, signal)).resolves.toEqual({ softened: 0, blocked: 0 })
})

it.each([null, {}, { softened: 1 }, { softened: -1, blocked: 0 }, { softened: 0, blocked: 0.5 },
  { softened: '3', blocked: 0 }])('W-23 잘못된 누계 %j를 0건으로 처리하지 않는다', async data => {
  const { safetyClient } = await import('./profileClient')
  send.mockResolvedValueOnce(Response.json(data))
  await expect(safetyClient.summary(crypto.randomUUID(), new AbortController().signal))
    .rejects.toMatchObject({ code: 'INVALID_RESPONSE' })
})

it('W-23은 경로와 저장 응답을 검증하고 명확한 거절과 응답 유실을 구별한다', async () => {
  const { safetyClient } = await import('./profileClient')
  const signal = new AbortController().signal
  const id = crypto.randomUUID()
  const save = () => safetyClient.saveLevel(id, 'active_protection', signal)
  await expect(safetyClient.summary('../account', signal)).rejects.toMatchObject({ code: 'INVALID_REQUEST' })
  await expect(safetyClient.saveLevel('bad', 'active_protection', signal)).rejects.toMatchObject({ code: 'INVALID_REQUEST' })
  expect(send).not.toHaveBeenCalled()
  const child = { id, nickname: '별', age: 5, filter_level: 'active_protection' }
  for (const invalid of [{ ...child, id: crypto.randomUUID() }, { ...child, filter_level: 'balanced_protection' }]) {
    send.mockResolvedValueOnce(Response.json(invalid))
    await expect(save()).rejects.toMatchObject({ code: 'INVALID_RESPONSE' })
  }
  send.mockResolvedValueOnce(Response.json({ code: 'INVALID_REQUEST' }, { status: 400 }))
  await expect(save()).resolves.toBe('failed')
  send.mockRejectedValueOnce(new TypeError('offline'))
  await expect(save()).rejects.toMatchObject({ code: 'NETWORK_ERROR' })
})

it('이전 세션의 늦은 401로 새 로그인 세션을 만료시키지 않는다', async () => {
  const { apiRequest } = await import('./request')
  const { startSession, currentProvider } = await import('./access')
  let finish!: (response: Response) => void
  send.mockReturnValueOnce(new Promise(resolve => { finish = resolve }))
  const pending = apiRequest('/v1/children')
  startSession('synthetic-next', '테스트')
  finish(Response.json({ code: 'LOGIN_REQUIRED' }, { status: 401 }))
  await expect(pending).rejects.toMatchObject({ code: 'LOGIN_REQUIRED' })
  expect(currentProvider()).toBe('테스트')
})

it('이전 세션의 늦은 자녀 목록은 새 세션에 전달하지 않는다', async () => {
  const { apiRequest } = await import('./request')
  const { startSession } = await import('./access')
  let finish!: (response: Response) => void
  send.mockReturnValueOnce(new Promise(resolve => { finish = resolve }))
  const pending = apiRequest('/v1/children')
  startSession('synthetic-next', '테스트')
  finish(Response.json({ children: [] }))
  await expect(pending).rejects.toMatchObject({ code: 'LOGIN_REQUIRED' })
})

it('알림은 토큰을 담아 열고, 연결된 뒤에는 9초가 지나도 끊지 않는다', async () => {
  vi.useFakeTimers()
  const { apiStream } = await import('./request')
  let to!: ReadableStreamDefaultController<Uint8Array>
  send.mockResolvedValueOnce(new Response(new ReadableStream({ start(controller) { to = controller } })))
  const body = await apiStream('/v1/children/a/events', new AbortController().signal)
  const [, init] = send.mock.calls[0]
  expect(new Headers(init?.headers).get('Authorization')).toBe('Bearer synthetic')
  await vi.advanceTimersByTimeAsync(60_000)
  expect(init?.signal?.aborted).toBe(false)
  to.enqueue(new Uint8Array([1]))
  expect((await body.getReader().read()).value).toEqual(new Uint8Array([1]))
  send.mockResolvedValueOnce(Response.json({ code: 'NOT_FOUND' }, { status: 404 }))
  await expect(apiStream('/v1/children/a/events', new AbortController().signal)).rejects.toMatchObject({ code: 'NOT_FOUND', status: 404 })
})
