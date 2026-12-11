import type { MissionPlanning, PlanningState } from './state'

export type PlanningSlice = keyof PlanningState
export type Slice<K extends PlanningSlice> = NonNullable<PlanningState[K]>

export function createPlanningStore(initial: PlanningState) {
  let state = structuredClone(initial)
  let replacement = 0
  let session = 0
  const listeners = new Set<() => void>()

  function publish(next: PlanningState) {
    state = next
    for (const listener of listeners) listener()
  }

  return {
    getState: () => state,
    getReplacement: () => replacement,
    getSession: () => session,
    subscribe(listener: () => void) {
      listeners.add(listener)
      return () => { listeners.delete(listener) }
    },
    change<K extends PlanningSlice>(key: K, update: (previous: Slice<K>) => Slice<K>, seed: Slice<K>) {
      const previous = state[key]
      const next = update(previous ?? seed)
      if (next !== previous) publish({ ...state, [key]: next })
    },
    /** Interactive pack changes retain only the reconciled mission. */
    switchPack(mission: MissionPlanning) {
      session++
      publish({ mission })
    },
    /** Replace a validated configuration in one publication, owning an independent copy. */
    replace(next: PlanningState) {
      const copy = structuredClone(next)
      replacement++
      session++
      publish(copy)
    },
  }
}

export type PlanningStore = ReturnType<typeof createPlanningStore>
