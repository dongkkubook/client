import { useCallback, useEffect, useState } from 'react'
import { freeStoryClient } from '../../api/freeStoryClient'
import { GameStage, gameHints } from './game/GameStage'
import { Icon, RecordIdea, Sketch, Voice } from './controls'
import { SceneCast, Scenery } from './Scenery'
import { actors, art, moves, type Actor, type Draft, type Page } from './story'
import { safeUrl, teamHero, teamPage, type Intent, type PlayScene } from './teamScene'
import { pause } from './bridge'

type Props = {
  scene: PlayScene; page: Page; hero: Actor; total: number; title: string
  previous: Page[]; intent?: Intent; paused: boolean; leave: () => void
  advance: (page: Page) => void; answer?: (draft: Draft) => void; retryText?: string; clearRetry?: () => void; back?: () => void
}

// 본문이 먼저 도착할 수 있다. 장면 번호와 놀이 진행은 유지한 채 늦게 준비된 그림과 음성만 반영한다.
function useSceneMedia(initial: PlayScene, live: boolean, previous: Page[]) {
  const [scene, update] = useState(initial)
  useEffect(() => {
    if (!live) return
    const ctrl = new AbortController()
    async function refresh() {
      let current = initial
      for (const delay of [2000, 3000, 5000, 8000, 8000]) {
        const pending = current.actors?.some(a => a.asset?.status === 'processing')
        const lastDrawing = current.actors?.filter(a => a.role === 'drawn').at(-1)?.asset?.asset_id
        const missing = current.status === 'waiting_input' ? !current.question?.audio_url :
          current.question && (!lastDrawing || previous.some(p => p.item?.assetId === lastDrawing || p.friend?.assetId === lastDrawing))
        if (!pending && !missing && current.narration?.status !== 'generating') break
        await pause(delay, ctrl.signal)
        current = await freeStoryClient.scene(initial.id, ctrl.signal)
        if (ctrl.signal.aborted || current.id !== initial.id || current.scene_no !== initial.scene_no || current.status !== initial.status) break
        update(current)
      }
    }
    // 이미 받은 장면은 연결이 끊겨도 계속 읽고 놀 수 있다.
    void refresh().catch(() => {})
    return () => ctrl.abort()
  }, [initial, live, previous])
  return scene
}

