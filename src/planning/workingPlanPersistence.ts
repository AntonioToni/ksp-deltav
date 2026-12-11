import type { PlanetPack } from '../types/planner'
import { captureWorkingDraft, validatePlanningSnapshot } from './snapshots'
import { isRecord } from './snapshotInputs'
import type { PlanningStore } from './store'
import type { PlanningState } from './state'
import { readWorkingRecord, sameWorkingRevision, WORKING_RECORD_VERSION, type WorkingRead, type WorkingRepository } from './workingPlanDatabase'

export const WORKING_SAVE_DELAY = 350

type Problem = 'blocked' | 'unavailable' | 'interrupted' | 'quota' | 'unsupported' | 'invalid' | 'pack-missing' | 'pack-changed' | 'session-pack' | 'invalid-edit'
export type WorkingStatus =
  | { kind: 'loading' | 'ready' | 'saved' }
  | { kind: 'conflict'; canLoad: boolean }
  | { kind: 'recovery'; problem: Problem; packId?: string }
  | { kind: 'warning'; problem: Problem }

interface Options {
  store: PlanningStore
  open: () => Promise<WorkingRepository>
  activePack: (id: string) => PlanetPack | undefined
  installedPack: (id: string) => PlanetPack | undefined
  apply?: (state: PlanningState, pack?: PlanetPack) => void
  onStatus: (status: WorkingStatus) => void
  onSaved: (revision: string) => void
  capture?: typeof captureWorkingDraft
  validate?: typeof validatePlanningSnapshot
}

function storageProblem(error: unknown): Problem {
  if (error instanceof DOMException) {
    if (error.name === 'BlockedError') return 'blocked'
    if (error.name === 'QuotaExceededError') return 'quota'
    if (error.name === 'VersionError') return 'unsupported'
    if (error.name === 'AbortError') return 'interrupted'
  }
  return 'unavailable'
}

