import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { apiRequest } from '../../api/request'
import { voiceClient } from './voiceClient'

vi.mock('../../api/request', async importOriginal => {
  const actual = await importOriginal<typeof import('../../api/request')>()
  return { ...actual, apiRequest: vi.fn() }
})

const id = '11111111-1111-4111-8111-111111111111'
const voice = { id, label: '엄마', status: 'registering', preview_url: null }
const consent = { agreed: true, version: '2026-12', latest_version: '2026-12', agreed_at: null }
const request = vi.mocked(apiRequest)

beforeEach(() => request.mockReset())
afterEach(() => vi.unstubAllGlobals())

test('목소리 동의와 목록을 함께 읽고 미동의면 목록을 호출하지 않는다', async () => {
  request.mockResolvedValueOnce(consent).mockResolvedValueOnce({ voices: [voice] })
  await expect(voiceClient.read(new AbortController().signal)).resolves.toEqual({ consented: true, voices: [voice] })
  expect(request.mock.calls.map(call => call[0])).toEqual(['/v1/consents/voice-clone', '/v1/voices'])
  request.mockClear()
  request.mockResolvedValueOnce({ ...consent, agreed: false, version: null })
  await expect(voiceClient.read(new AbortController().signal)).resolves.toEqual({ consented: false, voices: [] })
  expect(request).toHaveBeenCalledTimes(1)
})

test('명시적 동의 전에는 음성을 업로드하지 않는다', async () => {
  request.mockResolvedValueOnce({ ...consent, agreed: false, version: null })
  await expect(voiceClient.submit({ id, label: '엄마', audio: new Blob(['audio'], { type: 'audio/mp4' }) }, new AbortController().signal))
    .rejects.toMatchObject({ code: 'CONSENT_REQUIRED' })
  expect(request).toHaveBeenCalledTimes(1)
})

test('등록 응답 ID가 요청 ID와 다르면 잘못된 accepted 상태를 돌려주지 않는다', async () => {
  request.mockResolvedValueOnce(consent).mockResolvedValueOnce({ ...voice, id: '22222222-2222-4222-8222-222222222222' })
  await expect(voiceClient.submit({ id, label: '엄마', audio: new Blob(['audio'], { type: 'audio/mp4' }) }, new AbortController().signal))
    .rejects.toMatchObject({ code: 'INVALID_RESPONSE' })
  expect(request.mock.calls[1][1]?.body).toBeInstanceOf(FormData)
})

test('최신 동의 문구가 앱과 다르거나 목소리 형식이 잘못되면 등록을 열지 않는다', async () => {
  request.mockResolvedValueOnce({ ...consent, latest_version: 'new-version' })
  await expect(voiceClient.read(new AbortController().signal)).rejects.toMatchObject({ code: 'INVALID_RESPONSE' })
  request.mockResolvedValueOnce(consent).mockResolvedValueOnce({ voices: [{ ...voice, id: 'bad' }] })
  await expect(voiceClient.read(new AbortController().signal)).rejects.toMatchObject({ code: 'INVALID_RESPONSE' })
})

test('grant/revoke/delete는 PUT 응답과 204 응답을 확인한다', async () => {
  request.mockResolvedValueOnce(consent).mockResolvedValueOnce(undefined)
  await voiceClient.grant(new AbortController().signal)
  await voiceClient.revoke(new AbortController().signal)
  await voiceClient.remove(id, new AbortController().signal)
  expect(request.mock.calls.map(([path, options]) => [path, options?.method])).toEqual([
    ['/v1/consents/voice-clone', 'PUT'], ['/v1/consents/voice-clone', 'DELETE'], [`/v1/voices/${id}`, 'DELETE'],
  ])
  request.mockReset().mockResolvedValueOnce(undefined)
  await expect(voiceClient.revoke(new AbortController().signal)).resolves.toBeUndefined()
})

test('재동의가 필요한 구판 동의면 녹음 시작을 막는다', async () => {
  request.mockResolvedValueOnce({ ...consent, version: '2025-01' })
  await expect(voiceClient.begin(new AbortController().signal, vi.fn(), vi.fn())).rejects.toMatchObject({ code: 'CONSENT_REQUIRED' })
  expect(request).toHaveBeenCalledTimes(1)
})

test('retry 응답은 요청 ID와 일치해야 한다', async () => {
  request.mockResolvedValueOnce(voice)
  await expect(voiceClient.retry(id, new AbortController().signal)).resolves.toEqual(voice)
  expect(request.mock.calls[0][0]).toBe(`/v1/voices/${id}/retry`)
  request.mockReset()
  request.mockResolvedValueOnce({ ...voice, id: '22222222-2222-4222-8222-222222222222' })
  await expect(voiceClient.retry(id, new AbortController().signal)).rejects.toMatchObject({ code: 'INVALID_RESPONSE' })
})

test('서명 주소는 유지하고 예시·인증정보 포함 주소는 해당 화자의 듣기만 제한한다', async () => {
  const signed = 'https://cdn.test/audio.m4a?Expires=123'
  for (const url of ['https://user:pass@host.test/a.mp3', 'https://example.com/a', signed]) {
    request.mockResolvedValueOnce(consent).mockResolvedValueOnce({ voices: [{ ...voice, preview_url: url }] })
    const result = await voiceClient.read(new AbortController().signal)
    expect(result.voices[0].preview_url).toBe(url === signed ? signed : null)
  }
})

test('유효한 m4a만 등록하고 UUID, 라벨과 실제 파일 이름을 전송한다', async () => {
  request.mockResolvedValueOnce(consent).mockResolvedValueOnce(voice)
  await voiceClient.submit({ id, label: ' 엄마 ', audio: new Blob(['audio'], { type: 'audio/mp4' }) }, new AbortController().signal)
  const body = request.mock.calls[1][1]?.body as FormData
  expect(body.get('id')).toBe(id)
  expect(body.get('label')).toBe('엄마')
  expect((body.get('audio') as File).name).toBe('voice.m4a')
  request.mockReset().mockResolvedValueOnce(consent)
  await expect(voiceClient.submit({ id, label: '엄마', audio: new Blob(['audio'], { type: 'audio/webm' }) }, new AbortController().signal))
    .rejects.toMatchObject({ code: 'UNSUPPORTED_FILE' })
  expect(request).toHaveBeenCalledTimes(1)
})
