import { act, createElement, type ReactElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { MemoryRouter, type MemoryRouterProps } from 'react-router-dom'
import { useSession } from '../stores/session'

type ActEnvironmentGlobal = typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean }
const enableActEnv = (): void => {
  ;(globalThis as ActEnvironmentGlobal).IS_REACT_ACT_ENVIRONMENT = true
}
enableActEnv()

export type SessionState = ReturnType<typeof useSession.getState>
export type SessionSeed = Partial<SessionState>
export type ElementTarget = string | Element

export interface RenderHarnessOptions {
  route?: string
  initialEntries?: MemoryRouterProps['initialEntries']
  initialIndex?: number
  session?: SessionSeed
}

export interface RenderHarnessResult {
  container: HTMLDivElement
  rerender: (nextElement: ReactElement) => void
  click: (target: ElementTarget) => void
  input: (target: ElementTarget, value: string) => void
  text: () => string
  unmount: () => void
}

interface MountedHarness {
  root: Root
  container: HTMLDivElement
  unmounted: boolean
}

const mountedHarnesses = new Set<MountedHarness>()

function resolveElement(container: HTMLElement, target: ElementTarget): Element {
  if (typeof target !== 'string') return target
  const found = container.querySelector(target)
  if (!found) throw new Error(`Element not found: ${target}`)
  return found
}

// React가 value를 내부 추적기로 감싸므로 네이티브 setter로 값을 먼저 갱신한다.
function setFormControlValue(el: Element, value: string): void {
  const isText = el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement
  const proto = el instanceof HTMLInputElement
    ? HTMLInputElement.prototype
    : el instanceof HTMLTextAreaElement
      ? HTMLTextAreaElement.prototype
      : el instanceof HTMLSelectElement
        ? HTMLSelectElement.prototype
        : null
  if (!proto) throw new Error('Target element is not an input, textarea, or select')
  const setter = Object.getOwnPropertyDescriptor(proto, 'value')?.set
  if (setter) setter.call(el, value)
  else (el as HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement).value = value
  el.dispatchEvent(new Event(isText ? 'input' : 'change', { bubbles: true }))
}

export function renderWithHarness(element: ReactElement, options?: RenderHarnessOptions): RenderHarnessResult {
  enableActEnv()
  if (options?.session !== undefined) {
    useSession.setState({ ...useSession.getInitialState(), ...options.session }, true)
  }
  const container = document.createElement('div')
  document.body.appendChild(container)
  const root = createRoot(container)
  const entry: MountedHarness = { root, container, unmounted: false }
  mountedHarnesses.add(entry)

  const initialEntries = options?.initialEntries ?? [options?.route ?? '/']
  const routerProps: MemoryRouterProps =
    options?.initialIndex !== undefined ? { initialEntries, initialIndex: options.initialIndex } : { initialEntries }
  const wrap = (next: ReactElement): ReactElement => createElement(MemoryRouter, routerProps, next)
  act(() => { root.render(wrap(element)) })

  const unmount = (): void => {
    if (entry.unmounted) return
    entry.unmounted = true
    mountedHarnesses.delete(entry)
    act(() => { root.unmount() })
    container.remove()
  }

  return {
    container,
    rerender: (nextElement) => { act(() => { root.render(wrap(nextElement)) }) },
    click: (target) => {
      const el = resolveElement(container, target)
      act(() => {
        if (el instanceof HTMLElement) el.click()
        else el.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }))
      })
    },
    input: (target, value) => {
      const el = resolveElement(container, target)
      act(() => { setFormControlValue(el, value) })
    },
    text: () => container.textContent ?? '',
    unmount,
  }
}

export function cleanupHarnesses(): void {
  for (const entry of Array.from(mountedHarnesses)) {
    if (entry.unmounted) continue
    entry.unmounted = true
    act(() => { entry.root.unmount() })
    entry.container.remove()
  }
  mountedHarnesses.clear()
  useSession.setState(useSession.getInitialState(), true)
}
