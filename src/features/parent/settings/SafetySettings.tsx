import { useEffect, useEffectEvent, useRef, useState } from 'react'
import { setPendingSafety } from '../../../stores/session'
import { profileRequest } from '../profileRequest'
import type { ChildProfile, ProfileClient } from '../profile/ChildProfiles'
import { SafetySummary, type SafetyClient } from '../ParentPanels'

type Level = ChildProfile['filterLevel']
type Feedback = { kind: 'saving' | 'failed' | 'unknown' | 'saved'; level: Level }

interface Props {
  child: ChildProfile
  overview: SafetyClient
  client: ProfileClient
  unconfirmed?: Level
  onBusy: (busy: boolean) => void
  onConfirmed: (level: Level) => void
}

const verifyDelays = [1000, 2000, 4000, 8000, 16000, 30000]

const levels = [
  ['respect_imagination', '상상 존중', '가벼운 갈등은 살리고 스스로 해결하는 이야기로 이어 가요.', '공룡과 괴물이 다투다가 서로의 말을 들어 줬어요.'],
  ['balanced_protection', '균형 보호', '다투는 표현을 부드럽게 바꿔 놀이로 이어 가요.', '공룡과 괴물이 재미있게 힘겨루기 놀이를 했어요.'],
  ['active_protection', '적극 보호', '무서운 표현이 나오면 다른 방법을 생각해 보도록 다시 물어요.', '공룡과 괴물이 싸우지 않고 할 수 있는 놀이는 뭘까요?'],
] as const

