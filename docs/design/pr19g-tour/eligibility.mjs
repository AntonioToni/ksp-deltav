// Study only. The injected stores and lock use one key on the disposable origin.
export const markerKey = (scope = 'study') => `pr19g-tour:${scope}:welcome:v2`

const ordinary = route => route === '/' || route === '/index.html'

// Proposed 19H model, exercised with status signals in simulate.mjs only.
// Feed every transition, including blockers present before working restoration.
// An interrupted opportunity never revives on this document's later navigation.
export function launchGate() {
  let veto = false
  return ({ route, working, mounted, incoming, unsaved, replacing, migrating, warning,
    overlay, interacted, hidden, pagehide, restored, error }) => {
    if (!ordinary(route) || incoming || unsaved || replacing || migrating || warning ||
      overlay || interacted || hidden || pagehide || restored || error) veto = true
    if (working !== 'loading' && working !== 'ready' && working !== 'saved') veto = true
    if (veto) return 'deferred'
    return mounted && working !== 'loading' ? 'eligible' : 'waiting'
  }
}

function read(open, key) {
  try {
    const store = open()
    return { store, seen: store.getItem(key) !== null }
  } catch {
    return null
  }
}

function mark(record, key) {
  if (!record) return false
  try {
    record.store.setItem(key, '1')
    return true
  } catch {
    return false
  }
}

// One instance per document, outside the remountable shell. show() resolves
// true only once the accessible modal is visible, without waiting for dismissal.
export function createWelcome() {
  const presented = new Set()
  let queue = Promise.resolve()

  async function attempt({ scope, route = '/', manual = false, blocked = false,
    canShow = () => true, show, storage = () => localStorage, session = () => sessionStorage,
    locks }) {
    if (blocked || !canShow()) return 'deferred'
    if (manual) return await show() ? 'manual' : 'failed'
    if (!ordinary(route)) return 'deferred'

    const key = markerKey(scope)
    const present = async () => {
      if (!canShow()) return 'deferred'
      if (presented.has(key)) return 'suppressed'
      // The decision happens inside the lock. A stale pre-load read cannot authorize a mount.
      const durable = read(storage, key)
      if (durable?.seen) return 'suppressed'
      const tab = read(session, key)
      if (tab?.seen) return 'suppressed'
      if (!durable && !tab) return 'deferred'
      if (!await show()) return 'failed'
      presented.add(key)
      if (!mark(durable, key)) mark(tab, key)
      return 'shown'
    }
    if (locks === undefined) locks = globalThis.navigator?.locks
    return locks ? locks.request(key, present) : present()
  }

  return options => {
    // Serialize even on browsers without Web Locks. A rejected mount or lock
    // must not poison the next attempt or lead to an automatic retry.
    queue = queue.then(() => attempt(options)).catch(() => 'failed')
    return queue
  }
}

export const welcome = createWelcome()
