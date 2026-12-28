import { uuid } from '../../../api/profileClient'
import { ApiError, apiRequest } from '../../../api/request'
import type { components, paths } from '../../../api/schema'
import type { Voice, VoiceClient } from './voice'

type Schemas = components['schemas']
type Agreement = paths['/v1/consents/{kind}']['put']['requestBody']['content']['application/json']
const consent = '/v1/consents/voice-clone'

function toVoice(value: unknown): Voice {
  const voice = value as Schemas['Voice'] | null
  if (typeof voice?.id !== 'string' || !uuid.test(voice.id) || typeof voice.label !== 'string' ||
      !['registering', 'ready', 'failed'].includes(voice.status)) throw new ApiError('INVALID_RESPONSE')
  return { id: voice.id, label: voice.label, status: voice.status, preview_url: previewUrl(voice.preview_url) }
}

function previewUrl(value: string | null) {
  if (typeof value !== 'string' || !URL.canParse(value)) return null
  const { protocol, hostname } = new URL(value)
  // 서버의 예시 목소리에는 들을 수 없는 example.com 주소가 들어 있다
  return protocol === 'https:' && hostname !== 'example.com' ? value : null
}

async function send(path: `/v1/${string}`, method: 'DELETE', signal: AbortSignal) {
  if (await apiRequest(path, { method, signal }) !== undefined) throw new ApiError('INVALID_RESPONSE')
}

function voicePath(id: string): `/v1/voices/${string}` {
  if (!uuid.test(id)) throw new ApiError('INVALID_REQUEST')
  return `/v1/voices/${id}`
}

export const voiceClient: VoiceClient = {
  // 서버가 아직 녹음을 받지 못하고, 동의 문구도 정해지지 않았다
  canRegister: false,
  consentText: '',
  reading: '',

  async read(signal) {
    const [agreement, list] = await Promise.all([
      apiRequest(consent, { signal }) as Promise<Schemas['Consent']>,
      apiRequest('/v1/voices', { signal }) as Promise<Schemas['VoiceList']>,
    ])
    if (typeof agreement?.agreed !== 'boolean' || !Array.isArray(list?.voices)) throw new ApiError('INVALID_RESPONSE')
    return { consented: agreement.agreed, voices: list.voices.map(toVoice) }
  },
  async grant(signal) {
    await apiRequest(consent, { method: 'PUT', body: { version: '2026-12' } satisfies Agreement, signal })
  },
  revoke: signal => send(consent, 'DELETE', signal),
  remove: async (id, signal) => send(voicePath(id), 'DELETE', signal),
  retry: async (id, signal) => toVoice(await apiRequest(`${voicePath(id)}/retry`, { method: 'POST', signal })),
  submit: () => Promise.reject(new ApiError('INVALID_REQUEST')),
  begin: async () => null,
}
