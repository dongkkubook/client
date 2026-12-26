import type { ChildProfile } from '../profile/ChildProfiles'
import { onboardingClient } from './onboardingClient'
import { useEffect, useEffectEvent, useRef, useState } from 'react'
import { PaperButton, PaperShell } from '../../../components/paper'
import { ParentLoginPanel } from './ParentLoginPanel'

export interface OnboardingClient {
  readConsent(signal: AbortSignal): Promise<boolean>
  grantConsent(signal: AbortSignal): Promise<void>
  listChildren(signal: AbortSignal): Promise<readonly ChildProfile[]>
}

type Destination = { screen: 'W-20' | 'W-20A' } | { screen: 'W-21'; childId: string }

export function childDestination(ids: readonly string[], previous?: string): Destination {
  if (!ids.length) return { screen: 'W-20' }
  if (ids.length === 1) return { screen: 'W-21', childId: ids[0] }
  if (previous && ids.includes(previous)) return { screen: 'W-21', childId: previous }
  return { screen: 'W-20A' }
}

interface Props {
  client?: OnboardingClient
  previousChildId?: string
  onReady: (destination: Destination, children: readonly ChildProfile[]) => void
  onPreview: () => void
  onBack: () => void
}

const progress = {
  consent: '동의 여부를 확인하고 있어요.',
  save: '동의를 저장하고 있어요.',
  children: '아이 목록을 불러오고 있어요.',
}
const errors = {
  consent: '동의 여부를 확인하지 못했어요.',
  save: '동의 저장 결과를 확인하지 못했어요.',
  children: '아이 목록을 불러오지 못했어요.',
}
type Task = keyof typeof progress
type State = { step: 'ask' } | { step: 'busy' | 'error'; task: Task }

export function ParentOnboarding({ client = onboardingClient, previousChildId, onReady, onPreview, onBack }: Props) {
  const [state, setState] = useState<State>({ step: 'busy', task: 'consent' })
  const active = useRef<AbortController | null>(null)

  const complete = useEffectEvent((children: readonly ChildProfile[]) => {
    onReady(childDestination(children.map(child => child.id), previousChildId), children)
  })

  useEffect(() => {
    if (state.step !== 'busy') return
    const controller = new AbortController()
    active.current = controller
    const { signal } = controller
    const task = state.task
    async function run() {
      try {
        if (task === 'children') {
          const children = await client.listChildren(signal)
          if (!signal.aborted) complete(children)
          return
        }
        if (task === 'save') await client.grantConsent(signal)
        if (signal.aborted) return
        const granted = await client.readConsent(signal)
        if (signal.aborted) return
        if (granted === true) setState({ step: 'busy', task: 'children' })
        else if (granted === false && task === 'consent') setState({ step: 'ask' })
        else setState({ step: 'error', task })
      } catch {
        if (!signal.aborted) setState({ step: 'error', task })
      }
    }
    void run()
    return () => controller.abort()
  }, [state, client])

  function leave(callback: () => void) {
    active.current?.abort()
    callback()
  }

  return (
    <PaperShell>
      <ParentLoginPanel screen="W-19E">
        <div className="absolute left-[473px] top-[55px] w-[526px] text-[var(--text-primary)]">
          <div className="flex items-center justify-between">
            <button type="button" className="h-14 cursor-pointer text-lg font-bold" onClick={() => leave(onBack)}>‹ 돌아가기</button>
            <span className="rounded-xl bg-[var(--parent-badge-amber)] px-3 py-1 font-bold text-[var(--parent-amber-ink)]">문구는 법무 확인 전</span>
          </div>
          {state.step === 'ask' ? (
            <>
              <h1 className="mt-3 text-[36px] leading-[48px] font-black">아이의 그림과 말을<br />AI에 보내도 될까요?</h1>
              <dl className="mt-4 divide-y divide-[var(--parent-badge-sand)] rounded-3xl border border-[var(--parent-badge-sand)] bg-[var(--paper-cream)] px-6 py-1 text-lg leading-7 font-bold">
                <div className="flex py-4"><dt className="w-29 text-[var(--parent-subtext-muted)]">보내는 것</dt><dd>아이가 그린 그림<br />아이가 말한 내용 (글자로 바꾼 것)</dd></div>
                <div className="flex py-4"><dt className="w-29 text-[var(--parent-subtext-muted)]">보내는 까닭</dt><dd>동화 장면과 문장을 만들려고 보내요</dd></div>
                <div className="flex py-4"><dt className="w-29 text-[var(--parent-subtext-muted)]">받는 곳</dt><dd>외부 AI 서비스<br />광고나 다른 목적에는 쓰지 않아요</dd></div>
              </dl>
              <p className="my-3 text-lg text-[var(--parent-subtext-muted)]">동의하지 않으면 맛보기 동화만 볼 수 있어요.</p>
              <div className="grid grid-cols-2 gap-4">
                <PaperButton variant="secondary" onClick={() => leave(onPreview)}>동의하지 않아요</PaperButton>
                <PaperButton onClick={() => setState({ step: 'busy', task: 'save' })}>동의하고 계속하기</PaperButton>
              </div>
            </>
          ) : state.step === 'busy' ? (
            <p role="status" className="mt-44 text-center text-2xl font-bold">{progress[state.task]}</p>
          ) : (
            <div className="mt-40 text-center">
              <p role="alert" className="mb-8 text-2xl font-bold"><span className="text-[var(--paper-red)]">! </span>{errors[state.task]}</p>
              <PaperButton onClick={() => setState({ step: 'busy', task: state.task === 'children' ? 'children' : 'consent' })}>다시 시도</PaperButton>
            </div>
          )}
        </div>
      </ParentLoginPanel>
    </PaperShell>
  )
}
