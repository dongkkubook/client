export interface Voice {
  id: string
  label: string
  status: 'registering' | 'ready' | 'failed'
  preview_url: string | null
}

export interface VoiceLibrary {
  consented: boolean
  voices: readonly Voice[]
}

export type Sample = { id: string; label: string; audio: Blob }
export type Meter = { level: number; progress: number }
export interface Recording {
  finish(): Promise<Blob | 'silent' | 'noisy'>
}

/** 계정 단위. read는 voice-clone 동의와 목록을 함께 확인한다. */
export interface VoiceClient {
  /** false면 새 목소리 등록과 동의 받기를 막고 준비 중이라고 알린다 */
  canRegister?: boolean
  consentText: string
  reading: string
  read(signal: AbortSignal): Promise<VoiceLibrary>
  grant(signal: AbortSignal): Promise<void>
  revoke(signal: AbortSignal): Promise<void>
  remove(id: string, signal: AbortSignal): Promise<void>
  submit(sample: Sample, signal: AbortSignal): Promise<Voice>
  retry(id: string, signal: AbortSignal): Promise<Voice>
  /** 권한 거부 시 null. abort 시 권한 대기와 마이크를 해제한다. */
  begin(signal: AbortSignal, meter: (value: Meter) => void, interrupted: () => void): Promise<Recording | null>
}
