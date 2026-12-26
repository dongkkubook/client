import { ApiError, apiRequest } from '../../api/request'
import type { paths } from '../../api/schema'
import { uuid } from './profileClient'
import { beginVoiceRecording } from './voiceRecording'
import type { Voice, VoiceClient, VoiceLibrary } from './voice'

type Consent = paths['/v1/consents/{kind}']['get']['responses'][200]['content']['application/json']
type VoiceList = paths['/v1/voices']['get']['responses'][200]['content']['application/json']
type ServerVoice = paths['/v1/voices']['post']['responses'][201]['content']['application/json']
const consentVersion = '2026-12'
const reading = '안녕하세요. 오늘은 어떤 이야기를 함께 읽어 볼까요?'

function invalid(): never { throw new ApiError('INVALID_RESPONSE') }
function parseVoice(value: unknown): Voice {
  const voice = value as ServerVoice | null
  if (!voice || typeof voice.id !== 'string' || !uuid.test(voice.id) ||
      typeof voice.label !== 'string' || !voice.label.trim() ||
      !['registering', 'ready', 'failed'].includes(voice.status) ||
      !(voice.preview_url === null || typeof voice.preview_url === 'string')) return invalid()
  return { id: voice.id, label: voice.label, status: voice.status, preview_url: voice.preview_url && safePreview(voice.preview_url) ? voice.preview_url : null }
}

function safePreview(value: string): boolean {
  try {
    const url = new URL(value)
    return url.protocol === 'https:' && !url.username && !url.password &&
      !url.hash &&
      url.hostname !== 'example.com' && !url.hostname.endsWith('.example.com')
  } catch { return false }
}

async function currentConsent(signal: AbortSignal): Promise<boolean> {
  const consent = await apiRequest('/v1/consents/voice-clone', { signal }) as Consent
  if (!consent || typeof consent.agreed !== 'boolean' || consent.latest_version !== consentVersion ||
      (consent.agreed && !consent.version)) return invalid()
  return consent.agreed && consent.version === consentVersion && consent.latest_version === consentVersion
}

export const voiceClient: VoiceClient = {
  consentText: '부모 목소리를 등록해 동화 낭독에 사용합니다. 외부 음성 처리에 사용되며 재학습에 사용되지 않고, 언제든 동의를 철회할 수 있습니다.',
  reading,
  async read(signal): Promise<VoiceLibrary> {
    if (!await currentConsent(signal)) return { consented: false, voices: [] }
    const data = await apiRequest('/v1/voices', { signal }) as VoiceList
    if (!data || !Array.isArray(data.voices)) return invalid()
    const voices = data.voices.map(parseVoice)
    if (new Set(voices.map(voice => voice.id)).size !== voices.length) return invalid()
    return { consented: true, voices }
  },
  async grant(signal) {
    const result = await apiRequest('/v1/consents/voice-clone', { method: 'PUT', body: { version: consentVersion }, signal }) as Consent
    if (!result || result.agreed !== true || result.version !== consentVersion || result.latest_version !== consentVersion ||
        !(result.agreed_at === null || (typeof result.agreed_at === 'string' && !Number.isNaN(Date.parse(result.agreed_at))))) invalid()
  },
  async revoke(signal) {
    const result = await apiRequest('/v1/consents/voice-clone', { method: 'DELETE', signal })
    if (result !== undefined) invalid()
  },
  async remove(id, signal) {
    if (!uuid.test(id)) invalid()
    const result = await apiRequest(`/v1/voices/${id}`, { method: 'DELETE', signal })
    if (result !== undefined) invalid()
  },
  async submit(sample, signal) {
    if (!uuid.test(sample.id) || !sample.label.trim() || !sample.audio.size) invalid()
    if (!await currentConsent(signal)) throw new ApiError('CONSENT_REQUIRED')
    if (sample.audio.type.split(';')[0] !== 'audio/mp4') throw new ApiError('UNSUPPORTED_FILE')
    const body = new FormData()
    body.set('id', sample.id)
    body.set('label', sample.label.trim())
    body.set('audio', sample.audio, 'voice.m4a')
    const saved = parseVoice(await apiRequest('/v1/voices', { method: 'POST', body, signal }))
    if (saved.id !== sample.id || saved.label !== sample.label.trim()) return invalid()
    return saved
  },
  async retry(id, signal) {
    if (!uuid.test(id)) invalid()
    const saved = parseVoice(await apiRequest(`/v1/voices/${id}/retry`, { method: 'POST', signal }))
    if (saved.id !== id) return invalid()
    return saved
  },
  async begin(signal, meter, interrupted) {
    if (!await currentConsent(signal)) throw new ApiError('CONSENT_REQUIRED')
    return beginVoiceRecording(signal, meter, interrupted)
  },
}
