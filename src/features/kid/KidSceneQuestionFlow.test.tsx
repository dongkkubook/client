import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { KidSceneQuestionFlow, type KidSceneQuestionFlowProps } from './index'

const actEnv = globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean }
const prevActEnv = actEnv.IS_REACT_ACT_ENVIRONMENT
let container: HTMLDivElement
let root: Root
beforeEach(() => { actEnv.IS_REACT_ACT_ENVIRONMENT = true; container = document.createElement('div'); document.body.append(container); root = createRoot(container) })
afterEach(() => { act(() => { root.unmount() }); container.remove(); if (prevActEnv === undefined) delete actEnv.IS_REACT_ACT_ENVIRONMENT; else actEnv.IS_REACT_ACT_ENVIRONMENT = prevActEnv })

const stage = () => container.querySelector('[data-testid="paper-stage-double"]')
const button = (label: string) => container.querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`)
const srcs = () => Array.from(container.querySelectorAll('img')).map((img) => img.getAttribute('src') ?? '')
const click = (label: string) => { const target = button(label); if (!target) throw new Error(`버튼 없음: ${label}`); act(() => { target.click() }) }
const enterQuestion = (props: KidSceneQuestionFlowProps = {}) => { act(() => { root.render(<KidSceneQuestionFlow {...props} />) }); click('다음 장면으로'); click('다음 장면으로') }

test('SCR-27 → SCR-28 → SCR-03 전환과 문구 및 로컬 에셋 경로를 검증한다', () => {
  act(() => { root.render(<KidSceneQuestionFlow />) })
  expect(stage()?.getAttribute('data-screen')).toBe('SCR-27')
  expect(stage()?.textContent).toContain('작은 마을에')
  expect(stage()?.textContent).toContain('공룡이 살았어요!')
  expect(stage()?.querySelector('.kid-dino-name')?.textContent).toBe('공룡')
  expect(srcs()).toEqual(expect.arrayContaining(['/assets/kid/stage-bg-bridge-intact.png', '/assets/kid/hero-dino-happy.png']))
  click('다음 장면으로')
  expect(stage()?.getAttribute('data-screen')).toBe('SCR-28')
  expect(stage()?.textContent).toContain('어? 다리가')
  expect(stage()?.textContent).toContain('없어졌어요!')
  expect(stage()?.querySelector('.kid-dino-name')).toBeNull()
  expect(srcs()).toEqual(expect.arrayContaining(['/assets/kid/stage-bg-bridge-broken.png', '/assets/kid/hero-dino-worried.png']))
  click('다음 장면으로')
  expect(stage()?.getAttribute('data-screen')).toBe('SCR-03')
  expect(stage()?.textContent).toContain('누가 공룡을')
  expect(stage()?.textContent).toContain('도와줄까요?')
  expect(stage()?.querySelector('.kid-dino-name')).toBeNull()
})

test('SCR-03 질문 다시 듣기는 재생 콜백만 1회 호출한다', () => {
  const onReplayQuestion = vi.fn()
  const onRequestSceneGeneration = vi.fn()
  enterQuestion({ onReplayQuestion, onRequestSceneGeneration })
  click('질문 다시 듣기')
  expect(onReplayQuestion).toHaveBeenCalledTimes(1)
  expect(onReplayQuestion).toHaveBeenCalledWith('누가 공룡을 도와줄까요?')
  expect(onRequestSceneGeneration).not.toHaveBeenCalled()
  expect(stage()?.querySelector('[role="status"]')?.textContent).toContain('1회')
})

test('그릴래/말할래 진입점 대역은 상호 배타적이며 취소 시 SCR-03으로 복귀한다', () => {
  enterQuestion()
  click('그릴래!')
  expect(stage()?.querySelector('[data-testid="drawing-entry-double"]')).not.toBeNull()
  expect(stage()?.querySelector('[data-testid="voice-entry-double"]')).toBeNull()
  expect(container.querySelectorAll('canvas')).toHaveLength(0)
  click('그림 입력 취소')
  expect(stage()?.getAttribute('data-screen')).toBe('SCR-03')
  click('말할래!')
  expect(stage()?.querySelector('[data-testid="voice-entry-double"]')).not.toBeNull()
  expect(stage()?.querySelector('[data-testid="drawing-entry-double"]')).toBeNull()
  click('음성 입력 취소')
  expect(stage()?.getAttribute('data-screen')).toBe('SCR-03')
})

test('SCR-03의 3개 버튼은 64px 터치 영역과 로컬 img 에셋을 가진다', () => {
  enterQuestion()
  for (const label of ['질문 다시 듣기', '그릴래!', '말할래!']) {
    const target = button(label)
    expect(target?.type).toBe('button')
    expect(target?.classList.contains('min-w-16')).toBe(true)
    expect(target?.classList.contains('min-h-16')).toBe(true)
    expect(target?.querySelector('img')?.getAttribute('src')).toMatch(/^\/assets\/kid\//)
  }
})
