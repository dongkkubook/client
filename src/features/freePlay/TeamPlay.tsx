import { useEffect, useRef, useState } from 'react'
import { createId } from '../../api/createId'
import { freeStoryClient as api, type TeamStory, type TeamSummary } from '../../api/freeStoryClient'
import { ApiError } from '../../api/request'
import { actors, type Actor, type Draft, type Page } from './story'
import { parseIntent, teamHero, teamPage, type PlayScene } from './teamScene'
import { loadTurn, message, pngFor, type TeamTurn } from './bridge'
import { Setup, type PlayProfile } from './Library'
import { Icon, Sheet, Sketch } from './controls'
import { Scenery } from './Scenery'
import { TeamStage } from './TeamStage'

type Props = { profile: PlayProfile; initial: 'setup' | 'shelf'; home: () => void; scale: number; hidden: boolean }
type Review = { title: string; scenes: PlayScene[]; pages: Page[]; index: number }
type Work = (signal: AbortSignal) => Promise<void>
type View = 'setup' | 'shelf' | 'live' | 'review'

function TeamShelf({ child, close, select }: {child: string; close: () => void; select: (entry: TeamSummary) => void}) {
  const [entries, setEntries] = useState<TeamSummary[]>()
  const [error, setError] = useState('')
  const [attempt, retry] = useState(0)
  useEffect(() => {
    const ctrl = new AbortController()
    Promise.all([api.list(child, 'in_progress', ctrl.signal), api.list(child, 'completed', ctrl.signal)])
      .then(([pending, done]) => { if (!ctrl.signal.aborted) setEntries([...pending, ...done]) })
      .catch(e => { if (!ctrl.signal.aborted) setError(message(e)) })
    return () => ctrl.abort()
  }, [child, attempt])
  return <Sheet title="동꾸북 내 책장" close={close}>
    {error ? <><p role="alert">{error}</p><button className="fp-small" onClick={() => { setError(''); retry(attempt + 1) }}>다시 불러오기</button></> :
      !entries ? <p>책을 찾고 있어요…</p> : entries.length === 0 ? <p>아직 자유동화가 없어요. 처음으로 돌아가 첫 모험을 시작해 봐요!</p> :
      <div className="fp-books fp-team-books">{entries.map((entry, i) => <div key={entry.id}>
        <button onClick={() => select(entry)}>
          <Icon name="book" /><strong>{entry.title || '제목 없는 모험 ' + (i + 1)}</strong>
          <span>{entry.status === 'completed' ? '다시 읽기' : '이어서 놀기'}</span><Icon name="next" size={23} />
        </button>
      </div>)}</div>}
    <p className="fp-foot">선택한 프로필에서 혼자 만드는 자유동화만 보여요.</p>
  </Sheet>
}

