import { useCallback, useEffect, useRef, useState } from 'react'
import { removePlanHash, routeAcceptedPlan } from '../app/navigation'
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

/** Own navigation above the workspace, which remounts on every atomic replacement. */
export function useIncomingPlan(store: PlanningStore, controller: React.RefObject<WorkingPersistence | null>,
  packs: React.RefObject<ReturnType<typeof readInstalledPacks>>) {
  const [request, setRequest] = useState(() => ({ key: 0, input: fragment() as File | string | undefined }))
  const current = useRef(request)
  const { input, key } = request
  // A Back/Forward traversal may leave an accepted entry while its write is
  // pending. Track receipts only for this document so reload still recovers.
  const receipts = useRef(new Map<string, { hash: string; saved: boolean }>())
  const [unsaved, setUnsaved] = useState<File | string>()
  const begin = useCallback((next?: File | string) => {
    if (next === current.current.input) return
    current.current = { input: next, key: current.current.key + 1 }
    controller.current?.preview(!!next)
    setRequest(current.current)
    setUnsaved(undefined)
  }, [controller])

  useEffect(() => {
    const navigate = () => {
      const receipt = receipts.current.get(history.state?.kspReceipt)
      if (receipt && receipt.hash === fragment()) {
        begin()
        if (receipt.saved) {
          receipts.current.delete(history.state.kspReceipt)
          removePlanHash(receipt.hash)
        }
      } else begin(fragment())
    }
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
    if (typeof input === 'string') removePlanHash(input)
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
        throw new Error('Local work changed. Review the current plan before loading.')
      }
      const custom = acceptedPack(fresh, installed)
      const receipt = typeof input === 'string' ? crypto.randomUUID() : undefined
      if (receipt && typeof input === 'string') receipts.current.set(receipt, { hash: input, saved: false })
      routeAcceptedPlan(fresh.plan.sections, receipt)
      persistence.replace(fresh.state, custom)
      begin()
      // Retain the fragment through the actual transaction, including interrupted loads.
      const saved = await persistence.settled()
      if (controller.current !== persistence) return
      if (receipt && typeof input === 'string') {
        if (history.state?.kspReceipt !== receipt || fragment() !== input) {
          if (saved) receipts.current.set(receipt, { hash: input, saved })
          else receipts.current.delete(receipt)
          return
        }
        receipts.current.delete(receipt)
        if (saved) removePlanHash(input)
        else setUnsaved(input)
      } else if (!saved && current.current.key === key + 1) setUnsaved(input)
    }
    if (preview.install && navigator.locks) await navigator.locks.request(appStorageKey(CUSTOM_PACK_STORAGE_KEY), apply)
    else await apply()
  }
  const incoming = input ? { key, input, dismiss, accept } : undefined
  return {
    incoming, begin, pending: current,
    unsaved, acknowledge() {
      if (typeof unsaved === 'string') removePlanHash(unsaved)
      setUnsaved(undefined)
    },
  }
}
