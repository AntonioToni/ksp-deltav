import { describe, expect, it, vi } from 'vitest'
import exampleJson from '../../docs/examples/custom-pack.json?raw'
import { resolveDeploymentContext } from '../build/deployment'
import { encodePlan } from '../planning/planTransport'
import { capturePortablePlan, captureWorkingDraft } from '../planning/snapshots'
import { defaultMission, defaultRadio, defaultRelay, defaultSignals, type BodyDraft } from '../planning/state'
import { createPlanningStore } from '../planning/store'
import type { PlanetPack } from '../types/planner'
import { parsePlanetPackJson } from '../utils/customPacks'
import { deriveOrbitalPeriod } from '../utils/orbitalGeometry'
import { applyOrbitalOverrides, type OrbitalElementDraft } from '../utils/orbitalOverrides'
import { calculateOrbitalSignal } from '../utils/orbitalSignals'
import { bodyCharacteristics } from './bodyCharacteristics'
import { createBodyLibrary, type BodyFact } from './bodyLibrary'
import { largeBodyPack } from './bodyLibrary.fixture'
import { celestialBodyImage } from './celestialBodyImages'
import { opmKcalbelohPack } from './kcalbeloh'
import { opmPack } from './opm'
import { createPlanetarySystem } from './planetarySystem'
import { builtInConfigurations, planetPacks } from './planetPacks'
import { rssPack } from './rss'
import { stockPack } from './stock'

const haven: PlanetPack = JSON.parse(exampleJson)
const ike = 'stock:ike'
const rows = (items: BodyFact[]) => Object.fromEntries(items.map(row => [row.label, row.value]))

