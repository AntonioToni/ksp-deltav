import type { PlanetPack } from '../types/planner'
import { appStorageKey } from '../build/runtime'
import { MAX_PACK_BYTES, parsePlanetPackJson } from './planetPackImport'

export { MAX_PACK_BYTES, parsePlanetPackJson, type PackImportResult } from './planetPackImport'

export const MAX_CUSTOM_PACKS = 5
export const CUSTOM_PACK_STORAGE_KEY = 'ksp-deltav:custom-packs:v1'
const encoder = new TextEncoder()

function isEntry(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/** Report conflicts without overwriting a saved or built-in system. */
export function validateCustomPackAddition(pack: PlanetPack, existing: readonly PlanetPack[]): string | null {
  try {
    const parsed = parsePlanetPackJson(JSON.stringify(pack))
    if (parsed.status === 'error') return parsed.errors[0] ?? 'Invalid planet pack.'
    if (existing.some(candidate => candidate.id === pack.id)) return `A custom pack with ID “${pack.id}” already exists. Remove it first or use a new ID.`
    if (existing.length >= MAX_CUSTOM_PACKS) return `You can keep up to ${MAX_CUSTOM_PACKS} custom packs. Remove one before importing another.`
    return null
  } catch {
    return 'The custom pack could not be read as JSON.'
  }
}

/** Restore only validated entries; malformed local storage never reaches routing. */
export function readCustomPacks(storage: Pick<Storage, 'getItem'>): { packs: PlanetPack[]; warning: string | null } {
  try {
    const saved = storage.getItem(appStorageKey(CUSTOM_PACK_STORAGE_KEY))
    if (saved === null) return { packs: [], warning: null }
    if (saved.length > MAX_CUSTOM_PACKS * MAX_PACK_BYTES + 1024 || encoder.encode(saved).byteLength > MAX_CUSTOM_PACKS * MAX_PACK_BYTES + 1024) {
      return { packs: [], warning: 'Saved custom packs exceeded the supported size and could not be restored.' }
    }
    const envelope: unknown = JSON.parse(saved)
    if (!isEntry(envelope) || envelope.version !== 1 || !Array.isArray(envelope.packs)) {
      return { packs: [], warning: 'Saved custom packs use an unsupported format and could not be restored.' }
    }
    const packs: PlanetPack[] = []
    let skipped = envelope.packs.length > MAX_CUSTOM_PACKS
    for (const raw of envelope.packs.slice(0, MAX_CUSTOM_PACKS)) {
      const result = parsePlanetPackJson(JSON.stringify(raw))
      if (result.status === 'error' || packs.some(pack => pack.id === result.pack.id)) skipped = true
      else packs.push(result.pack)
    }
    return { packs, warning: skipped ? 'Some saved custom packs were invalid or duplicated and were not restored.' : null }
  } catch {
    return { packs: [], warning: 'Custom packs could not be restored from this browser. You can still import and use them for this session.' }
  }
}

/** Keep the in-memory feature usable when private mode or storage quotas block saving. */
export function saveCustomPacks(storage: Pick<Storage, 'setItem'>, packs: readonly PlanetPack[]): string | null {
  if (packs.length > MAX_CUSTOM_PACKS) return `Only ${MAX_CUSTOM_PACKS} custom packs can be saved.`
  const canonical: PlanetPack[] = []
  try {
    for (const pack of packs) {
      const result = parsePlanetPackJson(JSON.stringify(pack))
      if (result.status === 'error') return result.errors[0] ?? 'Invalid custom pack.'
      if (canonical.some(candidate => candidate.id === result.pack.id)) return 'Custom pack IDs must be unique.'
      canonical.push(result.pack)
    }
    storage.setItem(appStorageKey(CUSTOM_PACK_STORAGE_KEY), JSON.stringify({ version: 1, packs: canonical }))
    return null
  } catch {
    return 'This browser could not save custom packs. They remain available for this session; export a copy to keep them.'
  }
}
