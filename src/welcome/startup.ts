import { appStorageKey, deployment } from '../build/runtime'
import type { PlanningStore } from '../planning/store'
import type { WorkingPersistence } from '../planning/workingPlanPersistence'
import { ordinaryLaunch, preference } from './eligibility'
import { beginWelcome, showWelcome } from './owner'

const key = appStorageKey('ksp-deltav:welcome:v2')
const marker = preference(key, [() => window.localStorage, () => window.sessionStorage])
let launch: AbortController | undefined
let restored: (() => boolean) | undefined
let tried = false

// Capture intent before React, including URLs that will be consumed or repaired.
export function startWelcome() {
  if (!ordinaryLaunch(location.href, deployment.basePath) || history.state?.kspReceipt
    || history.state?.kspWelcome || !marker.eligible()) return
  const attempt = beginWelcome()
  if (attempt.signal.aborted) return
  launch = attempt
  attempt.signal.addEventListener('abort', () => { launch = undefined; restored = undefined })
  window.addEventListener('storage', event => {
    if (event.key === key && event.newValue !== null) attempt.abort()
  }, { signal: attempt.signal })
}

export function deferWelcome() {
  launch?.abort()
}

// The React status callback intentionally skips pending edits. Latch even a
// transient edit or warning, but allow the initial validated restore itself.
export function watchRestoration(persistence: WorkingPersistence, store: PlanningStore) {
  const attempt = launch
  if (!attempt) return
  const ready = () => ['ready', 'saved'].includes(persistence.getStatus().kind)
  const status = persistence.subscribe(() => {
    if (!ready()) attempt.abort()
  })
  const edits = store.subscribe(kind => {
    if (kind !== 'visit' && persistence.getStatus().kind !== 'loading') attempt.abort()
  })
  const release = () => {
    status()
    edits()
    if (restored === ready) restored = undefined
    attempt.signal.removeEventListener('abort', release)
  }
  restored = ready
  attempt.signal.addEventListener('abort', release)
  return release
}

// A committed Mission ref, not the Suspense fallback or the persistent header.
// Run after the commit so Strict Mode's throwaway ref cannot win a second attempt.
export function missionMounted(map: HTMLElement | null) {
  const attempt = launch
  if (!map || !attempt || tried) return
  queueMicrotask(() => {
    if (tried || attempt.signal.aborted || !map.isConnected) return
    tried = true
    const ready = () => !!restored?.() && map.isConnected && map.clientWidth > 0 && map.clientHeight > 0
      && (!map.checkVisibility || map.checkVisibility({ visibilityProperty: true }))
      && !document.hidden && !attempt.signal.aborted && marker.eligible()
    const present = async () => {
      if (ready() && await showWelcome(attempt, ready)) marker.record()
    }
    const claim = async () => {
      try {
        if (!ready()) return
        if (navigator.locks) {
          await navigator.locks.request(key, { ifAvailable: true }, lock => lock ? present() : undefined)
        } else await present()
      } catch { /* An unavailable lock or interrupted launch can wait for a fresh visit. */ }
      finally { attempt.abort() }
    }
    void claim()
  })
}