describe('Body library hierarchy and references', () => {
  it('indexes every authored body exactly once without mutating workspace eligibility', () => {
    expect(planetPacks.map(pack => pack.bodies.length)).toEqual([17, 32, 33, 50, 65, 48, 63])
    for (const pack of planetPacks) {
      const inventory = [...pack.bodies]
      const library = createBodyLibrary(pack)
      expect(library.search('').map(body => body.id).sort()).toEqual(inventory.map(body => body.id).sort())
      expect(library.initialId).toBe(pack.transferHubBodyId)
      for (const body of inventory) {
        const entry = library.record(body.id)!
        expect(entry.body).toBe(body)
        expect(library.ancestors(body.id).at(-1)?.id ?? null).toBe(body.parentId)
        if (body.parentId) expect(library.children(body.parentId)).toContain(body)
        for (const section of [entry.physical, entry.orbital, entry.local]) {
          if (!section) continue
          for (const source of section.sources) expect(source.url).toMatch(/^https:\/\//)
          for (const fact of section.facts) expect(fact.value).not.toMatch(/NaN|Infinity|undefined/)
        }
      }
      expect(pack.bodies).toEqual(inventory)
    }
  })

  it('uses the parent μ for the period, local μ for gravity and escape, and separates altitude and radii', () => {
    const library = createBodyLibrary(stockPack)
    const entry = library.record(ike)!
    expect(entry.type).toBe('Moon of Duna')
    expect(library.children('stock:duna')).toEqual([entry.body])
    expect(library.record('stock:duna')!.summary).toContainEqual({ label: 'Moon', value: 'Ike' })
    expect(rows(entry.physical.facts)).toMatchObject({
      'Reference radius': '130 km', 'Surface gravity': '1.1 m/s² · 0.11 g', 'Escape velocity': '0.53 km/s',
      'Gravitational parameter (μ)': '1.85684 × 10¹⁰ m³/s²', Atmosphere: 'No', 'Atmosphere height': '0 km',
    })
    expect(entry.physical.sources.map(s => s.id)).toEqual(['stock-physical-reference'])
    expect(entry.local!.sources[0]?.id).toBe('commnet-stock-bodies')
    expect(entry.orbital.sources[0]?.id).toBe('stock-orbital-elements')
    expect(rows(entry.orbital.facts)).toMatchObject({
      'Semi-major axis': '3,200 km', 'Orbital period': '3.033 Kerbin days', Inclination: '0.2°', Eccentricity: '0.03',
    })
    expect(entry.orbital.notes.join(' ')).toMatch(/65,517\.862 s.*Duna’s μ/)
    expect(rows(entry.local!.facts)).toMatchObject({ 'Reference low orbit': '10 km', 'Sphere of influence': '1,049.599 km' })
    expect(rows(library.record('stock:kerbin')!.orbital.facts)).toMatchObject({ Inclination: '0°', Eccentricity: '0' })
    const star = library.record('stock:kerbol')!
    expect(star.orbital.facts).toEqual([])
    expect(star.orbital.notes.join()).toContain('Not applicable')
    expect(rows(star.physical.facts)['Reference radius']).toBe('261,600 km')
    const giant = library.record('stock:jool')!
    expect(giant.type).toBe('Gas giant')
    expect(rows(giant.physical.facts)).toHaveProperty('Gravity at reference radius')
    expect(rows(giant.physical.facts)['Landable surface']).toBe('No')
  })

  it('uses the selected parent and source for Eeloo and follows moons of moons', () => {
    const stock = createBodyLibrary(stockPack)
    const opm = createBodyLibrary(opmPack)
    expect(stock.record('stock:eeloo')!.orbital.title).toBe('Orbit around Kerbol')
    expect(opm.record('stock:eeloo')!.orbital.title).toBe('Orbit around Sarnus')
    expect(opm.record('stock:eeloo')!.physical.credit).toBe('OPM')
    expect(opm.ancestors('opm:tal').map(body => body.name)).toEqual(['Kerbol', 'Urlum', 'Wal'])
    expect(stock.record('opm:tal')).toBeUndefined()
  })

  it('retains the RSS frame, adjusted dimensions, tiny nonzeros, retrograde angles and 24-hour days', () => {
    const library = createBodyLibrary(rssPack)
    const earth = library.record('rss:earth')!
    expect(rows(earth.orbital.facts)['Orbital period']).toMatch(/^365\.\d+ Earth days$/)
    expect(earth.orbital.notes.join()).toContain('B1950.0')
    expect(rows(library.record('rss:phobos')!.physical.facts)['Reference radius']).toBe('7.25 km')
    expect(rows(library.record('rss:phobos')!.local!.facts)['Sphere of influence']).toBe('47 km')
    expect(rows(library.record('rss:charon')!.orbital.facts).Eccentricity).toBe('5.08223 × 10⁻⁵')
    expect(rows(library.record('rss:triton')!.orbital.facts).Inclination).toBe('156.834°')
    expect(rows(library.record('rss:sun')!.physical.facts)['Gravity at reference radius']).not.toBe('Unavailable')
  })

  it.each(builtInConfigurations)('respects the stellar patch and portal settings in $pack.name', ({ pack, basePackId, settings }) => {
    const library = createBodyLibrary(pack)
    const star = library.record('stock:kerbol')!
    expect(rows(star.physical.facts)['Reference radius']).toBe('63,245.4 km')
    expect(star.physical.notes.join()).toContain('RealisticStarSize')
    const duna = library.record('stock:duna')!
    expect(duna.orbital.notes.join()).toContain('RealisticStarSize')
    expect(duna.orbital.sources.map(source => source.id)).toContain('kcalbeloh-star-size-orbits')
    const first = library.record('kcalbeloh:wh3141a')
    const second = library.record('kcalbeloh:wh3141b')
    if (settings?.wormholes) {
      expect(first!.body.parentId).toBe(basePackId === 'opm' ? 'opm:sarnus' : 'stock:jool')
      expect(second!.body.parentId).toBe('kcalbeloh:sera')
      expect(first!.physical.facts).toEqual([])
      expect(second!.orbital.notes.join()).toContain('Not applicable')
    } else {
      expect(first).toBeUndefined()
      expect(second).toBeUndefined()
    }
  })

  it('finds distant names by substring with full ancestry and preserves binary and special-body exceptions', () => {
    const library = createBodyLibrary(opmKcalbelohPack)
    const names = library.search(' NOi ')
    expect(names.map(body => body.name).sort()).toEqual(['Noi', 'Noira'])
    const path = library.ancestors('kcalbeloh:noi')
    expect(path.map(body => body.name)).toEqual(['Kerbol', 'Kcalbeloh', 'Sunorc'])
    const center = library.record('kcalbeloh:simesystem')!
    expect(library.ancestors('kcalbeloh:noira')).toEqual([...path, center.body])
    expect(rows(center.physical.facts)).toHaveProperty('Model radius')
    expect(rows(center.physical.facts)).not.toHaveProperty('Landable surface')
    expect(rows(library.record('kcalbeloh:noira')!.orbital.facts)).toMatchObject({ 'Semi-major axis': '57,982.5 km', Inclination: '168°' })
    expect(celestialBodyImage(opmKcalbelohPack.id, 'kcalbeloh:noira')).toBeUndefined()
    for (const id of ['kcalbeloh:simetra', 'kcalbeloh:simeht']) {
      const orbit = library.record(id)!.orbital
      expect(orbit.notes.join()).toContain('Explicit binary period patch · 46140.9776743941 s')
      expect(orbit.sources.map(source => source.id)).toContain('kcalbeloh-orbit-periods')
    }
    const efil = library.record('kcalbeloh:efil')!
    expect(rows(efil.orbital.facts).Inclination).toBe('-3°')
    expect(efil.orbital.notes.join()).toContain('mean anomaly')
    expect(library.record('kcalbeloh:kcalbeloh')!.orbital.notes.join()).toContain('omits an explicit epoch')
  })

  it('keeps unsourced bodies, real flags and low orbits without borrowing namesake values or links', () => {
    const library = createBodyLibrary(haven)
    expect(library.search('').map(body => body.name)).toEqual(['Ember', 'Haven', 'Pebble'])
    const pebble = library.record('example:pebble')!
    expect(rows(pebble.physical.facts)).toMatchObject({
      'Reference radius': 'Unavailable', 'Gravitational parameter (μ)': 'Unavailable', 'Landable surface': 'Yes',
      Atmosphere: 'No', 'Atmosphere height': 'Unavailable',
    })
    expect(pebble.orbital.facts.every(row => row.value === 'Unavailable')).toBe(true)
    expect(rows(pebble.local!.facts)['Sphere of influence']).toBe('Unavailable')
    const imported = createBodyLibrary({ ...stockPack, id: 'community', sources: [{ id: 'stock-physical-reference', url: 'javascript:alert(1)', title: 'Unknown' }] })
    expect(imported.record('stock:duna')!.type).toBe('Planet')
    expect(rows(imported.record(ike)!.physical.facts)['Reference radius']).toBe('Unavailable')
    expect(imported.record(ike)!.physical.sources).toEqual([])
    expect(celestialBodyImage(imported.pack.id, ike)).toBeUndefined()
    expect(imported.record('constructor')).toBeUndefined()
    expect(createBodyLibrary({ ...haven, bodies: [] }).initialId).toBeUndefined()
  })

  it('rejects invalid SI inputs and skips invalid low-orbit altitudes', () => {
    const { catalog, references } = createPlanetarySystem(stockPack)
    const item = catalog.bodies.find(body => body.id === ike)!
    const node = stockPack.nodes.find(node => node.kind === 'orbit' && node.bodyId === ike)!
    const pack = { ...stockPack, nodes: [...[NaN, -10, 0].map(altitudeKm => ({ ...node, altitudeKm })), ...stockPack.nodes] }
    for (const invalid of [{ radiusM: NaN }, { radiusM: 0 }, { gravitationalParameter: Infinity }, { gravitationalParameter: -1 }]) {
      const inputs = { ...catalog, bodies: [{ ...item, ...invalid }] }
      const facts = bodyCharacteristics(references.bodies.get(ike)!, pack, inputs, references)
      expect(facts.gravity).toBeUndefined()
      expect(facts.escapeKmS).toBeUndefined()
      expect(facts.lowOrbitKm).toBe(10)
    }
  })

  it('accepts multiple roots, deep nesting and duplicate paths at the legal import limit', () => {
    const parsed = parsePlanetPackJson(JSON.stringify(largeBodyPack(haven)))
    if (parsed.status !== 'success') throw new Error(parsed.errors.join('\n'))
    const library = createBodyLibrary(parsed.pack)
    expect(library.byId.size).toBe(100)
    expect(library.roots).toHaveLength(2)
    expect(library.ancestors('fixture:moon-14')).toHaveLength(12)
    expect(library.search('twin').map(body => body.id)).toEqual(['fixture:moon-1', 'fixture:moon-2'])
    expect(library.search('twin').every(body => library.duplicate(body.id))).toBe(true)
    expect(library.search('noira')).toEqual([])
  })
})
describe('Effective values without implicit visits or edits', () => {
  const library = createBodyLibrary(stockPack)
  const { references, signalBodies } = createPlanetarySystem(stockPack)
  const mission = defaultMission(stockPack, true)
  const relay = defaultRelay(references.bodies.get(ike), references.relayPreset(ike), defaultRadio(stockPack.id))
  const draft = relay.profiles.get(ike)!
  const signals = defaultSignals(signalBodies, stockPack.transferHubBodyId, ike)

  it('leaves store, working draft, portable plan and share URL unchanged with planning slices still absent', async () => {
    const store = createPlanningStore({ mission })
    const listener = vi.fn()
    store.subscribe(listener)
    const snapshot = async () => {
      const current = store.getState()
      const plan = await capturePortablePlan(current)
      if (plan.status !== 'valid') throw new Error(JSON.stringify(plan.issues))
      const draft = await captureWorkingDraft(current)
      expect(draft.status).toBe('valid')
      const share = await encodePlan(plan.value, resolveDeploymentContext({}), '')
      return JSON.stringify({ plan, draft, share })
    }
    const before = await snapshot()
    const original = store.getState()
    for (const body of library.search('')) library.record(body.id, original)
    expect(store.getState()).toBe(original)
    expect(store.getState()).toEqual({ mission })
    expect(listener).not.toHaveBeenCalled()
    expect([store.getReplacement(), store.getSession()]).toEqual([0, 0])
    expect(await snapshot()).toBe(before)
  })

  it('compares valid relay edits in km and SI, ignoring invalid input, reset and replacement', () => {
    const store = createPlanningStore({ mission })
    const set = (changes: Partial<BodyDraft>) => store.change('relay', prev =>
      ({ ...prev, profiles: new Map([[ike, { ...draft, edited: true, ...changes }]]) }), relay)
    const read = () => library.record(ike, store.getState())!
    set({ radius: '135' })
    expect(read().differences).toEqual([{ label: 'Network · Body radius', value: '135 km', detail: 'Reference 130 km · Network edit' }])
    expect(rows(read().physical.facts)['Reference radius']).toBe('130 km')
    set({ atmosphere: '0.5', mu: '1.9e10', soi: '' })
    expect(rows(read().differences)).toEqual({
      'Network · Atmosphere height': '0.5 km', 'Network · Gravitational parameter': '19000000000 m³/s²',
      'Network · Sphere of influence': 'Not supplied',
    })
    for (const changes of [{ mu: '' }, { soi: '125' }, { atmosphere: '-1' }, draft]) {
      set({ radius: '135', ...changes })
      expect(read().differences).toEqual([])
    }
    set({ radius: '135' })
    expect(createBodyLibrary(opmPack).record(ike, store.getState())!.differences).toEqual([])
    store.replace({ mission, relay })
    expect(read().differences).toEqual([])
    expect(store.getSession()).toBe(1)
  })

  it('requires explicit compatible adoption and keeps custom references unavailable', () => {
    const custom = { ...stockPack, id: 'community' }
    const imported = createBodyLibrary(custom)
    const preset = createPlanetarySystem(custom).references.matchingRelayPreset(ike)!.preset
    const read = (profile: BodyDraft) => imported.record(ike, {
      mission: defaultMission(custom, false), relay: { ...relay, profiles: new Map([[ike, profile]]) },
    })!
    expect(read(draft).differences).toEqual([])
    const adopted = { ...draft, adoptedPreset: preset }
    const entry = read(adopted)
    expect(rows(entry.physical.facts)['Reference radius']).toBe('Unavailable')
    expect(entry.differences).toHaveLength(4)
    expect(entry.differences.every(row => row.detail?.startsWith('Adopted '))).toBe(true)
    expect(rows(read({ ...adopted, radius: '135', edited: true }).differences)['Network · Body radius']).toBe('135 km')
    expect(read({ ...draft, adoptedPreset: { ...preset, radiusM: 123 } }).differences).toEqual([])
  })

  it('matches Signals units, axis-derived parent period, explicit precedence and invalid draft handling', () => {
    const read = (edit: OrbitalElementDraft) => library.record(ike, {
      mission, signals: { ...signals, orbitalDrafts: new Map([[ike, edit]]) },
    })!
    const entry = read({ semiMajorAxisM: '0.0035', meanAnomalyAtEpochRad: '30' })
    expect(rows(entry.differences)).toEqual({
      'Signals · Semi-major axis': '0.0035 Gm', 'Signals · Mean anomaly at epoch': '30°',
      'Signals · Orbital period': String(deriveOrbitalPeriod(3_500_000, 301363211975)) + ' s',
    })
    expect(rows(entry.orbital.facts)['Semi-major axis']).toBe('3,200 km')
    expect(entry.differences.find(row => row.label.endsWith('Orbital period'))?.detail).toContain('parent μ')
    const explicit = read({ semiMajorAxisM: '0.0035', periodS: '66000' })
    expect(rows(explicit.differences)['Signals · Orbital period']).toBe('66000 s')
    expect(read({ semiMajorAxisM: '0.0035', inclinationDeg: '-' }).differences).toEqual([])
    expect(read({ periodS: '0' }).differences).toEqual([])
    expect(read({ semiMajorAxisM: '0.0032' }).differences).toEqual([])
  })

  it('uses the Signals axis ceiling and never reports a zero period from underflow', () => {
    const { catalog } = createPlanetarySystem(stockPack)
    const compare = (axis: string) => {
      const orbitalDrafts = new Map([[ike, { semiMajorAxisM: axis }]])
      const modified = applyOrbitalOverrides(catalog.bodies, orbitalDrafts)
      const result = calculateOrbitalSignal({
        bodies: modified.bodies, bodyAId: 'stock:duna', bodyBId: ike, geometry: 'actual',
        positionMode: 'date', phaseDeg: 0, utS: 0, powerA: 1e11, powerB: 1e11, rangeMultiplier: 1, occlusionFactor: 1,
      })
      const record = library.record(ike, { mission, signals: { ...signals, orbitalDrafts } })!
      return { result, record }
    }
    const ceiling = compare('10000000')
    expect(ceiling.result.status).toBe('success')
    expect(rows(ceiling.record.differences)['Signals · Semi-major axis']).toBe('10000000 Gm')
    for (const axis of ['10000001', '1e-300']) {
      const { result, record } = compare(axis)
      expect(result.status).toBe('invalid')
      expect(rows(record.orbital.facts)['Semi-major axis']).toBe('3,200 km')
      expect(record.differences).toEqual([])
    }
  })

  it('matches Actual orbits global validation while preserving independent Network values across edits and resets', () => {
    const radius = { ...draft, radius: '135', soi: '', edited: true }
    const network = { ...relay, profiles: new Map([[ike, radius]]), phase: 15 }
    const store = createPlanningStore({ mission, relay: network, signals })
    const edit = (orbitalDrafts: Map<string, OrbitalElementDraft>) =>
      store.change('signals', current => ({ ...current, orbitalDrafts }), signals)
    const listener = vi.fn()
    store.subscribe(listener)
    const read = () => {
      const before = store.getState()
      listener.mockClear()
      const record = library.record(ike, before)!
      expect(listener).not.toHaveBeenCalled()
      expect(store.getState()).toBe(before)
      expect(rows(record.physical.facts)['Reference radius']).toBe('130 km')
      return rows(record.differences)
    }
    const axis = { semiMajorAxisM: '0.0033' }
    const networkOnly = { 'Network · Body radius': '135 km', 'Network · Sphere of influence': 'Not supplied' }
    edit(new Map<string, OrbitalElementDraft>([[ike, axis], ['stock:duna', { inclinationDeg: '-' }]]))
    expect(read()).toEqual(networkOnly)
    edit(new Map([[ike, axis]]))
    expect(read()).toMatchObject({ ...networkOnly, 'Signals · Semi-major axis': '0.0033 Gm' })
    edit(new Map())
    expect(read()).toEqual(networkOnly)
    expect(store.getState().relay).toEqual(network)
    expect([store.getReplacement(), store.getSession()]).toEqual([0, 0])
    store.replace({ mission })
    expect(read()).toEqual({})
    expect([store.getReplacement(), store.getSession()]).toEqual([1, 1])
  })

  it('distinguishes dormant orbital drafts from values used by the selected geometry', () => {
    const orbitalDrafts = new Map([[ike, { semiMajorAxisM: '0.0035', periodS: '66000', inclinationDeg: '20' }]])
    const read = (geometry: typeof signals.geometry) =>
      rows(library.record(ike, { mission, signals: { ...signals, geometry, orbitalDrafts } })!.differences)
    expect(read('manual')).toEqual({})
    expect(read('manual-distance')).toEqual({})
    expect(read('reference')).toEqual({ 'Signals · Semi-major axis': '0.0035 Gm', 'Signals · Orbital period': '66000 s' })
    expect(read('actual')).toMatchObject({ 'Signals · Inclination': '20°' })
    orbitalDrafts.set('stock:duna', { inclinationDeg: '-', periodS: '30000', semiMajorAxisM: '20' })
    expect(read('reference')).toEqual({ 'Signals · Semi-major axis': '0.0035 Gm', 'Signals · Orbital period': '66000 s' })
    expect(read('actual')).toEqual({})
    orbitalDrafts.set(ike, { semiMajorAxisM: '0.0035', periodS: '66000', inclinationDeg: '-' })
    expect(read('reference')).toEqual({ 'Signals · Semi-major axis': '0.0035 Gm', 'Signals · Orbital period': '66000 s' })
    orbitalDrafts.set(ike, { semiMajorAxisM: '-', periodS: '66000', inclinationDeg: '20' })
    expect(read('reference')).toEqual({})
  })
})
