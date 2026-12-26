import { ApiError } from '../../api/request'
import { useEffectEvent, useEffect, useRef, useState } from 'react'
import { PaperModal } from '../../components/paper'
import { createId } from './createId'
import { useVoicePlayback } from './useVoicePlayback'
import type { Meter, Recording, Sample, Voice, VoiceClient } from './voice'

interface Props {
  client: VoiceClient
  onCancel: () => void
  onSaved: (voice: Voice) => void
}

type Phase = 'setup' | 'permission' | 'denied' | 'recording' | 'finishing' | 'preview' | 'sending'
const button = 'h-16 min-w-44 rounded-2xl px-6 text-xl disabled:opacity-50'
const primary = 'parent-btn-green ' + button
const secondary = 'parent-btn-cream ' + button

export function VoiceRecorder({ client, onCancel, onSaved }: Props) {
  const [phase, setPhase] = useState<Phase>('setup')
  const [speaker, setSpeaker] = useState('')
  const [name, setName] = useState('')
  const [error, setError] = useState('')
  const [discard, setDiscard] = useState(false)
  const [meter, setMeter] = useState<Meter>({ level: 0, progress: 0 })
  const [sample, setSample] = useState<Sample | null>(null)
  const modal = useRef<HTMLElement>(null)
  const request = useRef<AbortController | null>(null)
  const recorder = useRef<Recording | null>(null)
  const url = useRef('')
  const playback = useVoicePlayback()
  const label = speaker === '직접 입력' ? name.trim() : speaker
  const busy = phase === 'sending' || phase === 'finishing'
  const live = phase === 'recording' || phase === 'finishing'

  useEffect(() => {
    if (!sample) return
    url.current = URL.createObjectURL(sample.audio)
    return () => URL.revokeObjectURL(url.current)
  }, [sample])

  function release() {
    request.current?.abort()
    request.current = null
    recorder.current = null
  }

  function interrupt() {
    release()
    setPhase('setup')
    setError('녹음이 중단됐어요. 다시 시작해 주세요.')
  }

  const onHidden = useEffectEvent(interrupt)
  useEffect(() => {
    function hide() {
      if (document.hidden && (live || phase === 'permission')) onHidden()
    }
    document.addEventListener('visibilitychange', hide)
    return () => document.removeEventListener('visibilitychange', hide)
  }, [live, phase])
  useEffect(() => {
    modal.current?.focus()
    return release
  }, [])

  async function start() {
    if (!label || busy || phase === 'permission') return
    playback.stop()
    release()
    setSample(null)
    setError('')
    setMeter({ level: 0, progress: 0 })
    setPhase('permission')
    const controller = new AbortController()
    request.current = controller
    const { signal } = controller
    try {
      const session = await client.begin(signal, frame => {
        if (!signal.aborted) setMeter(frame)
      }, () => { if (!signal.aborted) interrupt() })
      if (signal.aborted) return
      if (!session) {
        release()
        setError('기기 설정에서 마이크를 허용한 뒤 다시 확인해 주세요.')
        return setPhase('denied')
      }
      recorder.current = session
      setPhase('recording')
    } catch {
      if (!signal.aborted) interrupt()
    }
  }

  async function finish() {
    const signal = request.current?.signal
    if (!signal || !recorder.current || busy) return
    const active = recorder.current
    recorder.current = null
    setPhase('finishing')
    try {
      const result = await active.finish()
      if (signal.aborted) return
      release()
      if (typeof result === 'string' || !result.size) {
        setPhase('setup')
        return setError(result === 'noisy' ? '주변이 시끄러워요. 조용한 곳에서 다시 녹음해 주세요.' :
          '목소리가 들리지 않아요. 다시 녹음해 주세요.')
      }
      setSample({ id: createId(), label, audio: result })
      setPhase('preview')
    } catch {
      if (!signal.aborted) interrupt()
    }
  }

  async function send() {
    if (!sample || request.current) return
    playback.stop()
    setError('')
    setPhase('sending')
    const controller = new AbortController()
    request.current = controller
    try {
      const saved = await client.submit(sample, controller.signal)
      if (!controller.signal.aborted) onSaved(saved)
    } catch (error) {
      if (!controller.signal.aborted) {
        if (error instanceof ApiError && error.code === 'UNSUPPORTED_FILE') {
          setError('이 기기의 녹음 형식은 아직 등록할 수 없어요.')
        } else if (error instanceof ApiError && error.code === 'CONSENT_REQUIRED') {
          setError('목소리 등록을 취소한 뒤 동의 여부를 다시 확인해 주세요.')
        } else setError('보내지 못했어요. 녹음한 목소리를 다시 보내 주세요.')
        setPhase('preview')
      }
    } finally {
      if (!controller.signal.aborted) request.current = null
    }
  }

  function cancel() {
    if (busy) return
    playback.stop()
    if (live || phase === 'permission') {
      release()
      setPhase('setup')
      setError('녹음을 멈췄어요. 다시 시작할 수 있어요.')
    } else if (sample || speaker) setDiscard(true)
    else onCancel()
  }

  return <>
    <section ref={modal} tabIndex={-1} role="dialog" aria-modal="true" aria-label="새 목소리 등록" inert={discard}
      data-screen={sample ? 'W-22B' : live ? 'W-22' : 'W-22A'}
      className="absolute inset-0 z-10 outline-none flex flex-col items-center rounded-3xl bg-[var(--paper-cream)] px-12 py-9 text-center"
      onKeyDown={e => { if (e.key === 'Escape' && !e.nativeEvent.isComposing) cancel() }}>
      <h2 className="text-[34px] font-black">{sample ? '녹음한 목소리를 확인해 주세요' : live ? '녹음하고 있어요' : '누구의 목소리인가요?'}</h2>
      {!sample && !live ? <fieldset disabled={phase === 'permission'} className="mt-7 flex items-center gap-4">
        {['엄마', '아빠', '직접 입력'].map(value => <button key={value} aria-pressed={speaker === value}
          className={secondary + ' aria-pressed:ring-4 aria-pressed:ring-[var(--paper-green)]'}
          onClick={() => setSpeaker(value)}>{value}</button>)}
        {speaker === '직접 입력' && <input aria-label="화자 이름" value={name} onChange={e => setName(e.target.value)}
          className="h-16 w-56 rounded-2xl border-2 bg-white px-4 text-xl" placeholder="이름을 적어 주세요" />}
      </fieldset> : <p className="mt-5 max-w-full truncate text-2xl">{label} 목소리</p>}
      <div className="mt-8 w-full rounded-3xl bg-white px-9 py-7">
        <p className="text-lg text-[var(--parent-subtext-muted)]">{sample ? '녹음한 문장' : '아래 문장을 편안한 목소리로 읽어 주세요.'}</p>
        <p className="mt-3 max-h-32 overflow-auto break-keep text-[28px] leading-10">{client.reading}</p>
      </div>
      {live && <div className="mt-5 w-full">
        <div aria-hidden className="flex h-20 items-center justify-center gap-2">
          {Array.from({ length: 41 }, (_, i) => <span key={i} className="w-2 rounded-full bg-[var(--paper-green)] transition-[height]"
            style={{ height: 6 + 66 * meter.level * Math.abs(Math.cos(i * 1.3 + meter.progress * 15)) }} />)}
        </div>
        <progress aria-label="녹음 진행률" className="mt-3 h-3 w-3/4 accent-[var(--paper-green)]" value={meter.progress} max={1} />
      </div>}
      {sample && <button className={secondary + ' mt-9'} disabled={busy} onClick={() => playback.toggle(sample.id, url.current)}>
        {playback.playing ? '■ 그만 듣기' : '▶ 들어 보기'}</button>}
      {(error || playback.failed) && <p role="alert" className="mt-6 text-xl text-[var(--parent-danger-ink)]">
        {playback.failed ? '재생할 수 없어요. 다시 들어 보거나 녹음해 주세요.' : error}</p>}
      <div className="mt-auto flex gap-6">
        <button className={secondary} disabled={busy} onClick={cancel}>{live || phase === 'permission' ? '녹음 취소' : '취소'}</button>
        {(live || sample) && <button className={secondary} disabled={busy} onClick={start}>다시 녹음</button>}
        {sample ? <button className={primary} disabled={busy} onClick={send}>{busy ? '보내는 중…' : error ? '다시 보내기' : '등록하기'}</button> :
          live ? <button className={primary} disabled={busy} onClick={finish}>마치기</button> :
            <button disabled={!label || !client.reading.trim() || phase === 'permission'} className={primary} onClick={start}>
              {phase === 'permission' ? '권한 확인 중…' : phase === 'denied' ? '권한 다시 확인' : '녹음 시작'}</button>}
      </div>
    </section>
    <PaperModal open={discard} title="목소리 등록을 그만둘까요?" description="입력한 내용과 녹음은 저장되지 않아요."
      confirmLabel="그만두기" cancelLabel="계속 편집" onConfirm={onCancel} onCancel={() => setDiscard(false)} />
  </>
}
