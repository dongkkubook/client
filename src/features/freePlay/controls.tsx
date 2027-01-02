import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Drawing, createSurface, type Surface } from '../../drawing-engine'
import { createMicrophone } from '../../native/microphone'
import { hearPlayIdea } from '../../api/storyClient'

const icons = {
  home: 'M3 11 12 3l9 8M5 10v11h5v-7h4v7h5V10',
  book: 'M12 6C9 3 5 3 2 4v15c3-1 7-1 10 2 3-3 7-3 10-2V4c-3-1-7-1-10 2v15',
  next: 'M4 12h16m-7-7 7 7-7 7', back: 'M20 12H4m7-7-7 7 7 7', close: 'M5 5l14 14M5 19 19 5',
  draw: 'M4 16 17 3q1-1 2 0l2 2q1 1 0 2L8 20l-6 2 2-6Zm10-10 4 4M4 16l4 4',
  mic: 'M9 5a3 3 0 0 1 6 0v7a3 3 0 0 1-6 0V5Zm-4 6a7 7 0 0 0 14 0M12 18v4m-4 0h8',
  voice: 'M3 9v6h4l6 5V4L7 9H3Zm13-1q4 4 0 8m3-11q6 7 0 14',
  undo: 'M3 10h11a6 6 0 0 1 0 12h-4M9 4l-6 6 6 6',
  check: 'm4 12 5 5L20 6', bag: 'M4 10a8 8 0 0 1 16 0v10a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V10Zm4 6v-3h8v3M9 3V1h6v2',
  spark: 'M10 3q1 9 8 10-7 1-8 9-1-8-8-9 7-1 8-10Zm9-2v6m-3-3h6',
  game: 'M7 5h10q4 0 5 11 0 7-6 1H8q-6 6-6-1Q3 5 7 5Zm0 4v5m-2.5-2.5h5M15 12h.2M18 10h.2',
  settings: 'M3 6h4m4 0h10M3 18h10m4 0h4M7 3v6h4V3H7Zm6 12v6h4v-6h-4Z',
  refresh: 'M4 9a9 9 0 1 1 1 9M4 3v6h6',
  erase: 'M10 21H7l-5-5L15 3l7 7-11 11h10M7 11l7 7',
}
export function Icon({ name, size = 28 }: { name: keyof typeof icons; size?: number }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={icons[name]} /></svg>
}
export function Sheet({ title, close, children, wide = false }: {title: string; close: () => void; children: ReactNode; wide?: boolean}) {
  const box = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const dialog = box.current!
    dialog.showModal()
    return () => dialog.close()
  }, [])
  return <dialog className="fp-veil" ref={box} aria-label={title} onCancel={e => { e.preventDefault(); close() }}>
    <section className={'fp-sheet' + (wide ? ' fp-wide' : '')}>
      <h2>{title}</h2>
      <button className="fp-round fp-close" aria-label="닫기" onClick={close}><Icon name="close" /></button>
      {children}
    </section>
  </dialog>
}

function sticker(base: HTMLCanvasElement) {
  const { width: w, height: h } = base
  const alpha = base.getContext('2d')!.getImageData(0, 0, w, h).data
  let left = w, right = -1, top = h, bottom = -1
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (alpha[(y * w + x) * 4 + 3] < 30) continue
      left = Math.min(left, x)
      right = Math.max(right, x)
      top = Math.min(top, y)
      bottom = Math.max(bottom, y)
    }
  }
  if (right < left) return
  const width = right - left + 1, height = bottom - top + 1
  const scale = Math.min(2, 480 / Math.max(width, height))
  const out = document.createElement('canvas')
  out.width = Math.ceil(width * scale) + 24
  out.height = Math.ceil(height * scale) + 24
  const ctx = out.getContext('2d')!
  const stamp = (x: number, y: number) => ctx.drawImage(base, left, top, width, height, x + 12, y + 12, width * scale, height * scale)
  for (let n = 0; n < 24; n++) stamp(9 * Math.cos(n * Math.PI / 12), 9 * Math.sin(n * Math.PI / 12))
  ctx.globalCompositeOperation = 'source-in'
  ctx.fillStyle = '#fff9e9'
  ctx.fillRect(0, 0, out.width, out.height)
  ctx.globalCompositeOperation = 'source-over'
  stamp(0, 0)
  return out.toDataURL('image/png')
}

