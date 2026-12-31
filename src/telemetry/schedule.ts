import type { createTelemetry } from './session'

type Owner = Pick<ReturnType<typeof createTelemetry>, 'observe' | 'observeBackground' | 'cancelPending'> & { observeValidation?(): Promise<void> }
export type Schedule = {
  validation?: boolean
  primary: boolean
  background: boolean
  backgroundMs: number
  primaryMs: number
}
type Run = Schedule & { nextPrimary: number; nextBackground: number; nextCheck: number }

/** One completion-based timer. Changes replace intent rather than queueing
 * another sweep. Even a cancelled batch drains before another can start. */
export function createSchedule(owner: Owner, completed: (background: boolean, delayMs: number, validation?: boolean) => void, now = () => performance.now()) {
  let run: Run | undefined
  let timer: ReturnType<typeof setTimeout> | undefined
  let busy = false

  function stop() {
    clearTimeout(timer)
    run = undefined
    if (busy) owner.cancelPending()
  }

  function schedule() {
    if (!run || busy) return
    const delay = Math.min(run.nextPrimary, run.nextBackground, run.nextCheck) - now()
    timer = setTimeout(() => void tick(), Math.max(0, Math.ceil(delay)))
  }

  async function tick() {
    if (!run || busy) return
    const current = run
    // Selected work wins ties, including after a delayed browser wakeup.
    const time = now()
    if (time < Math.min(current.nextPrimary, current.nextBackground, current.nextCheck)) return schedule()
    const check = time < current.nextPrimary && time >= current.nextCheck
    const map = !check && time < current.nextPrimary
    const lateMs = time - (check ? current.nextCheck : map ? current.nextBackground : current.nextPrimary)
    busy = true
    try {
      if (check) await owner.observeValidation!()
      else if (map) await owner.observeBackground()
      else await owner.observe()
      if (run !== current) return
      const end = now()
      if (check) current.nextCheck = end + 30000
      else if (map) current.nextBackground = end + current.backgroundMs
      else current.nextPrimary = end + current.primaryMs
      if (check) completed(false, lateMs, true)
      else completed(map, lateMs)
    } finally {
      busy = false
      schedule()
    }
  }

  function start(config: Schedule) {
    if (config.validation && !owner.observeValidation || !(config.primary || config.background || config.validation) || ![config.primaryMs, config.backgroundMs]
      .every(n => Number.isFinite(n) && n >= 100 && n <= 10000)) throw new RangeError('Invalid cadence')
    stop()
    const time = now()
    run = { ...config, nextCheck: config.validation ? time : Infinity, nextPrimary: config.primary ? time : Infinity, nextBackground: config.background ? time : Infinity }
    schedule()
  }

  return { start, stop }
}
