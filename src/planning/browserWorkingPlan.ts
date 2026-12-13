import type { PlanetPack } from '../types/planner'
import { appStorageKey } from '../build/runtime'
import { CUSTOM_PACK_STORAGE_KEY, readCustomPacks } from '../utils/customPacks'

export const packStorageKey = appStorageKey(CUSTOM_PACK_STORAGE_KEY)
let cachedPacks: { raw: string | null; result: ReturnType<typeof readCustomPacks> } | undefined

export function readInstalledPacks() {
  try {
    const raw = window.localStorage.getItem(packStorageKey)
    if (cachedPacks?.raw !== raw) cachedPacks = { raw, result: readCustomPacks({ getItem: () => raw }) }
    return cachedPacks.result
  } catch {
    return { packs: [] as PlanetPack[], warning: 'Browser storage is unavailable. Imported packs will work for this session; export a copy to keep them.' }
  }
}

export function observeWorkingPlan(actions: { check: () => void; flush: () => void; packsChanged: () => void }, scope: 'working' | 'named' = 'working') {
  const notificationKey = appStorageKey(`ksp-deltav:${scope}-plan-change`)
  let channel: BroadcastChannel | undefined
  try { channel = new BroadcastChannel(notificationKey) } catch { /* Storage events or focus can still detect changes. */ }
  channel?.addEventListener('message', actions.check)
  function storage(event: StorageEvent) {
    if (event.key === notificationKey) actions.check()
    if (event.key === packStorageKey || event.key === null) {
      actions.packsChanged()
      actions.check()
    }
  }
  function visibility() {
    if (document.visibilityState === 'hidden') actions.flush()
    else actions.check()
  }
  window.addEventListener('storage', storage)
  window.addEventListener('focus', actions.check)
  window.addEventListener('pagehide', actions.flush)
  document.addEventListener('focusout', actions.flush)
  document.addEventListener('visibilitychange', visibility)
  return {
    notify(revision: string) {
      try {
        if (channel) { channel.postMessage(revision); return }
      } catch { /* Try the storage notification if the channel has closed. */ }
      try { window.localStorage.setItem(notificationKey, revision) } catch { /* Focus and revision checks remain available. */ }
    },
    close() {
      channel?.close()
      window.removeEventListener('storage', storage)
      window.removeEventListener('focus', actions.check)
      window.removeEventListener('pagehide', actions.flush)
      document.removeEventListener('focusout', actions.flush)
      document.removeEventListener('visibilitychange', visibility)
    },
  }
}
