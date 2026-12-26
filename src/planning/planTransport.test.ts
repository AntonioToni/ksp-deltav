import { describe, expect, it, vi } from 'vitest'
import exampleJson from '../../docs/examples/custom-pack.json?raw'
import { resolveDeploymentContext } from '../build/deployment'
import { stockPack } from '../data/stock'
import type { PlanetPack } from '../types/planner'
import { defaultMission } from './state'
import { capturePortablePlan, type PortablePlanningPlan } from './snapshots'
import { decodeFragment, encodePlan, maxFragmentBytes, maxPlanBytes, maxUrlLength, preferredUrlLength, readPlanFile } from './planTransport'
import { inspectPortable } from './portablePlans'

const production = resolveDeploymentContext({})
const preview = resolveDeploymentContext({ previewPRNumber: '24' })
const origin = 'https://isolated.example'
const empty = { packs: [], warning: null }
async function capture(custom?: PlanetPack) {
  const snapshot = await capturePortablePlan({ mission: defaultMission(custom ?? stockPack, !custom) }, custom)
  if (snapshot.status === 'invalid') throw new Error('test fixture failure')
  return snapshot.value
}

describe('plan transport', () => {
  it('uses the production canonical or isolated preview URL, with no supplied destination', async () => {
    const plan = await capture()
    const result = await encodePlan(plan, production, origin)
    expect(result.url).toMatch(/^https:\/\/ksp\.antoniotoni\.com\/#plan=1\.gz\./)
    expect((await encodePlan(plan, preview, origin)).url).toBe(result.url?.replace(production.canonicalUrl, origin + '/'))
    expect(await decodeFragment(new URL(result.url!).hash)).toEqual(plan)
    vi.stubGlobal('DecompressionStream', undefined)
    try { await expect(decodeFragment(new URL(result.url!).hash)).rejects.toThrow('cannot decompress') }
    finally { vi.unstubAllGlobals() }
  })

  it('falls back to raw with no compression and measures the full URL before generation', async () => {
    vi.stubGlobal('CompressionStream', undefined)
    try {
      const plan = await capture()
      const raw = await encodePlan(plan, production, origin)
      expect(raw.url).toContain('#plan=1.raw.')
      expect(await decodeFragment(new URL(raw.url!).hash)).toEqual(plan)
      const long = { ...production, canonicalUrl: production.canonicalUrl + 'a'.repeat(maxUrlLength - raw.url!.length) }
      const result = await encodePlan(plan, long, origin)
      expect(result.url!.length).toBe(maxUrlLength)
      expect(result.url!.length).toBeGreaterThan(preferredUrlLength)
      expect(result.note).toContain('long links')
      expect((await encodePlan(plan, { ...long, canonicalUrl: long.canonicalUrl + 'a' }, origin)).url).toBeUndefined()
    } finally { vi.unstubAllGlobals() }
  })

  it('rejects noncanonical encodings, unsupported versions, broken streams and invalid UTF-8', async () => {
    for (const fragment of ['#plan=1.raw.', '#plan=1.gz.e30', '#plan=2.gz.e30', '#plan=1.raw.e31', '#plan=1.raw._w',
      '#plan=1.raw.a', '#plan=1.raw.e30=', '#plan=1.raw.+', '#plan=1.zip.e30', '#plan=' + 'A'.repeat(maxUrlLength)]) {
      await expect(decodeFragment(fragment)).rejects.toThrow()
    }
    await expect(readPlanFile(new Blob([new Uint8Array([0xff])]))).rejects.toThrow('UTF-8')
  })

  it('bounds inflation even with tiny compressed input and checks file size before reading', async () => {
    const stream = new Blob([' '.repeat(maxFragmentBytes) + '{}']).stream().pipeThrough(new CompressionStream('gzip'))
    const bytes = new Uint8Array(await new Response(stream).arrayBuffer())
    const payload = btoa(String.fromCharCode(...bytes)).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '')
    await expect(decodeFragment('#plan=1.gz.' + payload)).rejects.toThrow('oversized')
    const file = new Blob(['x'.repeat(maxPlanBytes + 1)])
    const read = vi.spyOn(file, 'arrayBuffer')
    await expect(readPlanFile(file)).rejects.toThrow('1.5 MiB')
    expect(read).not.toHaveBeenCalled()
    const oversized = { ...await capture(), padding: 'x'.repeat(maxFragmentBytes) }
    expect((await encodePlan(oversized, production, origin)).url).toBeUndefined()
    await expect(encodePlan({ ...oversized, padding: 'x'.repeat(maxPlanBytes) } as PortablePlanningPlan, production, origin)).rejects.toThrow('1.5 MiB')
  })

  it('distinguishes local records and standalone packs from self-contained custom JSON', async () => {
    const pack = JSON.parse(exampleJson) as PlanetPack
    const plan = await capture(pack)
    const result = await encodePlan(plan, production, origin)
    expect(result.url).toBeUndefined()
    const data = await readPlanFile(new Blob([result.json]))
    expect((await inspectPortable(data, false, empty, empty)).install).toBe(true)
    const installed = { packs: [pack], warning: null }
    expect((await inspectPortable(data, false, installed, installed)).pack).toBe(pack)
    const changed = structuredClone(installed)
    changed.packs[0]!.maneuvers[0]!.deltaV++
    expect((await inspectPortable(data, false, installed, changed)).blocked).toContain('different pack')
    const full = { ...empty, packs: Array.from({ length: 5 }, (_, i) => ({ ...pack, id: 'existing' + i })) }
    expect((await inspectPortable(data, false, full, full)).blocked).toContain('up to 5')
    await expect(inspectPortable(data, true, empty, empty)).rejects.toThrow('JSON file')
    const inspect = (data: unknown) => inspectPortable(data, false, empty, empty)
    await expect(inspect(pack)).rejects.toThrow('Planet packs')
    await expect(inspect({ ...plan, version: 42 })).rejects.toThrow('Unsupported')
    await expect(inspect({ ...plan, customPack: undefined })).rejects.toThrow()
    await expect(inspect({ ...plan, customPack: { ...pack, padding: 'x'.repeat(1024 * 1024) } })).rejects.toThrow('1 MiB')
    for (const kind of ['ksp-deltav-named', 'ksp-deltav-working']) await expect(inspect({ kind })).rejects.toThrow('local record')
  })
})
