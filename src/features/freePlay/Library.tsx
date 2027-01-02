import { useEffect, useRef, useState } from 'react'
import { profileClient, type ChildProfile } from '../../api/profileClient'
import { hasLogin } from '../../api/access'
import { Icon, Sheet } from './controls'
import { actors, art, moves, type Actor, type Book } from './story'
import { kinds, type GameKind } from './types'
import { message } from './bridge'
import { Puppet, Scenery } from './Scenery'

export function Cover({ start, resume, shelf, games, mode, connect }: {
  start: () => void; resume?: () => void; shelf: () => void; games: () => void; mode: string; connect: () => void
}) {
  return <>
    <div className="fp-cover">
      <Scenery place="forest" cover />
      <Puppet actor={actors[0]} left={176} size={266} bottom={65} />
      <Puppet actor={actors[1]} left={816} size={221} bottom={72} flip />
      <img className="fp-bird" alt="" src={art('hint-bird')} />
      <div className="fp-logo">
        <div className="fp-label"><Icon name="book" size={24} /> 동꾸북 · 자유동화</div>
        <h1><span>나만의</span><br />이야기 숲</h1>
        <img src={art('hint-star')} className="fp-star1" alt="" /><img src={art('hint-star')} className="fp-star2" alt="" />
      </div>
      <div className="fp-cover-actions">
        <button className="fp-action fp-primary" onClick={resume || start}>{resume ? '이어서 놀기' : '이야기 만들기'}<Icon name="next" size={34} /></button>
        {resume && <button className="fp-sub" onClick={start}>새로 만들기</button>}
      </div>
    </div>
    <div className="fp-nav">
      <button className="fp-small" onClick={shelf}><Icon name="book" />내 책장</button>
      <div className="fp-row"><button className="fp-small" onClick={games}><Icon name="game" />놀이방</button>
        <button className="fp-round" onClick={connect} aria-label={'연결 설정 · ' + mode} title={mode}><Icon name="settings" /></button></div>
    </div>
    <button className="fp-mode" onClick={connect}><i />{mode}{mode === '기기 모드' && ' · 팀 AI 연결'}</button>
  </>
}
export function Setup({ hero, set, draw, start }: {hero: Actor; set: (actor: Actor) => void; draw: () => void; start: () => void}) {
  return <>
    <section className="fp-stage">
      <Scenery place="forest" />
      <div className="fp-ask">오늘 이야기의 주인공은 누구야?</div>
      <Puppet actor={hero} size={296} left={452} bottom={146} />
      <div className="fp-options">
        {actors.map(a => <button key={a.src} aria-label={a.name} aria-pressed={a.src === hero.src} onClick={() => set(a)}><img src={a.src} alt="" /></button>)}
        <button className="fp-portrait" onClick={draw}><Icon name="draw" />내가 그릴래</button>
      </div>
    </section>
    <form className="fp-dock fp-setup" onSubmit={e => { e.preventDefault(); start() }}>
      <label htmlFor="fp-name">내 이름은</label>
      <input id="fp-name" maxLength={12} placeholder="이름을 지어 줘" value={hero.name} onChange={e => set({ ...hero, name: e.target.value })} onFocus={e => e.target.select()} />
      <button className="fp-action" disabled={!hero.name.trim()}>모험 시작 <Icon name="next" /></button>
    </form>
  </>
}
export function Workshop({ close, choose }: {close: () => void; choose: (k: GameKind) => void}) {
  return <Sheet title="놀이방" close={close} wide>
    <p>이야기 속 놀이를 하나씩 해 볼 수 있어요.</p>
    <div className="fp-grid">{kinds.map(k => <button key={k} onClick={() => choose(k)}><img src={art(moves[k][1])} alt="" />{moves[k][0]}</button>)}</div>
  </Sheet>
}
export function Shelf({ books, close, read, remove }: { books: Book[]; close: () => void; read: (book: Book) => void; remove: (book: Book) => void }) {
  const [pending, setPending] = useState<Book>()
  return <Sheet title="내 책장" close={close}>
    <p>{books.length ? '책을 열면 그 안에 담긴 놀이도 다시 할 수 있어요.' : '이야기를 완성하면 여기에 책이 생겨요.'}</p>
    <div className="fp-books">{books.map((book, i) => <div key={book.pages[0].seed}>
      <button onClick={() => read(book)}><img alt="" src={book.hero.src} /><strong>{book.title}</strong><span>{book.pages.length}장</span></button>
      <button aria-label={book.title + ' 지우기'} onClick={() => { if (pending === book) { remove(book); setPending(undefined) } else setPending(books[i]) }}>{pending === book ? '정말 지울까?' : '지우기'}</button>
    </div>)}</div>
    <p className="fp-foot">지금 열어 둔 탭 안에서 최근 5권을 보관해요. 새로고침하면 사라져요.</p>
  </Sheet>
}
export type PlayProfile = ChildProfile

export function Connection({ close, set }: {close: () => void; set: (profile?: PlayProfile) => void}) {
  const [profiles, setProfiles] = useState<readonly ChildProfile[]>()
  const [error, setError] = useState('')
  const ctrl = useRef<AbortController | null>(null)
  const [busy, setBusy] = useState(false)
  useEffect(() => () => ctrl.current?.abort(), [])
  async function connect() {
    if (!hasLogin()) { setError('먼저 동꾸북에서 로그인하고 아이 프로필을 만들어 주세요.'); return }
    setBusy(true)
    setError('')
    try {
      ctrl.current = new AbortController()
      const list = await profileClient.list(ctrl.current.signal)
      if (!list.length) setError('동꾸북에서 아이 프로필을 먼저 만들어 주세요.')
      setProfiles(list)
    } catch (e) { if (!ctrl.current?.signal.aborted) setError(message(e)) }
    finally { setBusy(false) }
  }
  return <Sheet title="이야기 설정" close={close}>
    <div className="fp-config">
      <button onClick={() => set()}><strong>기기 모드</strong>그림과 글을 이용해 기기에서 이야기를 만들어요. AI 서버에 보내지 않아요.</button>
      <button onClick={connect} disabled={busy}><strong>{busy ? '확인 중…' : '팀 AI 연결'}</strong>기존 동꾸북 서버에서 동화를 만들어요. 그림과 말을 보내고, 진행 중인 책과 완성된 책을 선택한 프로필에 저장해요.</button>
    </div>
    {!!profiles?.length && <p>동화를 만들 아이를 골라 주세요.</p>}
    <div className="fp-row fp-profiles">{profiles?.map(p => <button className="fp-small" disabled={busy} onClick={() => set(p)} key={p.id}>{p.nickname} · {p.age}세</button>)}</div>
    {error && <p role="alert">{error} {!hasLogin() && <a href="/" target="_blank" rel="noreferrer">동꾸북 열기</a>}</p>}
    <p className="fp-foot">팀 모드는 기존 계정과 연결돼요. 모험을 시작하면 책이 생겨요.</p>
  </Sheet>
}
