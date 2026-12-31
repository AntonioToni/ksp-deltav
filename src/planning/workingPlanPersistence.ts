import type { PlanetPack } from '../types/planner'
import { captureWorkingDraft, validatePlanningSnapshot } from './snapshots'
import { isRecord } from './snapshotInputs'
import type { PlanningStore } from './store'
import type { PlanningState } from './state'
import { readWorkingRecord, sameWorkingRevision, WORKING_RECORD_VERSION, type PlanSource, type WorkingRead, type WorkingRepository } from './workingPlanDatabase'

export const WORKING_SAVE_DELAY = 350

type Problem = 'blocked' | 'unavailable' | 'interrupted' | 'quota' | 'unsupported' | 'invalid' | 'pack-missing' | 'pack-changed' | 'session-pack' | 'invalid-edit'
export type WorkingStatus =
  | { kind: 'loading' | 'ready' | 'pending' | 'saved' }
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
  // Recovery can display an observed revision before it is safe to autosave against it.
  let observed: WorkingRead | undefined
  let writeBaseline: WorkingRead | undefined
  let source: PlanSource | undefined
  let paused = true
  let previewing = false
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
  let current: WorkingStatus = { kind: 'loading' }
  const listeners = new Set<() => void>()
  function status(next: WorkingStatus) {
    if (disposed) return
    current = next
    if (next.kind !== 'pending') onStatus(next)
    for (const listener of listeners) listener()
  }

  function conflict(entry: WorkingRead) {
    paused = true
    cancelTimer()
    observed = entry
    writeBaseline = undefined
    const record = readWorkingRecord(entry.value)
    status({ kind: 'conflict', canLoad: entry.present && record?.draft !== null })
  }

  // A notification is never write authority. Only a fully validated, re-read
  // revision can replace a clean baseline while the incoming gate is held.
  async function reconcile(entry: WorkingRead) {
    if (previewing && !dirty && current.kind !== 'recovery' && entry.present && readWorkingRecord(entry.value)?.draft !== null) {
      await restore('refresh')
    } else conflict(entry)
  }

  async function restore(mode: 'startup' | 'load' | 'keep' | 'retry' | 'refresh') {
    const attempt = ++request
    const edit = edited
    restoring = true
    paused = true
    cancelTimer()
    const obsolete = () => disposed || attempt !== request
    try {
      await saving
      if (obsolete()) return
      if (mode !== 'retry') writeBaseline = undefined
      if (!repository) {
        const opened = await open()
        if (obsolete()) { opened.close(); return }
        repository = opened
      }
      const entry = await repository.read()
      if (obsolete()) return
      const previous = observed
      observed = entry
      if (mode === 'retry' && dirty && writeBaseline && sameWorkingRevision(writeBaseline, entry)) {
        paused = false
        return
      }
      writeBaseline = undefined
      const record = readWorkingRecord(entry.value)
      const draft = record?.draft
      const missing = !entry.present || draft === null
      if (missing && (mode === 'refresh' || mode === 'load' || mode === 'retry' && previous && !sameWorkingRevision(previous, entry))) {
        conflict(entry)
        return
      }
      if (entry.present && (edit !== edited || mode === 'keep' || mode !== 'load' && dirty)) {
        conflict(entry)
        return
      }
      if (missing) {
        writeBaseline = entry
        paused = false
        status({ kind: 'ready' })
        return
      }
      if (!draft) {
        const unsupported = isRecord(entry.value) && Number.isInteger(entry.value.version) && entry.value.version !== WORKING_RECORD_VERSION
        status({ kind: 'recovery', problem: unsupported ? 'unsupported' : 'invalid' })
        return
      }
      const inputs: unknown = draft.inputs
      const packId = isRecord(inputs) && isRecord(inputs.mission) && typeof inputs.mission.packId === 'string'
        ? inputs.mission.packId : undefined
      const custom = packId === undefined ? undefined : installedPack(packId)
      const checked = await validate(draft, custom)
      if (obsolete()) return
      const current = await repository.read()
      if (obsolete()) return
      if (mode === 'startup' && previewing && !dirty && !sameWorkingRevision(entry, current)) {
        await reconcile(current)
        return
      }
      if (edit !== edited || !sameWorkingRevision(entry, current) || mode === 'refresh' && !previewing) {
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
      source = record.source
      writeBaseline = entry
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

  async function save(db: WorkingRepository, expected: WorkingRead, edit: number, explicit: boolean) {
    const state = store.getState()
    const id = state.mission.packId
    const custom = activePack(id)
    const old = () => disposed || paused || (previewing && !explicit) || edit !== edited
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
      const written = source ? await db.write(expected, result.value, source) : await db.write(expected, result.value)
      if (disposed) return
      if (written.status === 'conflict') {
        conflict(written.entry)
        return
      }
      observed = written.entry
      writeBaseline = written.entry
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

  function flush(explicit = false) {
    cancelTimer()
    if (disposed || paused || (previewing && !explicit) || saving || !dirty || !repository || !writeBaseline) return
    if (current.kind !== 'pending') status({ kind: 'pending' })
    const edit = edited
    saving = save(repository, writeBaseline, edit, explicit).finally(() => {
      saving = undefined
      // An unsuccessful preservation attempt must not authorize the
      // incoming replacement against an unvalidated or conflicting record.
      if (explicit && dirty && observed && current.kind === 'warning') conflict(observed)
      if (edited !== edit && !timer) flush()
    })
  }

  function changed(urgency: 'edit' | 'commit') {
    if (applying || disposed) return
    edited++
    dirty = true
    if (paused) return
    if (current.kind !== 'pending') status({ kind: 'pending' })
    cancelTimer()
    if (urgency === 'commit') flush()
    else timer = setTimeout(() => flush(), WORKING_SAVE_DELAY)
  }
  const unsubscribe = store.subscribe(urgency => {
    if (urgency !== 'visit') changed(urgency)
  })

  async function check() {
    checkRequested = true
    if (disposed || restoring || checking || !repository || !observed) return
    checking = true
    const activeRequest = request
    try {
      while (checkRequested && !disposed && activeRequest === request && !restoring) {
        checkRequested = false
        await saving
        if (disposed || activeRequest !== request || restoring || !repository || !observed) return
        const db = repository
        const previous: WorkingRead = observed
        const current = await db.read()
        if (disposed || activeRequest !== request || restoring || observed !== previous) continue
        if (!sameWorkingRevision(previous, current)) await reconcile(current)
      }
    } catch {
      // Notifications are advisory. The next write still compares revisions.
    } finally {
      checking = false
      if (checkRequested && !restoring) void check()
    }
  }

  return {
    subscribe(listener: () => void) {
      listeners.add(listener)
      return () => { listeners.delete(listener) }
    },
    getStatus: () => current,
    getSource: () => source,
    associate(next?: PlanSource) {
      source = next
      changed('commit')
      for (const listener of listeners) listener()
    },
    // A named Open or New is an edit, never permission to bypass working recovery.
    replace(state: PlanningState, pack?: PlanetPack, next?: PlanSource) {
      const previous = source
      source = next
      try { apply(state, pack) }
      catch (error) { source = previous; throw error }
    },
    // Independent of recovery. Releasing this gate never grants a write baseline.
    preview(hold: boolean) {
      previewing = hold
      if (hold) {
        cancelTimer()
        if (!dirty && !restoring && current.kind === 'conflict' && current.canLoad) void restore('refresh')
      } else flush()
    },
    async settled() {
      // Drain any edits queued during capture without retrying a failed transaction.
      while (saving || timer) {
        if (saving) await saving
        else flush()
      }
      return !dirty && current.kind === 'saved'
    },
    // A copy may include local, unsaved edits. Verify its durable baseline
    // without flushing unrelated drafts or loading another tab's replacement.
    async verifyWorkingSource() {
      await saving
      if (disposed || restoring || !repository || !writeBaseline) return false
      const expected = writeBaseline
      try {
        const latest = await repository.read()
        if (disposed || restoring || expected !== writeBaseline) return false
        if (sameWorkingRevision(latest, expected)) return true
        conflict(latest)
      } catch { /* Denied or interrupted read. Keep the local plan intact. */ }
      return false
    },
    async verifyPreview() {
      await saving
      if (!previewing || disposed || restoring || current.kind === 'conflict' || current.kind === 'recovery') return false
      if (!repository || !writeBaseline) return current.kind === 'warning' && paused
      const latest = await repository.read()
      if (!previewing || disposed || restoring || !writeBaseline) return false
      if (!sameWorkingRevision(latest, writeBaseline)) {
        await reconcile(latest)
        return false
      }
      return true
    },
    start: (choice: 'restore' | 'keep-current' = 'restore') => restore(choice === 'restore' ? 'startup' : 'keep'),
    load: () => restore('load'),
    retry() {
      if (!repository || !observed) return restore('retry')
      flush()
    },
    keep() {
      if (restoring || !observed || !repository) return
      writeBaseline = observed
      paused = false
      changed('commit')
      // Explicitly preserving this tab must commit this copy, not merely
      // authorize a later incoming plan to overwrite the observed record.
      if (previewing) flush(true)
    },
    packsChanged() {
      if (activePack(store.getState().mission.packId)) changed('edit')
    },
    check, flush: () => flush(),
    close() {
      disposed = true
      cancelTimer()
      unsubscribe()
      repository?.close()
    },
  }
}

export type WorkingPersistence = ReturnType<typeof createWorkingPlanPersistence>
