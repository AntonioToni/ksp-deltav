import { useEffect, useRef, useState } from 'react'
import { campaigns, observeCampaigns, type LoadedCampaign } from '../campaign'
import { observeWorkingPlan } from '../planning/browserWorkingPlan'
import { listPlans } from '../planning/namedPlanDatabase'
import type { PlanningStore } from '../planning/store'
import { fresh, type Source } from './reviewModel'

// A different request synchronously hides the old value, even before the
// effect cleanup. No completion from a superseded request can enable Save.
export function useResult<T>(run: (() => Promise<T>) | null, generation = 0) {
  const [result, receive] = useState<{ generation: number; run: () => Promise<T>; value?: T; error?: string }>()
  useEffect(() => {
    if (!run) return
    let current = true
    run().then(value => {
      if (current) receive({ generation, run, value })
    }, error => {
      if (current) receive({ generation, run, error: error instanceof Error ? error.message : 'Unable to prepare the review.' })
    })
    return () => { current = false }
  }, [run, generation])
  return result?.run === run && result.generation === generation ? result : undefined
}

export async function library() {
  const result = await campaigns.list()
  if (result.status === 'error') throw Error(result.message)
  return result.value
}

export async function named() {
  try { return await listPlans() }
  catch { throw Error('Saved plans are unavailable. Check browser storage or use the working plan.') }
}

export function useChanges(base: LoadedCampaign | undefined, source: Source | undefined, store: PlanningStore,
  busy: boolean, changed: (message: string) => void) {
  const writing = useRef(false)
  useEffect(() => {
    if (busy) return
    let open = true
    const check = async () => {
      if (!base || writing.current) return
      const result = await campaigns.load(base.campaign.id)
      if (open && !writing.current && (result.status === 'error' || result.value.token !== base.token)) {
        changed('The campaign changed or is no longer available. Review it again before saving.')
      }
    }
    const checkSource = async () => {
      if (source && !writing.current && !await fresh(source, store) && open && !writing.current) {
        changed('The plan source changed or was deleted. Review it again before saving.')
      }
    }
    const stop = observeCampaigns(check)
    const plans = observeWorkingPlan({ check: checkSource, flush() {}, packsChanged: checkSource }, 'named')
    const unsubscribe = store.subscribe(checkSource)
    return () => { open = false; stop(); plans.close(); unsubscribe() }
  }, [base, source, store, busy, changed])
  return writing
}