export function TeamPlay({ profile, initial, home, scale, hidden }: Props) {
  const [view, setView] = useState<View>(initial)
  const [hero, setHero] = useState<Actor>(actors[0])
  const [drawHero, setDrawHero] = useState(false)
  const [turn, setTurn] = useState<TeamTurn>()
  const [review, setReview] = useState<Review>()
  const [busy, setBusy] = useState('')
  const [problem, setProblem] = useState('')
  const [retryText, setRetryText] = useState('')
  const active = useRef<AbortController | null>(null)
  const retry = useRef<Work | null>(null)
  const creation = useRef<{ hero: Actor; drawingId: string; storyId: string; asset?: string } | null>(null)
  const [round, setRound] = useState(0)
  useEffect(() => () => { active.current?.abort() }, [])

  function cancel() {
    active.current?.abort()
    active.current = null
    setBusy('')
  }
  function returnHome() {
    cancel()
    home()
  }
  function shelf() {
    cancel()
    setTurn(undefined)
    setReview(undefined)
    setProblem('')
    setView('shelf')
  }
  async function run(task: Work, label: string) {
    if (active.current) return
    const ctrl = new AbortController()
    active.current = ctrl
    retry.current = task
    setBusy(label)
    setProblem('')
    setRetryText('')
    try {
      await task(ctrl.signal)
    } catch (e) {
      if (!ctrl.signal.aborted) setProblem(message(e))
    } finally {
      if (active.current === ctrl) {
        active.current = null
        setBusy('')
      }
    }
  }

  // 새로 만들기와 답변 전송이 끝났다면 연결을 재시도할 때 장면만 다시 읽는다.
  async function display(story: TeamStory, previous: Page[], signal: AbortSignal, intent?: TeamTurn['intent']) {
    signal.throwIfAborted()
    if (story.status === 'completed') { shelf(); return }
    retry.current = nextSignal => display(story, previous, nextSignal, intent)
    setBusy('다음 장을 만들고 있어요…')
    const next = await loadTurn(story, previous, signal, intent)
    signal.throwIfAborted()
    setTurn(next)
    setRound(n => n + 1)
    setView('live')
  }

  function start() {
    // 연결 창을 닫고 다시 시작해도 같은 그림과 이름에는 같은 요청 ID를 쓴다.
    if (creation.current?.hero.src !== hero.src || creation.current.hero.name !== hero.name) {
      creation.current = { hero, drawingId: createId(), storyId: createId() }
    }
    const pending = creation.current
    void run(async signal => {
      if (hero.src !== actors[0].src && !pending.asset) {
        const result = await api.upload(profile.id, pending.drawingId, await pngFor(hero), signal)
        signal.throwIfAborted()
        if (!result) { setRetryText('주인공을 다시 그리거나 다른 친구를 골라 주세요.'); return }
        pending.asset = result
      }
      const story = await api.start(profile.id, pending.storyId, hero.name.trim(), pending.asset, signal)
      await display(story, [], signal)
    }, '주인공과 첫 장을 준비하고 있어요…')
  }

  function openBook(entry: TeamSummary) {
    void run(async signal => {
      if (entry.status === 'completed') {
        const scenes = await api.book(entry.id, signal)
        signal.throwIfAborted()
        if (!scenes.length) throw new ApiError('INVALID_RESPONSE')
        const pages: Page[] = []
        for (const scene of scenes) pages.push(teamPage(scene, pages))
        setReview({ title: entry.title || '나만의 모험', scenes, pages, index: 0 })
        setView('review')
      } else {
        await display(await api.get(entry.id, signal), [], signal)
      }
    }, '이야기를 펼치고 있어요…')
  }

  function answer(draft: Draft) {
    if (!turn || turn.scene.status !== 'waiting_input') return
    const keyword = draft.text.trim()
    const sticker = draft.sticker
    if (!keyword && !sticker) return
    const intent = parseIntent(keyword)
    void run(async signal => {
      const body = sticker ? { keyword: keyword || undefined, drawing: await pngFor(sticker) } : { keyword }
      signal.throwIfAborted()
      // 답변은 성공 여부가 불확실해도 자동으로 다시 보내지 않는다.
      retry.current = async nextSignal => {
        const synced = await api.get(turn.story.id, nextSignal)
        if (synced.current_scene?.id === turn.scene.id && synced.current_scene.status === 'waiting_input') {
          setRetryText('아직 답이 도착하지 않았어. 확인하고 다시 보내 줘.')
          return
        }
        await display(synced, turn.previous, nextSignal, synced.current_scene?.id === turn.scene.id ? intent : undefined)
      }
      try {
        const result = await api.answer(turn.scene.id, body, signal)
        signal.throwIfAborted()
        if (result === 'retry') {
          setRetryText('그림이나 설명을 조금 다르게 해 볼까?')
          return
        }
      } catch (e) {
        if (e instanceof ApiError && e.code === 'SCENE_NOT_WAITING') return retry.current(signal)
        throw e
      }
      await display(turn.story, turn.previous, signal, intent)
    }, '네 이야기를 듣고 있어요…')
  }

  function advance(currentPage: Page) {
    if (!turn || turn.scene.status !== 'ready') return
    const previous = [...turn.previous, currentPage]
    void run(async signal => {
      const story = await api.next(turn.story.id, turn.scene.scene_no, signal)
      await display(story, previous, signal)
    }, '다음 장을 펼치고 있어요…')
  }

  const locked = !!busy || !!problem
  const reading = review && view === 'review'
  return <>
    <div className="fp-frame" style={{ transform: `translate(-50%, -50%) scale(${scale})` }} inert={locked}>
      {view === 'setup' && <>
        <Setup hero={hero} set={actor => { setHero(actor); setRetryText('') }} draw={() => setDrawHero(true)} start={start} />
        <div className="fp-nav"><button className="fp-round" aria-label="처음으로" onClick={returnHome}><Icon name="home" /></button><button className="fp-small" onClick={shelf}><Icon name="book" />내 책장</button></div>
        {retryText && <div className="fp-feedback" role="alert">{retryText}</div>}
      </>}
      {view === 'shelf' && <div className="fp-cover"><Scenery place="forest" cover /></div>}
      {view === 'live' && turn && <TeamStage key={round} scene={turn.scene} page={turn.page} hero={turn.hero}
        total={turn.story.outline.length} title={turn.story.title || '나만의 모험'} previous={turn.previous} intent={turn.intent}
        paused={hidden || locked} leave={returnHome} advance={advance} answer={answer} retryText={retryText} clearRetry={() => setRetryText('')} />}
      {reading && <TeamStage key={review.index} scene={review.scenes[review.index]} page={review.pages[review.index]}
        hero={teamHero(review.scenes[review.index], actors[0])} total={review.pages.length} title={review.title}
        previous={review.pages.slice(0, review.index)} paused={hidden || locked} leave={shelf}
        back={review.index ? () => setReview({ ...review, index: review.index - 1 }) : undefined}
        advance={() => review.index + 1 === review.pages.length ? shelf() : setReview({ ...review, index: review.index + 1 })} />}
    </div>
    {view === 'shelf' && !locked && <TeamShelf child={profile.id} close={returnHome} select={openBook} />}
    {drawHero && <Sketch close={() => setDrawHero(false)} submit={src => {
      setHero({ name: '별이', src })
      setRetryText('')
      setDrawHero(false)
    }} />}
    {busy && <Sheet title="잠깐만 기다려 줘" close={returnHome}>
      <p role="status">{busy}</p>
      <p className="fp-foot">나가도 서버에서 작업이 계속될 수 있어요. 내 책장에서 다시 열 수 있어요.</p>
      <button className="fp-small" onClick={returnHome}>처음으로</button>
    </Sheet>}
    {problem && <Sheet title="연결을 확인해 주세요" close={() => setProblem('')}>
      <p role="alert">{problem}</p><div className="fp-row">
        <button className="fp-small" onClick={shelf}>내 책장</button>
        <button className="fp-action" onClick={() => { if (retry.current) void run(retry.current, '동화를 확인하고 있어요…') }}>다시 확인</button>
      </div>
    </Sheet>}
  </>
}
