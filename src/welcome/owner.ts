// One document owns the two transient layers, independently of planner replacements.
export interface Presentation {
  traverse: (depth: number) => void
  dispose: (restore: boolean) => void
}

let url = ''
let listeners: AbortController | undefined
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
  const owner = new AbortController()
  listeners = owner
  const { signal } = owner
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
  }, { capture: true, signal })
  const leave = () => { unwinding = false; finishWelcome(); url = location.href }
  for (const name of ['pagehide', 'hashchange', 'ksp:navigate']) window.addEventListener(name, leave, { signal })
  const expire = () => {
    if (!signal.aborted && !active && !unwinding && depth()) unwind()
  }
  window.addEventListener('pageshow', expire, { signal })
  queueMicrotask(expire)
  return () => {
    owner.abort()
    // Strict Mode immediately reinstalls the owner. Only a real unmount
    // should retire the document attempt and the separately mounted modal.
    queueMicrotask(() => {
      if (listeners === owner) finishWelcome()
    })
  }
}

export function beginWelcome() {
  pending?.abort()
  const attempt = new AbortController()
  pending = attempt
  const stop = () => attempt.abort()
  const { signal } = attempt
  signal.addEventListener('abort', () => { if (pending === attempt) pending = undefined })
  for (const name of ['click', 'contextmenu', 'pointerdown', 'touchstart', 'keydown', 'wheel', 'scroll', 'visibilitychange',
    'popstate', 'hashchange', 'pagehide', 'ksp:navigate']) {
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
