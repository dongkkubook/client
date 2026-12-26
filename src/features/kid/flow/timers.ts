// 멈췄다가 남은 만큼 이어서 세는 타이머

type Timer = { left: number; from: number; fn: () => void; id?: ReturnType<typeof setTimeout> }

export function createTimers() {
  const live = new Set<Timer>()
  let held = false
  const run = (timer: Timer) => {
    timer.from = performance.now()
    timer.id = setTimeout(() => {
      live.delete(timer)
      timer.fn()
    }, timer.left)
  }
  return {
    after(ms: number, fn: () => void) {
      const timer: Timer = { left: ms, from: 0, fn }
      live.add(timer)
      if (!held) run(timer)
    },
    /** 남은 시간이 ms보다 짧으면 ms로 늘린다 */
    atLeast(ms: number) {
      for (const timer of live) {
        const left = held ? timer.left : timer.left - (performance.now() - timer.from)
        if (left >= ms) continue
        clearTimeout(timer.id)
        timer.left = ms
        if (!held) run(timer)
      }
    },
    /** 멈추거나(true) 남은 시간부터 다시 센다 */
    hold(on: boolean) {
      if (on === held) return
      held = on
      for (const timer of live) {
        if (!on) run(timer)
        else {
          clearTimeout(timer.id)
          timer.left -= performance.now() - timer.from
        }
      }
    },
    clear() {
      for (const { id } of live) clearTimeout(id)
      live.clear()
    },
  }
}
