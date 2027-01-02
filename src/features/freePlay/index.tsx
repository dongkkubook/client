import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react'
import { subscribeToSessionEnd } from '../../api/access'
import { GameStage, gameHints } from './game/GameStage'
import { Icon, Sketch, Sheet, Voice } from './controls'
import { Connection, Cover, Setup, Shelf, Workshop, type PlayProfile } from './Library'
import { SceneCast, Scenery } from './Scenery'
import { TeamPlay } from './TeamPlay'
import {
  actors, appendPage, art, lastPage, localPlan, moves, question, randomSeed, startBook, treasures,
  type Book, type Draft, type Page,
} from './story'
import type { GameKind } from './types'
import './play.css'

type Screen = 'home' | 'setup' | 'read' | 'ask' | 'game' | 'review'
type Overlay = 'draw' | 'shelf' | 'bag' | 'connect' | 'games' | 'exit' | 'restart'
type Round = { page: Page; source: 'story' | 'lab' | 'review'; next?: Book }
type Library = { books: Book[]; unfinished?: Book }
const blank = { text: '' }
function fit() {
  return Math.min(window.innerWidth / 1200, window.innerHeight / 810)
}
function useViewport() {
  const [scale, setScale] = useState(fit)
  const [hidden, setHidden] = useState(document.hidden)
  useEffect(() => {
    const resize = () => setScale(fit())
    const visibility = () => setHidden(document.hidden)
    window.addEventListener('resize', resize)
    document.addEventListener('visibilitychange', visibility)
    return () => {
      window.removeEventListener('resize', resize)
      document.removeEventListener('visibilitychange', visibility)
    }
  }, [])
  return { scale, hidden }
}

