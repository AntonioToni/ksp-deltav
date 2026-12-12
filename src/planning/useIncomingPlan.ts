import { useCallback, useEffect, useRef, useState } from 'react'
import { appStorageKey } from '../build/runtime'
import { CUSTOM_PACK_STORAGE_KEY } from '../utils/customPacks'
import { readInstalledPacks } from './browserWorkingPlan'
import { planPrefix } from './planTransport'
import { acceptedPack, inspectPortable, type Preview } from './portablePlans'
import type { PlanningStore } from './store'
import type { WorkingPersistence } from './workingPlanPersistence'

export interface Incoming {
  key: number
  input: File | string
  dismiss: () => void
  accept: (preview: Preview) => Promise<void>
}

function fragment() {
  return location.hash.startsWith(planPrefix) ? location.hash : undefined
}

function clearFragment(input: File | string) {
  if (typeof input === 'string' && location.hash === input) {
    const url = new URL(location.href)
    url.hash = ''
    history.replaceState(history.state, '', url)
  }
}

/** Own navigation above the workspace, which remounts on every atomic replacement. */
export function useIncomingPlan(store: PlanningStore, controller: React.RefObject<WorkingPersistence | null>,
  packs: React.RefObject<ReturnType<typeof readInstalledPacks>>) {
  const [request, setRequest] = useState(() => ({ key: 0, input: fragment() as File | string | undefined }))
  const current = useRef(request)
  const { input, key } = request
  const [unsaved, setUnsaved] = useState<File | string>()
  const begin = useCallback((next?: File | string) => {
    if (next === current.current.input) return
    current.current = { input: next, key: current.current.key + 1 }
    controller.current?.preview(!!next)
    setRequest(current.current)
    setUnsaved(undefined)
  }, [controller])

  useEffect(() => {
    const navigate = () => begin(fragment())
    navigate()
    window.addEventListener('hashchange', navigate)
    window.addEventListener('popstate', navigate)
    return () => {
      window.removeEventListener('hashchange', navigate)
      window.removeEventListener('popstate', navigate)
    }
  }, [begin])

  function dismiss() {
    if (!input || current.current !== request) return
    clearFragment(input)
    begin()
  }

  async function accept(preview: Preview) {
    if (!input) return
    const persistence = controller.current
    const state = store.getState()
    const valid = () => persistence && persistence === controller.current && current.current === request
      && (typeof input === 'string' ? input === fragment() : !fragment()) && store.getState() === state
    const apply = async () => {
      const installed = readInstalledPacks()
      const local = packs.current
      const fresh = await inspectPortable(preview.plan, typeof input === 'string', local, installed)
      if (fresh.blocked || fresh.install !== preview.install
        || fresh.pack !== preview.pack && JSON.stringify(fresh.pack) !== JSON.stringify(preview.pack)) {
        throw new Error(fresh.blocked ?? 'Planet packs changed. Reopen this plan to review it.')
      }
      if (!persistence || !valid() || !await persistence.verifyPreview() || !valid() || packs.current !== local) {
        throw new Error('Local work changed. Cancel and review the saved working plan before loading.')
      }
      const custom = acceptedPack(fresh, installed)
      persistence.replace(fresh.state, custom)
      begin()
      // Retain the fragment through the actual transaction, including interrupted loads.
      const saved = await persistence.settled()
      if (current.current.key === key + 1 && controller.current === persistence) {
        if (saved) clearFragment(input)
        else setUnsaved(input)
      }
    }
    if (preview.install && navigator.locks) await navigator.locks.request(appStorageKey(CUSTOM_PACK_STORAGE_KEY), apply)
    else await apply()
  }
  const incoming = input ? { key, input, dismiss, accept } : undefined
  return {
    incoming, begin, pending: current,
    unsaved, acknowledge() {
      if (unsaved) clearFragment(unsaved)
      setUnsaved(undefined)
    },
  }
}
