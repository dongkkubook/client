import { createElement, useEffect, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { afterEach, describe, expect, test, vi } from 'vitest'
import { useSession } from '../stores/session'
import {
  CanvasEngineSlot, PROTOTYPE_TIMERS, SCENARIO_PRESETS, StageEngineSlot,
  cleanupHarnesses, createFakeClock, getDefaultSafetyLevel, renderWithHarness,
  resolveSafetyLevel, type ScenarioPresetKey,
} from './index'

afterEach(() => { cleanupHarnesses() })

describe('renderWithHarness', () => {
  test('라우터 경로·세션 시드·상호작용·재렌더·정리를 지원한다', () => {
    const onInputChange = vi.fn()
    function Demo({ label }: { label: string }) {
      const location = useLocation()
      const voiceId = useSession((state) => state.voiceId)
      const [count, setCount] = useState(0)
      const [name, setName] = useState('')
      return createElement(
        'section',
        null,
        createElement('p', { 'data-testid': 'summary' }, `${label}|${location.pathname}|${String(voiceId)}|${count}|${name}`),
        createElement('button', { type: 'button', onClick: () => setCount((c) => c + 1) }, '증가'),
        createElement('input', {
          type: 'text',
          value: name,
          onChange: (event) => { onInputChange(event.target.value); setName(event.target.value) },
        }),
      )
    }

    const harness = renderWithHarness(createElement(Demo, { label: '처음' }), {
      route: '/parent/gate',
      session: { profile: { name: '다온' }, voiceId: 'voice-1', safetyMode: 'active-protection' },
    })
    expect(harness.text()).toContain('처음|/parent/gate|voice-1|0|')
    harness.click('button')
    expect(harness.text()).toContain('|1|')
    harness.input('input', '하늘')
    expect(onInputChange).toHaveBeenCalledTimes(1)
    expect(onInputChange).toHaveBeenCalledWith('하늘')
    expect(harness.text()).toContain('|1|하늘')
    harness.rerender(createElement(Demo, { label: '갱신' }))
    expect(harness.text()).toContain('갱신|/parent/gate|voice-1|1|하늘')
    cleanupHarnesses()
    expect(document.body.contains(harness.container)).toBe(false)
    expect(useSession.getState()).toStrictEqual(useSession.getInitialState())
  })
})

describe('createFakeClock', () => {
  test('프로토타입 타이머 상수를 제공하고 가짜 시계로 상태를 전진시킨다', () => {
    expect(PROTOTYPE_TIMERS).toStrictEqual({
      parentGateLockMs: 30_000, loginPendingMs: 2_500, relayPreviewMs: 8_000, cloudClearMs: 1_800, mathRetryMs: 1_500,
    })
    function CloudNotice() {
      const [cleared, setCleared] = useState(false)
      useEffect(() => {
        const timer = setTimeout(() => setCleared(true), PROTOTYPE_TIMERS.cloudClearMs)
        return () => clearTimeout(timer)
      }, [])
      return createElement('span', null, cleared ? 'cleared' : 'waiting')
    }
    const clock = createFakeClock()
    try {
      const harness = renderWithHarness(createElement(CloudNotice))
      expect(harness.text()).toBe('waiting')
      clock.advance(PROTOTYPE_TIMERS.cloudClearMs - 1)
      expect(harness.text()).toBe('waiting')
      clock.advance(1)
      expect(harness.text()).toBe('cleared')
    } finally {
      clock.restore()
    }
  })
})

describe('scenarios', () => {
  test('연령대별 안전 기본값과 보호자 선택 유지를 검증한다', () => {
    expect(getDefaultSafetyLevel('5')).toBe('active-protection')
    expect(getDefaultSafetyLevel('6-7')).toBe('balanced-protection')
    expect(resolveSafetyLevel('5')).toBe('active-protection')
    expect(resolveSafetyLevel('6-7')).toBe('balanced-protection')
    expect(resolveSafetyLevel('5', 'respect-imagination')).toBe('respect-imagination')
    expect(resolveSafetyLevel('6-7', 'active-protection')).toBe('active-protection')

    const expectedKeys: ScenarioPresetKey[] = [
      'kid5Default', 'kid67Default', 'loginFailed', 'loginCanceled', 'photoDenied',
      'micUnavailable', 'emptyLearning', 'emptyBookshelf', 'offlineWaiting', 'aiGenerating', 'aiReady',
    ]
    expect(Object.keys(SCENARIO_PRESETS)).toStrictEqual(expectedKeys)
    expect(SCENARIO_PRESETS.kid5Default.safetyLevel).toBe('active-protection')
    expect(SCENARIO_PRESETS.kid67Default.safetyLevel).toBe('balanced-protection')
    expect(SCENARIO_PRESETS.loginFailed.authStatus).toBe('failed')
    expect(SCENARIO_PRESETS.loginCanceled.authStatus).toBe('canceled')
    expect(SCENARIO_PRESETS.photoDenied.photoPermission).toBe('denied')
    expect(SCENARIO_PRESETS.micUnavailable.micPermission).toBe('unavailable')
    expect(SCENARIO_PRESETS.emptyLearning.learningCount).toBe(0)
    expect(SCENARIO_PRESETS.emptyBookshelf.bookshelfCount).toBe(0)
    expect(SCENARIO_PRESETS.offlineWaiting.network).toBe('offline')
    expect(SCENARIO_PRESETS.aiGenerating.aiStatus).toBe('generating')
    expect(SCENARIO_PRESETS.aiReady.aiStatus).toBe('ready')
  })
})

describe('engineSlots', () => {
  test('무대 및 캔버스 슬롯 콜백이 동작하고 CanvasEngineSlot은 canvas를 포함하지 않는다', () => {
    const onStageInteract = vi.fn()
    const onDrawingComplete = vi.fn()
    const view = renderWithHarness(createElement(
      'div',
      null,
      createElement(StageEngineSlot, { sceneId: 'forest-1', onStageInteract }),
      createElement(CanvasEngineSlot, { screenId: 'draw-hero', onDrawingComplete }),
    ))
    const stageSlot = view.container.querySelector('[data-testid="stage-engine-slot"]')
    const canvasSlot = view.container.querySelector('[data-testid="canvas-engine-slot"]')
    expect(stageSlot?.getAttribute('data-scene-id')).toBe('forest-1')
    expect(canvasSlot?.getAttribute('data-screen-id')).toBe('draw-hero')
    expect(canvasSlot?.querySelector('canvas')).toBeNull()
    expect(view.container.querySelector('canvas')).toBeNull()
    view.click('[data-testid="stage-engine-interact"]')
    view.click('[data-testid="canvas-engine-complete"]')
    expect(onStageInteract).toHaveBeenCalledWith('forest-1')
    expect(onDrawingComplete).toHaveBeenCalledWith('draw-hero')
  })
})
