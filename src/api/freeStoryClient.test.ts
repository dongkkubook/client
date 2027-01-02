// @vitest-environment node
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

const send = vi.fn<typeof fetch>()
const childId = '00000000-0000-4000-8000-000000000001'
const id = '00000000-0000-4000-8000-000000000002'
const sceneId = '00000000-0000-4000-8000-000000000003'
const assetId = '00000000-0000-4000-8000-000000000004'
const signal = new AbortController().signal

beforeEach(() => {
  vi.stubEnv('VITE_API_BASE_URL', 'http://localhost:8000')
  vi.stubEnv('VITE_TEST_TOKEN', 'synthetic')
  vi.stubGlobal('fetch', send)
})
afterEach(() => {
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
  vi.resetModules()
  send.mockReset()
})

it('uploads a drawing with its id, returns accepted asset ids, and maps retry to null', async () => {
  const { freeStoryClient } = await import('./freeStoryClient')
  send.mockResolvedValueOnce(Response.json({ result: 'accepted', asset_id: assetId }))
    .mockResolvedValueOnce(Response.json({ result: 'retry', asset_id: null }))
  const png = new Blob(['synthetic'], { type: 'image/png' })
  await expect(freeStoryClient.upload(childId, id, png, signal)).resolves.toBe(assetId)
  const [url, init] = send.mock.calls[0]
  expect(String(url)).toBe(`http://localhost:8000/v1/children/${childId}/drawings`)
  expect(init?.method).toBe('POST')
  expect(init?.body).toBeInstanceOf(FormData)
  expect((init?.body as FormData).get('id')).toBe(id)
  expect((init?.body as FormData).get('drawing')).toBeInstanceOf(Blob)
  expect(await freeStoryClient.upload(childId, id, png, signal)).toBeNull()
})

it('starts a free story with one selected hero source and filters relay stories from lists', async () => {
  const { freeStoryClient } = await import('./freeStoryClient')
  const story = { id, kind: 'free', relay: null, status: 'in_progress', outline: ['watch'],
    current_scene: { id: sceneId, scene_no: 1, status: 'ready' } }
  send.mockResolvedValueOnce(Response.json(story)).mockResolvedValueOnce(Response.json(story))
    .mockResolvedValueOnce(Response.json({ stories: [
      { id, kind: 'free', title: null, status: 'in_progress', is_relay: false },
      { id: sceneId, kind: 'free', title: 'relay', status: 'in_progress', is_relay: true },
    ] }))
  await freeStoryClient.start(childId, id, '별이', undefined, signal)
  let body = JSON.parse(String(send.mock.calls[0][1]?.body))
  expect(body).toMatchObject({ kind: 'free', with_mascot: false, default_hero: true, hero_name: '별이' })
  expect(body).not.toHaveProperty('hero_asset_id')
  await freeStoryClient.start(childId, id, '별이', assetId, signal)
  body = JSON.parse(String(send.mock.calls[1][1]?.body))
  expect(body).toMatchObject({ kind: 'free', with_mascot: false, hero_asset_id: assetId, hero_name: '별이' })
  expect(body).not.toHaveProperty('default_hero')
  await expect(freeStoryClient.list(childId, 'in_progress', signal)).resolves.toEqual([
    { id, title: null, status: 'in_progress' },
  ])
  expect(String(send.mock.calls[2][0])).toContain('?status=in_progress&kind=free')
})

it('maps book pages into ready scenes while preserving page content', async () => {
  const { freeStoryClient } = await import('./freeStoryClient')
  const page = { scene_id: sceneId, scene_no: 2, lines: ['바다가 반짝였어요.'], narration: { status: 'ready' },
    background: { prefab_key: 'sea', url: null }, bgm_mood: 'calm', action_effects: ['wave'], actors: [{ id: assetId }] }
  send.mockResolvedValueOnce(Response.json({ id, pages: [page] }))
  await expect(freeStoryClient.book(id, signal)).resolves.toEqual([{
    id: sceneId, scene_no: 2, status: 'ready', question: null, lines: page.lines, narration: page.narration,
    background: page.background, actors: page.actors, bgm_mood: page.bgm_mood, action_effects: page.action_effects,
  }])
})

it('keeps scene answer results and uses a long timeout for answers', async () => {
  const { freeStoryClient } = await import('./freeStoryClient')
  send.mockResolvedValueOnce(Response.json({ result: 'accepted' }))
  await expect(freeStoryClient.answer(sceneId, { keyword: '고래' }, signal)).resolves.toBe('accepted')
  expect(send.mock.calls[0][1]?.signal?.aborted).toBe(false)
})

it('rejects invalid identifiers and malformed free story responses', async () => {
  const { freeStoryClient } = await import('./freeStoryClient')
  await expect(freeStoryClient.get('../bad', signal)).rejects.toMatchObject({ code: 'INVALID_REQUEST' })
  expect(send).not.toHaveBeenCalled()
  send.mockResolvedValueOnce(Response.json({ id, kind: 'free', relay: { participants: [] },
    status: 'completed', outline: [], current_scene: null }))
  await expect(freeStoryClient.get(id, signal)).rejects.toMatchObject({ code: 'INVALID_RESPONSE' })
})

it('preserves safe speech and uses the server keyword for long or softened speech', async () => {
  const { hearPlayIdea } = await import('./storyClient')
  const audio = new Blob(['synthetic'], { type: 'audio/webm' })
  for (const transcript of ['날개를 달고 점프할래', '가'.repeat(51), null]) {
    send.mockResolvedValueOnce(Response.json({ result: 'accepted', transcript, keyword: '날개' }))
    const heard = await hearPlayIdea(sceneId, audio, signal)
    expect(heard).toBe(transcript && transcript.length <= 50 ? transcript : '날개')
    const [url, init] = send.mock.calls.at(-1)!
    expect(String(url)).toBe(`http://localhost:8000/v1/scenes/${sceneId}/speech`)
    expect((init?.body as FormData).get('again')).toBe('false')
  }
})

it('rejects oversized answers and a mismatched book before rendering', async () => {
  const { freeStoryClient } = await import('./freeStoryClient')
  await expect(freeStoryClient.answer(sceneId, { keyword: '가'.repeat(51) }, signal)).rejects.toMatchObject({ status: 422 })
  expect(send).not.toHaveBeenCalled()
  send.mockResolvedValueOnce(Response.json({ id: childId, pages: [] }))
  await expect(freeStoryClient.book(id, signal)).rejects.toMatchObject({ code: 'INVALID_RESPONSE' })
})
