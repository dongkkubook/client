import { useEffect, useEffectEvent, useRef, useState } from 'react'
import { PaperModal } from '../../components/paper'
import { useSession } from '../../stores/session'
import { VoiceRecorder } from './VoiceRecorder'
import { useVoicePlayback } from './useVoicePlayback'
import type { Voice, VoiceClient, VoiceLibrary } from './voice'

interface Props {
  client: VoiceClient
  library: VoiceLibrary | null
  acceptVoice?: (voice: Voice, confirmedWrite?: boolean) => boolean
  onChange: (next: VoiceLibrary | null) => void
  recording: boolean
  setRecording: (value: boolean) => void
}

type Action = 'grant' | 'revoke' | { kind: 'remove' | 'retry'; voice: Voice }
const cream = 'parent-btn-cream rounded-2xl px-5 h-14 text-xl'
const danger = 'text-[var(--parent-danger-ink)]'
const muted = 'text-lg text-[var(--parent-subtext-muted)]'

export function VoiceManagement({ client, library, acceptVoice, onChange, recording, setRecording }: Props) {
  const [checking, setChecking] = useState(true)
  const [checked, setChecked] = useState(false)
  const [dialog, setDialog] = useState<Voice | 'revoke' | null>(null)
  const [pending, setPending] = useState(false)
  const [pollRetry, setPollRetry] = useState(0)
  const [readError, setReadError] = useState(false)
  const [failure, setFailure] = useState<Action | null>(null)
  const [notice, setNotice] = useState('')
  const read = useRef<AbortController | null>(null)
  const write = useRef<AbortController | null>(null)
  const playback = useVoicePlayback()
  const selected = useSession(s => s.voiceId)
  const voices = library?.consented ? library.voices : []
  const revoke = dialog === 'revoke'

  function apply(next: VoiceLibrary) {
    const voicesInScope = acceptVoice ? next.voices.filter(voice => acceptVoice(voice)) : next.voices
    const available = next.consented ? voicesInScope : []
    const ready = (id: unknown) => available.some(v => v.id === id && v.status === 'ready')
    if (!ready(useSession.getState().voiceId)) useSession.setState({ voiceId: null })
    if (playback.playing && !ready(playback.playing)) playback.stop()
    if (voices.some(v => v.status === 'registering' && ready(v.id))) setNotice('목소리 등록을 마쳤어요.')
    onChange({ ...next, voices: available })
  }

  async function refresh(background = false) {
    if (write.current) return
    read.current?.abort()
    const controller = new AbortController()
    read.current = controller
    if (!background) setChecking(true)
    setReadError(false)
    try {
      const result = await client.read(controller.signal)
      if (!controller.signal.aborted) apply(result)
    } catch {
      if (controller.signal.aborted) return
      if (background && library) {
        setPollRetry(count => count + 1)
        return
      }
      playback.stop()
      setReadError(true)
    } finally {
      if (!controller.signal.aborted) setChecking(false)
    }
  }

  const load = useEffectEvent(refresh)
  useEffect(() => {
    void load()
    return () => {
      read.current?.abort()
      write.current?.abort()
    }
  }, [client])

  useEffect(() => {
    if (checking || recording || pending || dialog || readError || !library?.consented || !library.voices.some(v => v.status === 'registering')) return
    const timer = setTimeout(() => load(true), 3000)
    return () => clearTimeout(timer)
  }, [library, pending, recording, dialog, readError, checking, pollRetry])

  useEffect(() => {
    if (!notice) return
    const timer = setTimeout(() => setNotice(''), 3000)
    return () => clearTimeout(timer)
  }, [notice])

  function upsert(voice: Voice) {
    if (acceptVoice?.(voice, true) === false) return
    const updated = voices.some(v => v.id === voice.id)
      ? voices.map(v => v.id === voice.id ? voice : v) : [voice, ...voices]
    apply({ consented: true, voices: updated })
    if (voice.status === 'ready') setNotice('목소리 등록을 마쳤어요.')
  }

  async function run(action: Action) {
    if (write.current) return
    read.current?.abort()
    playback.stop()
    const controller = new AbortController()
    const { signal } = controller
    write.current = controller
    setPending(true)
    setFailure(null)
    setNotice('')
    try {
      if (action === 'grant') {
        await client.grant(signal)
        signal.throwIfAborted()
        const saved = await client.read(signal)
        signal.throwIfAborted()
        if (!saved.consented) throw new Error('voice-clone')
        apply(saved)
        setChecked(false)
      } else if (action === 'revoke') {
        await client.revoke(signal)
        signal.throwIfAborted()
        apply({ consented: false, voices: [] })
        setChecked(false)
        setNotice('동의를 철회했어요.')
      } else if (action.kind === 'remove') {
        await client.remove(action.voice.id, signal)
        signal.throwIfAborted()
        apply({ consented: true, voices: voices.filter(v => v.id !== action.voice.id) })
        setNotice('목소리를 삭제했어요.')
      } else {
        const result = await client.retry(action.voice.id, signal)
        signal.throwIfAborted()
        upsert(result)
      }
      setDialog(null)
    } catch {
      if (!signal.aborted) setFailure(action)
    } finally {
      write.current = null
      if (!signal.aborted) setPending(false)
    }
  }

  function open(target: Voice | 'revoke' | 'record') {
    playback.stop()
    read.current?.abort()
    setFailure(null)
    setNotice('')
    if (target === 'record') setRecording(true)
    else setDialog(target)
  }

  if (recording) return <VoiceRecorder client={client} onCancel={() => setRecording(false)}
    onSaved={voice => { upsert(voice); setRecording(false) }} />

  if (checking || readError || !library) return <div className="mt-36 text-center text-2xl">
    {readError ? <><p role="alert" className={danger}>목소리 정보를 불러오지 못했어요.</p>
      <button className={cream + ' mt-6'} onClick={() => refresh()}>다시 시도</button></>
      : <p role="status">목소리 정보를 확인하고 있어요.</p>}
  </div>

  function choose(id: string | null) {
    useSession.setState({ voiceId: id })
    setNotice('동화를 읽어 줄 목소리를 바꿨어요.')
  }

  return <>
    <section inert={!!dialog} className="mt-6" data-screen={playback.playing ? 'W-21B' : 'W-21'}>
      <button className="parent-btn-green float-right h-16 rounded-2xl px-7 text-xl disabled:opacity-50"
        disabled={!library.consented || pending} onClick={() => open('record')}>＋ 새 목소리 등록</button>
      <h2 className="text-[34px] font-black">동화를 읽어 줄 목소리</h2>
      <p className={muted}>기본 성우 또는 등록한 가족의 목소리를 선택해 주세요.</p>
      <div className="mt-5 flex h-[62px] items-center justify-between rounded-2xl bg-[var(--parent-badge-sand)] px-6 text-xl">
        <span>기본 성우</span>
        <button className="min-h-[50px] px-5" aria-pressed={!selected} onClick={() => choose(null)}>{selected ? '선택하기' : '✓ 선택됨'}</button>
      </div>
      {!library.consented ? <div className="mt-6 rounded-3xl border border-[var(--paper-stitch)] p-6 text-xl">
        <h3 className="text-2xl">목소리 복제 동의</h3>
        <p className="my-5 max-h-32 overflow-auto whitespace-pre-line font-medium leading-8">{client.consentText}</p>
        <div className="flex items-center justify-between">
          <label className="flex min-h-14 items-center gap-3"><input type="checkbox" className="size-7" checked={checked}
            disabled={pending} onChange={e => setChecked(e.target.checked)} />목소리 복제에 동의합니다.</label>
          <button className="parent-btn-green h-16 rounded-2xl px-8 disabled:opacity-50"
            disabled={!checked || !client.consentText.trim() || pending} onClick={() => run('grant')}>
            {pending ? '저장 중…' : failure ? '다시 시도' : '동의 저장'}</button>
        </div>
      </div> : <>
        <div className="mt-5 grid h-[262px] grid-cols-2 content-start gap-4 overflow-y-auto">
          {!voices.length && <p className="col-span-2 mt-24 text-center text-xl">등록한 목소리가 없어요.</p>}
          {voices.map(v => <article key={v.id} aria-label={v.label + ' 목소리'}
            className="min-w-0 rounded-3xl border border-[var(--paper-stitch)] bg-[var(--paper-cream)] p-5">
            <div className="flex items-center justify-between gap-3">
              <h3 className="truncate text-2xl">{v.label} 목소리</h3>
              <button className={danger + ' h-14 shrink-0 px-4 text-xl'} disabled={pending} onClick={() => open(v)}>삭제</button>
            </div>
            {v.status === 'ready' && <span className={muted}>등록 완료</span>}
            <div className="mt-3 flex h-14 items-center justify-between text-xl">
              {v.status === 'ready' ? <>
                <button disabled={pending} className={cream} onClick={() => playback.toggle(v.id, v.preview_url)}>
                  {playback.playing === v.id ? '■ 그만 듣기' : '▶ 미리 듣기'}</button>
                <button className="h-14 px-4" aria-pressed={selected === v.id} disabled={pending}
                  onClick={() => choose(v.id)}>{selected === v.id ? '✓ 선택됨' : '선택하기'}</button>
              </> : v.status === 'registering' ? <p role="status">목소리를 준비하고 있어요…</p> :
                <><p className={danger}>준비하지 못했어요.</p>
                  <button className={cream} disabled={pending} onClick={() => run({ kind: 'retry', voice: v })}>다시 시도</button></>}
            </div>
          </article>)}
        </div>
        <div className="flex items-center justify-between text-lg">
          <span>목소리 복제에 동의했어요.</span>
          <button className={danger + ' h-[50px] w-[138px]'} disabled={pending} onClick={() => open('revoke')}>동의 철회</button>
        </div>
      </>}
      <div className="mt-1 text-center text-lg">
        {failure && !dialog ? <p className={danger} role="alert">처리하지 못했어요. 다시 시도해 주세요.</p> :
          playback.failed ? <div role="alert" className={danger}>재생할 수 없어요. <button className={cream} onClick={() => { playback.stop(); void refresh() }}>목록 다시 불러오기</button></div> :
          <p role="status">{notice}</p>}
      </div>
    </section>
    {dialog && <PaperModal open danger pending={pending} title={revoke ? '목소리 복제 동의를 철회할까요?' : dialog.label + ' 목소리를 삭제할까요?'}
      description={revoke ? '모든 등록 목소리와 해당 낭독을 삭제해요. 동화 본문과 외부 AI 동의는 유지돼요. 되돌릴 수 없어요.' :
        '이 목소리로 만든 낭독도 삭제돼요. 동화 본문과 다른 목소리는 그대로 남아요. 되돌릴 수 없어요.'}
      onCancel={() => { setDialog(null); setFailure(null) }} onConfirm={() => run(revoke ? 'revoke' : { kind: 'remove', voice: dialog })}
      confirmLabel={failure ? '다시 시도' : revoke ? '동의 철회' : '목소리 삭제'}>
      {failure && <p className={danger} role="alert">처리하지 못했어요. 다시 시도해 주세요.</p>}
    </PaperModal>}
  </>
}