const palette = ['#453538', '#e65342', '#ff8a37', '#ffca2a', '#57ad50', '#198b83', '#3997ee', '#8453b3', '#ec6194']
export function Sketch({ submit, close }: {submit: (src: string) => void; close: () => void}) {
  const host = useRef<HTMLDivElement>(null)
  const surface = useRef<Surface | null>(null)
  const [drawing] = useState(() => new Drawing({ aspect: 1.52, tools: { tool: 'marker', size: 'thick', color: palette[4] } }))
  const [tools, setTools] = useState(drawing.tools)
  const [empty, setEmpty] = useState(false)
  useEffect(() => {
    const layer = createSurface(host.current!, drawing)
    layer.bind(host.current)
    surface.current = layer
    const unsub = drawing.subscribe(() => { setTools(drawing.tools); setEmpty(false) })
    return () => { unsub(); layer.destroy() }
  }, [drawing])
  function done() {
    const src = surface.current && sticker(surface.current.base)
    if (src) submit(src)
    else setEmpty(true)
  }
  return <Sheet title="내 그림에 생명을 불어넣어요" close={close} wide>
    <div className="fp-draw-area">
      <div className="fp-palette">{palette.map(color => <button key={color} style={{ background: color }} aria-pressed={tools.tool !== 'eraser' && color === tools.color} aria-label={color} onClick={() => drawing.pickColor(color)} />)}</div>
      <div ref={host} className="fp-paper" aria-label="그림판" />
      <div className="fp-tools">
        <button onClick={() => drawing.undo()} aria-label="되돌리기"><Icon name="undo" /></button>
        <button onClick={() => drawing.pickTool('eraser')} aria-label="지우개" aria-pressed={tools.tool === 'eraser'}><Icon name="erase" /></button>
        {(['thin', 'medium', 'thick'] as const).map((s, n) => <button key={s} aria-label={['가는 펜', '보통 펜', '굵은 펜'][n]} aria-pressed={s === tools.size && tools.tool !== 'eraser'} onClick={() => { drawing.pickTool('marker'); drawing.pickSize(s) }}><i style={{ width: 9 + n * 7, height: 9 + n * 7 }} /></button>)}
        <button onClick={() => drawing.clear()}>다 지워</button>
      </div>
    </div>
    <div className="fp-row"><span>{empty ? '그림을 먼저 그려 줘!' : '완성하면 그림이 움직이는 스티커가 돼요.'}</span><button className="fp-action" onClick={done}>다 그렸어 <Icon name="check" /></button></div>
  </Sheet>
}

export function RecordIdea({ sceneId, accept, error, onActive }: {sceneId: string; onActive: (active: boolean) => void; accept: (text: string) => void; error: (msg: string) => void}) {
  const [mic] = useState(() => createMicrophone(() => true))
  const [mode, setMode] = useState<'idle' | 'on' | 'busy'>('idle')
  const request = useRef<AbortController | null>(null)
  const timer = useRef<number | undefined>(undefined)
  useEffect(() => () => {
    request.current?.abort()
    mic.close()
    window.clearTimeout(timer.current)
    onActive(false)
  }, [mic, onActive])
  async function finish() {
    window.clearTimeout(timer.current)
    setMode('busy')
    const ctrl = new AbortController()
    request.current = ctrl
    try {
      const result = await hearPlayIdea(sceneId, await mic.finish(), ctrl.signal)
      if (ctrl.signal.aborted) return
      if (result) accept(result)
      else error('잘 못 들었어. 다시 이야기해 줄래?')
    } catch {
      if (!ctrl.signal.aborted) error('목소리를 읽지 못했어. 다시 말하거나 글로 적어 줘.')
    } finally {
      mic.close()
      onActive(false)
      setMode('idle')
    }
  }
  async function record() {
    onActive(true)
    window.speechSynthesis?.cancel()
    setMode('busy')
    const status = await mic.open(() => {
      window.clearTimeout(timer.current)
      onActive(false)
      setMode('idle')
      error('녹음이 끊겼어. 다시 해 보자.')
    })
    if (status === 'on') {
      mic.begin()
      setMode('on')
      timer.current = window.setTimeout(finish, 20000)
    } else {
      onActive(false)
      setMode('idle')
      if (status === 'refused') error('마이크를 쓸 수 없어. 브라우저의 마이크 설정을 확인해 줘.')
    }
  }
  return <button className="fp-small" type="button" aria-label={mode === 'on' ? '녹음 끝내기' : '말하기'} disabled={mode === 'busy'} onClick={mode === 'on' ? finish : record}><Icon name="mic" />{mode === 'on' ? '끝' : mode === 'busy' ? '…' : '말해'}</button>
}

function narrate(line: string) {
  if (!window.speechSynthesis) return
  const voice = speechSynthesis.getVoices().find(v => v.lang.startsWith('ko') && v.localService)
  if (!voice) return
  const utterance = new SpeechSynthesisUtterance(line)
  utterance.voice = voice
  utterance.lang = 'ko-KR'
  utterance.rate = .88
  speechSynthesis.cancel()
  speechSynthesis.speak(utterance)
}
export function Voice({ line, playlist = [] }: {line: string; playlist?: string[]}) {
  const clip = useRef<HTMLAudioElement | null>(null)
  useEffect(() => () => { clip.current?.pause(); clip.current = null }, [line])
  function read() {
    if (!playlist.length) return narrate(line)
    window.speechSynthesis?.cancel()
    clip.current?.pause()
    const audio = new Audio()
    clip.current = audio
    let next = 0
    function playNext() {
      if (clip.current !== audio || next === playlist.length) return
      audio.src = playlist[next++]
      void audio.play().catch(() => { if (clip.current === audio) narrate(line) })
    }
    audio.onended = playNext
    playNext()
  }
  const [ready, setReady] = useState(false)
  useEffect(() => {
    if (!window.speechSynthesis) return
    const check = () => setReady(speechSynthesis.getVoices().some(v => v.localService && v.lang.startsWith('ko')))
    check()
    speechSynthesis.addEventListener('voiceschanged', check)
    return () => {
      speechSynthesis.removeEventListener('voiceschanged', check)
      speechSynthesis.cancel()
    }
  }, [line])
  return ready || playlist.length ? <button className="fp-round" aria-label="읽어 줘" onClick={read}><Icon name="voice" /></button> : null
}
