// One document owns the two transient layers, independently of planner replacements.
export interface Presentation {
  traverse: (depth: number) => void
  dispose: (restore: boolean) => void
}

let url = ''
let active: Presentation | undefined
let pending: AbortController | undefined

function depth() {
  const value = history.state?.kspWelcome
  return value === 1 || value === 2 ? value : 0
}

export function finishWelcome(restore = false) {
  pending?.abort()
  const previous = active
  active = undefined
  previous?.dispose(restore)
}

// Install before workspace traversal guards. Only same-document, same-URL
// welcome entries belong to us. Never reconstruct UI from Forward or reload.
export function installWelcomeHistory() {
  url = location.href
  let unwinding = false
  function unwind() {
    unwinding = true
    history.go(-depth())
  }
  window.addEventListener('popstate', event => {
    if (location.href === url && (active || depth() || unwinding)) {
      event.stopImmediatePropagation()
      if (active) active.traverse(depth())
      else if (depth()) unwind()
      else unwinding = false
    } else {
      unwinding = false
      finishWelcome()
      url = location.href
    }
  }, true)
  const leave = () => { unwinding = false; finishWelcome(); url = location.href }
  for (const name of ['pagehide', 'hashchange', 'ksp:navigate']) window.addEventListener(name, leave)
  window.addEventListener('pageshow', () => {
    if (!active && depth()) unwind()
  })
}

export function beginWelcome() {
  pending?.abort()
  const attempt = new AbortController()
  pending = attempt
  const stop = () => attempt.abort()
  const { signal } = attempt
  for (const name of ['click', 'contextmenu', 'pointerdown', 'touchstart', 'keydown', 'wheel', 'scroll', 'visibilitychange']) {
    window.addEventListener(name, stop, { capture: true, passive: true, signal })
  }
  if (document.hidden || active) stop()
  return attempt
}

export async function showWelcome(attempt: AbortController, allowed: () => boolean,
  news = false, invoker?: HTMLElement, failed?: () => void) {
  url = location.href
  const start = url
  const valid = () => !attempt.signal.aborted && !active && !document.hidden && location.href === start && allowed()
  try {
    if (!valid()) return false
    // A stalled chunk must not keep a cross-tab lock after navigation or input.
    const cancelled = new Promise<null>(resolve => attempt.signal.addEventListener('abort', () => resolve(null)))
    const module = await Promise.race([import('./WelcomeTour'), cancelled])
    if (!module || !valid() || (invoker && document.activeElement !== invoker)) return false
    active = module.present(news, invoker, valid)
    if (!active && valid()) failed?.()
    return !!active
  } catch {
    if (valid()) failed?.()
    return false
  } finally {
    attempt.abort()
  }
}
