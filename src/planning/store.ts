import type { MissionPlanning, PlanningState } from './state'

export type PlanningSlice = keyof PlanningState
export type Slice<K extends PlanningSlice> = NonNullable<PlanningState[K]>

type Publication = 'visit' | 'edit' | 'commit'

export function createPlanningStore(initial: PlanningState) {
  let state = structuredClone(initial)
  let replacement = 0
  let session = 0
  const listeners = new Set<(urgency: Publication) => void>()

  function publish(next: PlanningState, urgency: Publication) {
    state = next
    for (const listener of listeners) listener(urgency)
  }

  return {
    getState: () => state,
    getReplacement: () => replacement,
    getSession: () => session,
    subscribe(listener: (urgency: Publication) => void) {
      listeners.add(listener)
      return () => { listeners.delete(listener) }
    },
    // A first visit makes defaults available to all consumers and explicit
    // exports. Only an edit or explicit commit should schedule persistence.
    visit<K extends PlanningSlice>(key: K, seed: Slice<K>) {
      if (state[key] === undefined) publish({ ...state, [key]: seed }, 'visit')
    },
    change<K extends PlanningSlice>(key: K, update: (previous: Slice<K>) => Slice<K>, seed: Slice<K>, urgency: 'edit' | 'commit' = 'edit') {
      const previous = state[key]
      const next = update(previous ?? seed)
      if (next !== previous) publish({ ...state, [key]: next }, urgency)
    },
    /** Interactive pack changes retain only the reconciled mission. */
    switchPack(mission: MissionPlanning) {
      session++
      publish({ mission }, 'commit')
    },
    /** Replace a validated configuration in one publication, owning an independent copy. */
    replace(next: PlanningState) {
      const copy = structuredClone(next)
      replacement++
      session++
      publish(copy, 'commit')
    },
  }
}

export type PlanningStore = ReturnType<typeof createPlanningStore>