export function TeamStage(props: Props) {
  const { answer, previous, intent, paused, advance, leave, back, title, total } = props
  const scene = useSceneMedia(props.scene, !!answer && !paused, previous)
  const hero = scene === props.scene ? props.hero : teamHero(scene, props.hero)
  const assets = scene === props.scene ? props.page : teamPage(scene, previous, intent)
  const page = { ...props.page, hero, item: assets.item, friend: assets.friend }
  const [draft, edit] = useState<Draft>({ text: '' })
  const [drawing, draw] = useState(false)
  const [warning, warn] = useState('')
  const [assisted, help] = useState(false)
  const [won, finish] = useState(false)
  const [playing, play] = useState(!!answer && !!page.kind)
  const [progress, update] = useState(0)
  const [round, reset] = useState(0)
  const complete = useCallback(() => finish(true), [])
  const [recording, setRecording] = useState(false)
  const question = answer && scene.status === 'waiting_input' ? scene.question : null
  const recall = safeUrl(question?.recall_cutout_url)
  const line = question?.text || (playing && !won ? page.line : page.outcome || page.line)
  const audio = question ? safeUrl(question.audio_url) : playing && !won ? undefined : safeUrl(scene.narration?.url)
  const clips = !question && (!playing || won) ? scene.narration?.line_urls?.map(safeUrl) : undefined
  const playlist = audio ? [audio] : clips?.length === scene.lines.length && clips.every(Boolean) ? clips as string[] : []
  const last = scene.scene_no === total
  function replay() {
    reset(n => n + 1)
    update(0)
    help(false)
    finish(false)
    play(true)
  }
  function change(next: Draft) {
    edit(next)
    props.clearRetry?.()
    warn('')
  }
  return <>
    <section className="fp-stage">
      <Scenery place={page.place} game={playing} />
      {playing && page.kind ? <>
        <GameStage key={round} kind={page.kind} seed={page.seed} hero={hero.src}
          friend={(page.friend || actors[1]).src} item={page.item?.src || art('hint-star')}
          assisted={assisted} paused={paused} onComplete={complete} onProgress={update} />
        <div className="fp-ask fp-hint" role="status">{won ? '해냈어!' : gameHints[page.kind]}</div>
        <div className="fp-progress" role="progressbar" aria-label="놀이 진행" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(progress * 100)}>
          <i style={{ width: progress * 100 + '%' }} />
        </div>
      </> : <>
        <SceneCast hero={hero} page={page} event={question?.text}
          item={question ? draft.sticker ?? (recall ? { name: '전에 그린 그림', src: recall } : undefined) : page.item} />
        <div className="fp-chapter">{scene.scene_no} / {total}<span>·</span>{title}</div>
      </>}
    </section>
    {question && answer ? <form className="fp-dock fp-input" onSubmit={e => { e.preventDefault(); if (!recording) { warn(''); answer(draft) } }}>
      <div className="fp-row fp-prompt"><strong>{question.text}</strong></div>
      <fieldset className="fp-row" disabled={paused}>
        <button type="button" className="fp-small" disabled={recording} onClick={() => draw(true)}><Icon name="draw" />그리기</button>
        {!paused && <RecordIdea sceneId={scene.id} onActive={setRecording} accept={text => change({ ...draft, text })} error={warn} />}
        {draft.sticker && <button type="button" className="fp-tag" disabled={recording} onClick={() => change({ text: draft.text })} aria-label="그림 빼기"><img src={draft.sticker.src} alt="" /><Icon name="close" size={19} /></button>}
        <input disabled={recording} value={draft.text} maxLength={50} aria-label="내 이야기" onChange={e => change({ ...draft, text: e.target.value })}
          placeholder={draft.sticker ? '그린 걸 어떻게 쓸까?' : '그리거나 말하거나 글로 적어 줘'} />
        <button type="submit" className="fp-action" disabled={recording || (!draft.sticker && !draft.text.trim())}>이렇게!<Icon name="next" /></button>
      </fieldset>
    </form> : <section className="fp-dock fp-text">
      <div className="fp-lines" aria-live="polite">
        <small>{playing && page.kind ? won ? '함께 해냈어요' : moves[page.kind][0] : title}</small>
        <p className={line.length > 60 ? 'fp-long' : ''}>{line}</p>
      </div>
      <div className="fp-side">
        {playing && !won ? <>
          <button className="fp-action" disabled={assisted} onClick={() => help(true)}>{assisted ? '같이 하는 중…' : '같이 해 줘'}<Icon name="spark" /></button>
          <button className="fp-link" onClick={() => play(false)}>읽기만 할래</button>
        </> : <>
          <div className="fp-row">
            {back && <button className="fp-round" aria-label="앞 장" onClick={back}><Icon name="back" /></button>}
            <button className="fp-action" onClick={() => advance(page)}>{last ? '내 책장' : '다음 장'}<Icon name={last ? 'book' : 'next'} /></button>
          </div>
          {page.kind && <button className="fp-link" onClick={replay}>다시 놀기</button>}
        </>}
      </div>
    </section>}
    <div className="fp-nav">
      <button className="fp-round" aria-label={answer ? '처음으로' : '내 책장으로'} onClick={leave}><Icon name={answer ? 'home' : 'back'} /></button>
      <div className="fp-row">
        {!paused && !drawing && !recording && <Voice line={playing && !won && page.kind ? gameHints[page.kind] : line} playlist={playlist} />}
        {playing && <button className="fp-round" aria-label="처음부터 다시 놀기" onClick={replay}><Icon name="refresh" /></button>}
      </div>
    </div>
    {(warning || props.retryText) && <div role="alert" className="fp-feedback">{warning || props.retryText}</div>}
    {drawing && <Sketch close={() => draw(false)} submit={src => { change({ ...draft, sticker: { name: '내 그림', src } }); draw(false) }} />}
  </>
}