export function SafetySettings({ child, overview, client, unconfirmed, onBusy, onConfirmed }: Props) {
  const [feedback, setFeedback] = useState<Feedback | null>(
    unconfirmed ? { kind: 'unknown', level: unconfirmed } : null,
  )
  const request = useRef<AbortController | null>(null)
  const verifyAttempt = useRef(0)
  const saving = feedback?.kind === 'saving'
  const [checking, setChecking] = useState(false)
  const selected = saving ? feedback.level : child.filterLevel
  const recommended = child.age === 5 ? 'active_protection' : 'balanced_protection'

  useEffect(() => () => {
    request.current?.abort()
    onBusy(false)
  }, [onBusy])
  useEffect(() => {
    if (feedback?.kind !== 'saved') return
    const timer = setTimeout(() => setFeedback(null), 3000)
    return () => clearTimeout(timer)
  }, [feedback])

  async function saveOrVerify(level: Level, signal: AbortSignal, verifyOnly: boolean) {
    if (!verifyOnly) {
      setPendingSafety(child.id, level)
      try {
        const result = await profileRequest(signal, s => overview.saveLevel(child.id, level, s))
        return result === 'failed' ? child.filterLevel : level
      } catch {
        if (signal.aborted) return
      }
    }

    const profiles = await profileRequest(signal, s => client.list(s)).catch(() => null)
    const stored = profiles?.find(p => p.id === child.id)?.filterLevel
    // 응답이 끊긴 직후의 조회는 늦게 끝나는 저장보다 먼저 도착할 수 있다 (#53).
    // 마지막 자동 조회부터는 해당 아이의 실제 단계로 복원하고 재저장은 보호자에게 맡긴다.
    const finalCheck = verifyOnly && verifyAttempt.current >= verifyDelays.length
    return stored === level || finalCheck ? stored : undefined
  }

  async function save(level: Level) {
    if (request.current || (level === child.filterLevel && feedback?.kind !== 'unknown')) return
    const controller = new AbortController()
    const { signal } = controller
    request.current = controller
    const verifyOnly = feedback?.kind === 'unknown'
    if (verifyOnly) setChecking(true)
    else {
      onBusy(true)
      setFeedback({ kind: 'saving', level })
    }

    const confirmed = await saveOrVerify(level, signal, verifyOnly)
    if (signal.aborted) return
    request.current = null
    if (verifyOnly) setChecking(false)
    else onBusy(false)
    if (confirmed) onConfirmed(confirmed)
    if (!confirmed) setFeedback({ kind: 'unknown', level })
    else setFeedback({ kind: confirmed === level ? 'saved' : 'failed', level })
  }

  const verifyPending = useEffectEvent((level: Level) => void save(level))

  useEffect(() => {
    if (feedback?.kind !== 'unknown') {
      if (!feedback || feedback.kind === 'saved' || feedback.kind === 'failed') verifyAttempt.current = 0
      return
    }

    // 지연 저장 확인은 조회만 한다. 서버가 계속 응답하지 않으면 자동 조회를 멈춘다.
    const delay = verifyDelays[verifyAttempt.current]
    const verifyOnReturn = () => {
      if (document.visibilityState !== 'hidden') verifyPending(feedback.level)
    }
    const timer = delay && setTimeout(() => {
      if (request.current || document.visibilityState === 'hidden') return
      verifyAttempt.current += 1
      verifyPending(feedback.level)
    }, delay)
    window.addEventListener('online', verifyOnReturn)
    document.addEventListener('visibilitychange', verifyOnReturn)
    return () => {
      clearTimeout(timer)
      window.removeEventListener('online', verifyOnReturn)
      document.removeEventListener('visibilitychange', verifyOnReturn)
    }
  }, [feedback, child.id])

  return <section className="mt-5">
    <h2 className="text-[34px] leading-[48px] font-black">안전 단계를 골라 주세요</h2>
    <p className="mt-2 text-lg font-medium text-[var(--parent-subtext-muted)]">
      아이마다 따로 저장돼요. 선택한 단계는 다음 장면부터 적용돼요.
    </p>
    <fieldset disabled={saving || feedback?.kind === 'unknown'} className="mt-5 grid grid-cols-3 gap-5">
      <legend className="sr-only">안전 단계</legend>
      {levels.map(([id, name, text, example], index) => {
        const checked = id === selected
        return <label key={id} className={'flex h-[300px] cursor-pointer flex-col rounded-[24px] border-2 p-5 has-disabled:cursor-default ' +
          (checked ? 'border-[var(--paper-green)] bg-[var(--parent-badge-mint)]' : 'border-[var(--paper-stitch)] bg-[var(--paper-cream)]')}>
          <span className="flex items-center gap-3">
            <span className={'rounded-full px-5 py-1 ' + (checked ? 'bg-[var(--paper-green)] text-white' : 'bg-[var(--parent-badge-amber)]')}>{index + 1}단계</span>
            {id === recommended && <span className="text-[var(--parent-mint-ink)]">추천</span>}
            <input type="radio" name="safety" aria-label={name} checked={checked} onChange={() => void save(id)}
              className="ml-auto size-8 accent-[var(--paper-green)]" />
          </span>
          <strong className="mt-4 text-[28px]">{name}</strong>
          <span className="mt-2 text-lg break-keep">{text}</span>
          <span className="mt-auto rounded-2xl bg-white/80 p-3 text-base break-keep">“괴물과 싸웠어!”<br/>{example}</span>
        </label>
      })}
    </fieldset>
    <SafetySummary child={child} client={overview} />
    {feedback && <div className="fixed bottom-[26px] left-1/2 flex -translate-x-1/2 items-center gap-4 rounded-full bg-slate-800 px-6 text-lg text-white">
      {saving || feedback.kind === 'saved'
        ? <span role="status" className="py-2">{saving ? '안전 단계를 저장하고 있어요.' : '✓ 안전 단계를 바꿨어요'}</span>
        : <>
          <span role="alert"><span aria-hidden className="mr-2 inline-block size-6 rounded-full bg-[var(--parent-danger-ink)] text-center">!</span>
            {feedback.kind === 'unknown' ? '저장 여부를 확인하지 못했어요' : '안전 단계를 바꾸지 못했어요'}</span>
          <button disabled={checking} aria-label={feedback.kind === 'unknown' ? '저장 여부 다시 확인' : '안전 단계 저장 다시 시도'} className="h-12 text-green-200" onClick={() => void save(feedback.level)}>{checking ? '확인 중…' : feedback.kind === 'unknown' ? '다시 확인' : '다시 시도'}</button>
        </>}
    </div>}
  </section>
}