export function createWorkingPlanPersistence({
  store, open, activePack, installedPack, apply = state => store.replace(state), onStatus, onSaved,
  capture = captureWorkingDraft, validate = validatePlanningSnapshot,
}: Options) {
  let repository: WorkingRepository | undefined
  let base: WorkingRead | undefined
  let paused = true
  let restoring = false
  let disposed = false
  let applying = false
  let dirty = false
  let edited = 0
  let request = 0
  let timer: ReturnType<typeof setTimeout> | undefined
  let saving: Promise<void> | undefined
  let checkRequested = false
  let checking = false

  const cancelTimer = () => { clearTimeout(timer); timer = undefined }
  const status = (next: WorkingStatus) => { if (!disposed) onStatus(next) }

  function conflict(entry: WorkingRead) {
    paused = true
    cancelTimer()
    base = entry
    const record = readWorkingRecord(entry.value)
    status({ kind: 'conflict', canLoad: entry.present && record?.draft !== null })
  }

  async function restore(mode: 'startup' | 'load' | 'keep' | 'retry') {
    const attempt = ++request
    const edit = edited
    restoring = true
    paused = true
    cancelTimer()
    const obsolete = () => disposed || attempt !== request
    try {
      await saving
      if (obsolete()) return
      if (!repository) {
        const opened = await open()
        if (obsolete()) { opened.close(); return }
        repository = opened
      }
      const entry = await repository.read()
      if (obsolete()) return
      const previous = base
      base = entry
      if (mode === 'retry' && dirty && previous && sameWorkingRevision(previous, entry)) {
        paused = false
        return
      }
      if (edit !== edited || mode === 'keep' || mode !== 'load' && dirty) {
        if (entry.present) conflict(entry)
        else {
          paused = false
          status({ kind: 'ready' })
        }
        return
      }
      const record = readWorkingRecord(entry.value)
      if (!entry.present || record?.draft === null) {
        paused = false
        status({ kind: 'ready' })
        return
      }
      if (!record) {
        const unsupported = isRecord(entry.value) && Number.isInteger(entry.value.version) && entry.value.version !== WORKING_RECORD_VERSION
        status({ kind: 'recovery', problem: unsupported ? 'unsupported' : 'invalid' })
        return
      }
      const inputs: unknown = record.draft.inputs
      const packId = isRecord(inputs) && isRecord(inputs.mission) && typeof inputs.mission.packId === 'string'
        ? inputs.mission.packId : undefined
      const custom = packId === undefined ? undefined : installedPack(packId)
      const checked = await validate(record.draft, custom)
      if (obsolete()) return
      const current = await repository.read()
      if (obsolete()) return
      if (edit !== edited || !sameWorkingRevision(entry, current)) {
        conflict(current)
        return
      }
      if (packId !== undefined && installedPack(packId) !== custom) {
        status({ kind: 'recovery', problem: 'pack-changed', packId })
        return
      }
      if (checked.status === 'invalid') {
        const issues = checked.issues
        const problem = issues.some(item => item.code === 'planetary-compatibility' && item.issue.code === 'missing-pack')
          ? 'pack-missing' : issues.some(item => item.code === 'planetary-compatibility'
            && ['changed-custom-pack', 'changed-built-in-data', 'changed-reference-data'].includes(item.issue.code))
            ? 'pack-changed' : issues.some(item => item.code === 'unsupported-version') ? 'unsupported' : 'invalid'
        status({ kind: 'recovery', problem, packId })
        return
      }
      applying = true
      try { apply(checked.value, custom) }
      finally { applying = false }
      dirty = false
      paused = false
      status({ kind: 'saved' })
    } catch (error) {
      if (!obsolete()) {
        repository?.close()
        repository = undefined
        status({ kind: 'warning', problem: storageProblem(error) })
      }
    } finally {
      if (!obsolete()) {
        restoring = false
        if (!paused && dirty) flush()
        if (checkRequested) void check()
      }
    }
  }

  async function save(db: WorkingRepository, expected: WorkingRead, edit: number) {
    const state = store.getState()
    const id = state.mission.packId
    const custom = activePack(id)
    const old = () => disposed || paused || edit !== edited
    try {
      const result = await capture(state, custom)
      if (old()) return
      if (result.status === 'invalid') {
        status({ kind: 'warning', problem: 'invalid-edit' })
        return
      }
      if (custom) {
        const installed = installedPack(id)
        const compatible = installed && (installed === custom || (await validate(result.value, installed)).status === 'valid')
        if (old()) return
        if (!compatible || installedPack(id) !== installed) {
          status({ kind: 'warning', problem: 'session-pack' })
          return
        }
      }
      const written = await db.write(expected, result.value)
      if (disposed) return
      if (written.status === 'conflict') {
        conflict(written.entry)
        return
      }
      base = written.entry
      if (edit === edited) {
        dirty = false
        status({ kind: 'saved' })
      }
      if (written.entry.revision) onSaved(written.entry.revision)
    } catch (error) {
      if (!disposed && !paused) {
        const problem = storageProblem(error)
        if (problem === 'unavailable' || problem === 'unsupported') {
          db.close()
          repository = undefined
          paused = true
        }
        if (edit === edited || paused) status({ kind: 'warning', problem })
      }
    }
  }

  function flush() {
    cancelTimer()
    if (disposed || paused || saving || !dirty || !repository || !base) return
    const edit = edited
    saving = save(repository, base, edit).finally(() => {
      saving = undefined
      if (edited !== edit && !timer) flush()
    })
  }

  function changed(urgency: 'edit' | 'commit') {
    if (applying || disposed) return
    edited++
    dirty = true
    if (paused) return
    cancelTimer()
    if (urgency === 'commit') flush()
    else timer = setTimeout(flush, WORKING_SAVE_DELAY)
  }
  const unsubscribe = store.subscribe(changed)

  async function check() {
    checkRequested = true
    if (disposed || restoring || checking || !repository || !base) return
    checking = true
    const activeRequest = request
    try {
      while (checkRequested && !disposed && activeRequest === request && !restoring) {
        checkRequested = false
        await saving
        if (disposed || activeRequest !== request || restoring || !repository || !base) return
        const db = repository
        const observed: WorkingRead = base
        const current = await db.read()
        if (disposed || activeRequest !== request || restoring || base !== observed) continue
        if (!sameWorkingRevision(observed, current)) conflict(current)
      }
    } catch {
      // Notifications are advisory. The next write still compares revisions.
    } finally { checking = false }
  }

  return {
    /** Start after any incoming preview decision. A held startup cannot write. */
    start: (choice: 'restore' | 'keep-current' = 'restore') => restore(choice === 'restore' ? 'startup' : 'keep'),
    load: () => restore('load'),
    retry() {
      if (!repository || !base) return restore('retry')
      flush()
    },
    keep() {
      if (restoring || !base || !repository) return
      paused = false
      changed('commit')
    },
    packsChanged() {
      if (activePack(store.getState().mission.packId)) changed('edit')
    },
    check, flush,
    close() {
      disposed = true
      cancelTimer()
      unsubscribe()
      repository?.close()
    },
  }
}
