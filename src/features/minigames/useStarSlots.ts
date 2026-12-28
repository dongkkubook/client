import { useCallback, useLayoutEffect, useRef, useState, type PointerEvent } from 'react'

type Wait = { remaining: number; cancel?: () => void }

export function useStarSlots(stopped: boolean, onPop: () => void) {
  const contacts = useRef(new Map<number, HTMLDivElement>())
  const waits = useRef(new Map<number, Wait>())
  // Even phases are visible, odd phases are locked until the next color.
  const [phases, setPhases] = useState(() => Array<number>(8).fill(0))
  const advance = useCallback((index: number) => {
    setPhases(previous => previous.map((phase, i) => i === index ? phase + 1 : phase))
  }, [])

  const schedule = useCallback((index: number, wait: Wait) => {
    const deadline = performance.now() + wait.remaining
    const timer = window.setTimeout(() => {
      if (wait.cancel !== cancel) return
      waits.current.delete(index)
      advance(index)
    }, wait.remaining)
    function cancel() {
      window.clearTimeout(timer)
      wait.remaining = Math.max(0, deadline - performance.now())
      wait.cancel = undefined
    }
    wait.cancel = cancel
  }, [advance])

  useLayoutEffect(() => {
    if (stopped) return
    const pending = waits.current
    const active = contacts.current
    pending.forEach((wait, index) => schedule(index, wait))
    return () => {
      for (const [id, board] of active) {
        if (board.hasPointerCapture?.(id)) board.releasePointerCapture(id)
      }
      active.clear()
      pending.forEach(wait => wait.cancel?.())
    }
  }, [schedule, stopped])

  function pop(index: number) {
    if (stopped || waits.current.has(index)) return
    const wait = { remaining: 500 }
    waits.current.set(index, wait)
    schedule(index, wait)
    advance(index)
    onPop()
  }

  function press(event: PointerEvent<HTMLDivElement>) {
    const { pointerId, currentTarget, target } = event
    const active = contacts.current
    if (stopped || event.button !== 0 || active.size >= 2 || active.has(pointerId)) return
    const button = (target as Element).closest<HTMLButtonElement>('button[data-slot]')
    if (!button) return
    const index = Number(button.dataset.slot)
    if (waits.current.has(index)) return

    // The board outlives the button removed on contact.
    currentTarget.setPointerCapture?.(pointerId)
    active.set(pointerId, currentTarget)
    pop(index)
  }

  function release(event: PointerEvent) {
    contacts.current.delete(event.pointerId)
  }

  return { phases, pop, press, release }
}