export default function FreePlay() {
  const { scale, hidden } = useViewport()
  const [profile, setProfile] = useState<PlayProfile>()
  const [team, enterTeam] = useState<'setup' | 'shelf'>()
  const [screen, setScreen] = useState<Screen>('home')
  const [overlay, open] = useState<Overlay | undefined>(() => new URLSearchParams(location.search).get('team') === '1' ? 'connect' : undefined)
  const [hero, setHero] = useState(actors[0])
  const [book, setBook] = useState<Book>(() => startBook(actors[0], []))
  const [library, setLibrary] = useState<Library>({ books: [] })
  const [index, setIndex] = useState(0)
  const [draft, edit] = useState<Draft>(blank)
  const [round, setRound] = useState<Round>()
  const [progress, update] = useState(0)
  const [assisted, help] = useState(false)
  const [won, finish] = useState(false)
  const completed = useRef(false)
  const mode = profile ? '팀 서버 · ' + profile.nickname : '기기 모드'
  const close = () => open(undefined)
  const home = () => {
    enterTeam(undefined)
    close()
    setScreen('home')
    setRound(undefined)
    edit(blank)
    window.speechSynthesis?.cancel()
  }
  useEffect(() => {
    document.title = '나만의 이야기 숲 · 동꾸북'
    const end = subscribeToSessionEnd(() => {
      enterTeam(undefined)
      setProfile(undefined)
      setLibrary({ books: [] })
      setBook(startBook(actors[0], []))
      setScreen('home')
      setRound(undefined)
      setHero(actors[0])
      open(undefined)
      edit(blank)
    })
    return () => { end(); window.speechSynthesis?.cancel() }
  }, [])
  function switchMode(next?: PlayProfile) {
    setProfile(next)
    setHero(actors[0])
    setBook(startBook(actors[0], []))
    home()
  }
  function show(next: Book) {
    setBook(next)
    setLibrary(prev => next.end
      ? { books: [next, ...prev.books].slice(0, 5) }
      : { ...prev, unfinished: next })
    setScreen('read')
    edit(blank)
  }
  function begin() {
    const recent = library.books[0]?.pages.flatMap(p => p.kind ? [p.kind] : []) || []
    show(startBook({ ...hero, name: hero.name.trim() }, recent))
  }
  function play(r: Round) {
    setRound(r)
    completed.current = false
    update(0)
    help(false)
    finish(false)
    close()
    setScreen('game')
  }
  function workshop(k: GameKind) {
    const seed = randomSeed()
    play({ source: 'lab', page: {
      seed, kind: k, place: (['forest', 'beach', 'snow', 'flower', 'space'] as const)[seed % 5],
      line: moves[k][3], outcome: moves[k][4], item: { name: moves[k][0], src: art(moves[k][1]) }, friend: actors[1],
    } })
  }
  const complete = useCallback(() => {
    if (completed.current) return
    completed.current = true
    finish(true)
  }, [])
  function leaveRound() {
    setRound(undefined)
    if (round?.source === 'story') {
      if (round.next && won) {
        show(round.next)
        turn(round.next)
      }
      else setScreen('ask')
    } else if (round?.source === 'review') setScreen('review')
    else { home(); open('games') }
  }
  const prompt = question(book)
  const bag = treasures(book)
  function submit(input: Draft, current = book) {
    const idea = { ...input, text: input.text.trim() }
    const opening = question(current)
    const plan = localPlan(current, opening, idea)
    const next = appendPage(current, opening, idea, plan)
    edit(idea)
    if (plan.kind) play({ source: 'story', page: lastPage(next), next })
    else show(next)
  }
  function turn(current = book) {
    if (current.end) { home(); open('shelf'); return }
    setScreen('ask')
    edit(blank)
    const upcoming = question(current)
    if (upcoming.surprise) {
      submit({ text: '', sticker: treasures(current)[0] }, current)
    }
  }
  const reviewing = screen === 'review'
  const asking = screen === 'ask'
  const playing = screen === 'game' && !!round
  const lab = playing && round.source === 'lab'
  const page = playing ? round.page : reviewing ? book.pages[index] : lastPage(book)
  const number = reviewing ? index + 1 : book.pages.length + (asking || (playing && round.source === 'story') ? 1 : 0)
  const line = asking ? prompt.line : playing && !won ? page.line : page.outcome || page.line
  const currentHero = lab ? actors[0] : book.hero
  function exit() {
    if (playing && round.source !== 'story') { leaveRound(); return }
    if (reviewing) { home(); open('shelf'); return }
    if (screen === 'setup' || book.end) home()
    else open('exit')
  }
  function draw(src: string) {
    close()
    if (screen === 'setup') setHero({ name: '별이', src })
    else edit({ ...draft, sticker: { name: '내 그림', src } })
  }
  const start = () => { close(); setHero(actors[0]); setScreen('setup') }
  const onResume = () => { if (library.unfinished) show(library.unfinished) }
  const storyPage = screen !== 'home' && screen !== 'setup'
  if (profile && team) return <main className="fp-root" style={{ '--fp-scale': scale } as CSSProperties}>
    <TeamPlay profile={profile} initial={team} home={home} scale={scale} hidden={hidden} />
  </main>
  return <main className="fp-root" style={{ '--fp-scale': scale } as CSSProperties}>
    <div className="fp-frame" style={{ transform: `translate(-50%, -50%) scale(${scale})` }}>
      {screen === 'home' && <Cover mode={mode} start={() => profile ? enterTeam('setup') : library.unfinished ? open('restart') : start()} resume={!profile && library.unfinished ? onResume : undefined} shelf={() => profile ? enterTeam('shelf') : open('shelf')} games={() => open('games')} connect={() => open('connect')} />}
      {screen === 'setup' && <Setup hero={hero} set={setHero} draw={() => open('draw')} start={begin} />}
      {storyPage && <>
        <section className="fp-stage">
          <Scenery place={page.place} game={playing} />
          {playing && page.kind ? <>
            <GameStage key={page.seed} kind={page.kind} seed={page.seed} hero={currentHero.src}
              friend={(page.friend || actors[1]).src} item={page.item?.src || art('hint-star')}
              assisted={assisted} paused={hidden || !!overlay} onComplete={complete} onProgress={update} />
            <div className="fp-ask fp-hint" role="status">{won ? '해냈어!' : gameHints[page.kind]}</div>
            <div className="fp-progress" role="progressbar" aria-label="놀이 진행" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(progress * 100)}><i style={{ width: progress * 100 + '%' }} /></div>
          </> : <>
            <SceneCast hero={currentHero} page={page} event={asking ? prompt.line : undefined}
              item={asking ? draft.sticker : page.item || (book.end && !reviewing ? bag[0] : undefined)} />
            <div className="fp-chapter">{reviewing || book.end ? number + ' / ' + book.pages.length : number + '번째 장'}<span>·</span>{asking ? prompt.cue : book.end && number === book.pages.length ? '우리의 마지막 장' : book.title}</div>
          </>}
        </section>
        {asking ? <form className="fp-dock fp-input" onSubmit={e => { e.preventDefault(); submit(draft) }}>
          <div className="fp-row fp-prompt"><strong>{prompt.line}</strong>
            <button type="button" onClick={() => submit({ text: '', sticker: draft.sticker })}><Icon name="spark" size={23} />맡길래</button>
          </div>
          <fieldset className="fp-row">
            <button type="button" className="fp-small" onClick={() => open('draw')}><Icon name="draw" />그리기</button>
            {prompt.phase === 'solve' && bag.length > 0 && <button type="button" className="fp-round" aria-label="내 보물" onClick={() => open('bag')}><Icon name="bag" /></button>}
            {draft.sticker && <button type="button" className="fp-tag" onClick={() => edit({ text: draft.text })} aria-label="그림 빼기"><img src={draft.sticker.src} alt="" /><Icon name="close" size={19} /></button>}
            <input value={draft.text} maxLength={prompt.phase === 'friend' ? 18 : 72} aria-label="내 이야기" onChange={e => { edit({ ...draft, text: e.target.value }) }}
              placeholder={prompt.phase === 'solve' ? (draft.sticker ? '이걸로 뭘 하고 싶어?' : '나만의 방법을 적거나 그려 줘') : prompt.cue} />
            <button type="submit" className="fp-action" disabled={!draft.sticker && !draft.text.trim()}>이렇게!<Icon name="next" /></button>
          </fieldset>
        </form> : <section className="fp-dock fp-text">
          <div className="fp-lines" aria-live="polite">
            <small>{playing ? (won ? '함께 해냈어요' : lab ? moves[page.kind!][0] : prompt.line) : page.kind ? moves[page.kind][0] : book.title}</small>
            <p className={line.length > 60 ? 'fp-long' : ''}>{line}</p>
          </div>
          {playing ? <div className="fp-side">
            {!won && <button className="fp-action" disabled={assisted} onClick={() => help(true)}>{assisted ? '같이 하는 중…' : '같이 해 줘'}<Icon name="spark" /></button>}
            {won && <button className="fp-action" onClick={leaveRound}>{lab ? '놀이방' : round.source === 'review' ? '책으로' : '다음 장'}<Icon name="next" /></button>}
            {!won && round.source === 'story' && <button className="fp-link" onClick={leaveRound}>다른 생각이 있어!</button>}
            {lab && <button className="fp-link" onClick={() => workshop(page.kind!)}>다시 놀기</button>}
          </div> : reviewing ? <div className="fp-side">
            <div className="fp-row">
              <button className="fp-round" aria-label="앞 장" disabled={index === 0} onClick={() => setIndex(index - 1)}><Icon name="back" /></button>
              <button className="fp-action" onClick={() => index + 1 < book.pages.length ? setIndex(index + 1) : exit()}>{index + 1 < book.pages.length ? '다음' : '책장'}<Icon name="next" /></button>
            </div>
            {page.kind && <button className="fp-link" onClick={() => play({ page, source: 'review' })}>다시 놀기</button>}
          </div> : <button className="fp-action" onClick={() => turn()}>{book.end ? '내 책장' : '다음 장'}<Icon name={book.end ? 'book' : 'next'} /></button>}
        </section>}
      </>}
      {screen !== 'home' && <div className="fp-nav">
        <button className="fp-round" aria-label={lab ? '놀이방으로' : '처음으로'} onClick={exit}><Icon name={lab || reviewing ? 'back' : 'home'} /></button>
        <div className="fp-row">
          {storyPage && <Voice line={playing && !won ? gameHints[page.kind!] : line} />}
          {playing && <button className="fp-round" aria-label="처음부터 다시 놀기" onClick={() => play({ ...round, page: { ...page, seed: randomSeed() } })}><Icon name="refresh" /></button>}
        </div>
      </div>}
    </div>
    {overlay === 'draw' && <Sketch close={close} submit={draw} />}
    {overlay === 'games' && <Workshop close={close} choose={workshop} />}
    {overlay === 'connect' && <Connection close={close} set={switchMode} />}
    {overlay === 'bag' && <Sheet close={close} title="내가 만든 보물"><div className="fp-grid">{bag.map(item => <button key={item.src} onClick={() => { edit({ ...draft, sticker: item }); close() }}><img src={item.src} alt="" />{item.name}</button>)}</div></Sheet>}
    {overlay === 'shelf' && <Shelf books={library.books} close={close}
      remove={target => setLibrary({ ...library, books: library.books.filter(b => b !== target) })}
      read={b => { setBook(b); setIndex(0); setScreen('review'); close() }} />}
    {overlay === 'exit' && <Sheet title="잠깐 쉬어 갈까?" close={close}>
      <p>마지막으로 완성한 장부터 이어서 놀 수 있어. 지금 만드는 장은 처음부터 다시 시작해.</p>
      <div className="fp-row"><button className="fp-small" onClick={home}>처음으로</button><button className="fp-action" onClick={close}>계속 놀기</button></div>
    </Sheet>}
    {overlay === 'restart' && <Sheet title="새 이야기를 만들까?" close={close}>
      <p>새 모험을 시작하면 아직 완성하지 않은 이야기는 사라져.</p>
      <div className="fp-row"><button className="fp-small" onClick={close}>취소</button><button className="fp-action" onClick={start}>새로 만들기</button></div>
    </Sheet>}
  </main>
}
