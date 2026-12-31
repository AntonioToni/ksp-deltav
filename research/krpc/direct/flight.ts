import { evidence } from '../../../src/telemetry/krpc/measurement'
import { resolveScope, type Intent } from '../../../src/telemetry/krpc/scope'
import { matchIdentities, verifySystem } from '../../../src/telemetry/krpc/systems'
import { IncompatibleSystem, type CompatibilityIssue } from '../../../src/telemetry/krpc/profiles'
import type { Body, Connection, Frame, Vessel } from './client'
import { BatchCancelled, GroupUnavailable, type Timings, type TimingPhase, type GroupMode, type Inventory, type Observation, type MapObservation } from '../../../src/telemetry/provider'
import { bodyOrbit, checkBracket, compareBody, compareVessel, projection, sameAxes, type Motion } from '../../../src/telemetry/krpc/geometry'
import { batchSoftLimitMs, gameLimits, inventoryLimits, maxInFlight, InvalidTelemetry, readSituation, requireTelemetry } from '../../../src/telemetry/krpc/policy'

type Catalog = Awaited<ReturnType<typeof discover>>

// Account for every call issued synchronously by each row. A wave must
// settle before another can start. Only independent work may share it.
type Wave = <T>(used: number, run: () => Promise<T>) => Promise<T>

async function groups<A, B>(items: readonly A[], cost: 1 | 2 | 3 | 4 | 5 | 8,
  read: (item: A, index: number) => Promise<B>, checkpoint?: () => void, wave?: Wave) {
  const width = Math.floor(maxInFlight / cost)
  const result: B[] = []
  for (let i = 0; i < items.length; i += width) {
    checkpoint?.()
    const rows = items.slice(i, i + width)
    const run = () => Promise.all(rows.map((item, index) => read(item, i + index)))
    result.push(...await (wave ? wave(rows.length * cost, run) : run()))
  }
  return result
}

async function checkFlight(c: Connection, expected?: number) {
  const [loads, scene] = await Promise.all([c.krpc.getGameStateLoads(), c.krpc.getGameScene()])
  requireTelemetry(scene.name === 'flight' && Number.isSafeInteger(loads) && loads >= 0
    && (expected === undefined || loads === expected), 'session-changed')
  return loads
}

async function axes(c: Connection, frame: Frame) {
  const [direction, north] = await Promise.all([
    c.spaceCenter.Orbit.referencePlaneDirection(frame), c.spaceCenter.Orbit.referencePlaneNormal(frame),
  ])
  return { direction, north }
}

async function inspectBodies(c: Connection, sessionId: string, expectedId?: string) {
  const bodies = await c.spaceCenter.getBodies()
  requireTelemetry(bodies instanceof Map && bodies.size <= inventoryLimits.bodyLimit, 'inventory')
  const family = matchIdentities([...bodies.keys()])
  const modded = family.profile.id !== 'stock'
  function issue(name: string, stage: CompatibilityIssue['stage'], field: CompatibilityIssue['field'],
    details: Pick<CompatibilityIssue, 'expected' | 'observed' | 'observedParent'> = {}) {
    const ref = family.names.get(name)!
    return new IncompatibleSystem({ stage, field, count: bodies.size, candidate: family.profile.id, body: ref.id,
      kind: (stage === 'orbit' || stage === 'physics') && !Number.isFinite(details.observed) ? 'unavailable' : 'mismatch',
      expectedParent: stage === 'graph' ? ref.parentId ?? 'root' : undefined, ...details })
  }
  const distinct = new Set(bodies.values())
  requireTelemetry(distinct.size === bodies.size && bodies.values().every(handle => !!handle), 'inventory')
  const rows = await groups([...bodies], 4, async ([key, handle], index) => {
    const [name, radiusM, gravitationalParameter, orbit] = await Promise.all([
      handle.getName(), handle.getEquatorialRadius(), handle.getGravitationalParameter(), handle.getOrbit(),
    ])
    if (key !== name) throw issue(key, 'identities', 'identity')
    const ref = family.names.get(key)!
    if ((orbit === null) !== (ref.parentId === null)) {
      throw issue(key, 'graph', 'parent', { observedParent: orbit === null ? 'root' : undefined })
    }
    for (const [field, value] of [['radiusM', radiusM], ['gravitationalParameter', gravitationalParameter]] as const) {
      if (!Number.isFinite(value) || value <= 0) throw issue(key, 'physics', field, { expected: ref[field], observed: value })
    }
    return { handle, orbit, name, radiusM, gravitationalParameter, id: sessionId + '/b' + index }
  })
  const byHandle = new Map(rows.map(row => [row.handle, row]))
  // One extra getter per row on reviewed extensions only. Check orbital
  // periods independently (including the binary), plus Kerbin's day once.
  const times = modded ? await groups(rows, 1, row => row.orbit
    ? row.orbit.getPeriod() : bodies.get('Kerbin')!.getRotationalPeriod()) : []
  const rotation = times[rows.findIndex(row => row.orbit === null)]
  const observed = await groups(rows, 8, async ({ id, name, radiusM, gravitationalParameter, orbit }, index) => {
    const body = { id, name, radiusM, gravitationalParameter }
    if (orbit === null) return { ...body, parentId: null }
    const [parent, ...values] = await Promise.all([
      orbit.getBody(), orbit.getSemiMajorAxis(), orbit.getEccentricity(), orbit.getInclination(),
      orbit.getLongitudeOfAscendingNode(), orbit.getArgumentOfPeriapsis(), orbit.getMeanAnomalyAtEpoch(), orbit.getEpoch(),
    ])
    const match = byHandle.get(parent)
    if (!match) throw issue(name, 'graph', 'parent')
    // Never use the Stock derivation to fill a missing extension period.
    const period = modded ? times[index] ?? NaN : undefined
    const elements = bodyOrbit(values, match.gravitationalParameter, period, (field, observed) => {
      const expected = field === 'periodS' && name === 'Kcalbeloh' ? undefined : family.names.get(name)!.orbit![field]
      throw issue(name, 'orbit', field, { expected, observed })
    })
    return { ...body, parentId: match.id, orbit: elements }
  })
  const { profile, bodies: checked } = verifySystem(observed, rotation, expectedId)
  return { profile, rotation, entries: checked.map(body => ({ body, handle: bodies.get(body.name)! })) }
}

type BodyRows = Awaited<ReturnType<typeof inspectBodies>>['entries']

// Issue only independent calls in each wave. All calls drain before the
// next permission / cancellation check. No chained dispatch in a slot.
async function vesselRows(handles: readonly Vessel[], bodies: BodyRows, scope: 'marker' | 'load' | 'full',
  checkpoint?: () => void, wave?: Wave) {
  const cost = scope === 'marker' ? 2 : scope === 'load' ? 4 : 5
  const headers = await groups(handles, cost, async handle => {
    const [name, orbit, loaded, packed, situation] = await Promise.all([
      handle.getName(), handle.getOrbit(), scope === 'marker' ? undefined : handle.getLoaded(),
      scope === 'marker' ? undefined : handle.getPacked(), scope === 'full' ? handle.getSituation() : undefined,
    ])
    requireTelemetry(typeof name === 'string' && name.length <= 256, 'inventory')
    if (scope !== 'marker') requireTelemetry(typeof loaded === 'boolean' && typeof packed === 'boolean')
    if (scope === 'full') requireTelemetry(situation
      && ['preLaunch', 'orbiting', 'subOrbital', 'escaping', 'flying', 'landed', 'splashed', 'docked'].includes(situation.name))
    return { handle, name: name.trim() || undefined, orbit, loaded, packed, situation: situation?.name }
  }, checkpoint, wave)
  return groups(headers, 1, async ({ handle, name, orbit, loaded, packed, situation }) => {
    const parentHandle = await orbit.getBody()
    const parent = bodies.find(row => row.handle === parentHandle)
    requireTelemetry(parent, 'inventory')
    return { handle, name, parent, loaded, packed, situation }
  }, checkpoint, wave)
}

export async function discover(c: Connection, start: number, calls: () => number, limits = gameLimits, protocol: 2 | 3 = 2,
  expectedId?: string, permitInventory?: (b: number) => void, peak?: () => number) {
  const status = await c.krpc.getStatus()
  requireTelemetry(status.version === (protocol === 2 ? '0.8.0' : '0.9.0') && status.protocolVersion === protocol, 'protocol')
  const loads = await checkFlight(c)
  const sessionId = crypto.randomUUID()
  const before = performance.now()
  const { profile, rotation, entries: bodies } = await inspectBodies(c, sessionId, expectedId)
  const root = bodies.find(b => b.body.parentId === null)!
  const frame = await root.handle.getNonRotatingReferenceFrame()
  const basis = await axes(c, frame)
  projection(basis)
  permitInventory?.(bodies.length)
  const handles = await c.spaceCenter.getVessels()
  requireTelemetry(Array.isArray(handles) && handles.length <= inventoryLimits.vesselLimit && new Set(handles).size === handles.length, 'inventory')
  const full = readSituation(bodies.length, handles.length)
  const rows = await vesselRows(handles, bodies, full ? 'full' : 'load')
  const vessels = rows.map(({ name, parent, loaded, packed, situation }, i) => {
    const parentId = parent.body.id
    return { id: sessionId + '/v' + i, name, parentId, atDiscovery: { parentId, loaded: loaded!, packed: packed!, situation } }
  })
  const inventoryMs = performance.now() - before
  await checkFlight(c, loads)
  const inventory: Inventory = {
    sessionId, systemId: profile.id, calendar: profile.calendar, bodies: bodies.map(row => row.body), vessels,
    configuration: { revision: crypto.randomUUID(), rotationS: rotation, basis },
    coverage: inventoryLimits,
    capabilities: { vesselPosition: true, velocity: true, bodyPosition: true, maxVessels: limits.detailed, limits },
    discovery: { peak: peak?.(), serverVersion: status.version, protocol, inventoryMs, durationMs: performance.now() - start, calls: calls() },
  }
  return { loads, root, bodies, handles, inventory, frame, basis, calls }
}

async function motion(id: string, object: Vessel | Body, frame: Frame,
  transform: ReturnType<typeof projection>): Promise<Motion> {
  const [position, velocity] = await Promise.all([object.position(frame), object.velocity(frame)])
  return { id, positionM: transform(position), velocityMps: transform(velocity) }
}

async function verifiedRows(catalog: Catalog, ids: readonly string[], scope: 'marker' | 'full', checkpoint: () => void, wave?: Wave) {
  const initial = ids.map(id => {
    const index = catalog.inventory.vessels.findIndex(v => v.id === id)
    const handle = catalog.handles[index]
    requireTelemetry(handle && catalog.inventory.vessels[index], 'inventory')
    return { handle, vessel: catalog.inventory.vessels[index]! }
  })
  const rows = await vesselRows(initial.map(r => r.handle), catalog.bodies, scope, checkpoint, wave)
  return rows.map(({ handle, parent, name, loaded, packed, situation }, index) => {
    const { vessel } = initial[index]!
    const parentId = parent.body.id
    requireTelemetry(name === vessel.name && parentId === vessel.parentId, 'session-changed')
    return { id: vessel.id, handle, parent, loaded, packed, situation }
  })
}

type Measure = <T>(phase: TimingPhase, run: () => Promise<T>) => Promise<T>

function metadata({ root, basis, inventory }: Catalog) {
  return { systemId: inventory.systemId, originBodyId: root.body.id, basis, orientation: 'D, D × N, N', handedness: 'right' as const,
    rotating: false, validation: 'diagnostic' as const }
}

function checkOrigin(origin: Motion) {
  requireTelemetry(Object.values(origin.positionM).every(v => Math.abs(v) < 1)
    && Object.values(origin.velocityMps).every(v => Math.abs(v) < .1), 'frame')
}

// A single position and current name/parent per marker. No stale parent offsets,
// trajectory, local velocity or inferred common instant for these map points.
async function background(catalog: Catalog, ids: readonly string[], checkpoint: () => void, measure: Measure) {
  const { root, frame, basis } = catalog
  const transform = projection(basis)
  checkpoint()
  checkOrigin(await measure('markers', () => motion(root.body.id, root.handle, frame, transform)))
  const verified = await measure('identity', () => verifiedRows(catalog, ids, 'marker', checkpoint))
  return measure('markers', () => groups(verified, 1, async ({ handle, id }) => ({
    id, positionM: transform(await handle.position(frame)),
  }), checkpoint))
}

async function spatial(c: Connection, catalog: Catalog, measured: BodyRows, ids: readonly string[], checkpoint: () => void, measure: Measure) {
  const { frame, basis } = catalog
  const transform = projection(basis)
  // The graph is fixed, so its independent position/velocity pairs can
  // fill spare RPC slots during vessel reads. Measure both activities
  // separately. Checkpoints apply to the whole wave, including the pairs.
  const bodies: Motion[] = []
  async function readBodies(free: number) {
    const rows = measured.slice(bodies.length, bodies.length + Math.floor(free / 2))
    if (rows.length) bodies.push(...await measure('bodies', () => Promise.all(
      rows.map(row => motion(row.body.id, row.handle, frame, transform)))))
  }
  function withBodies(phase: 'identity' | 'vessels'): Wave {
    return async (used, run) => {
      const [data] = await Promise.all([measure(phase, run), readBodies(maxInFlight - used)])
      return data
    }
  }
  const selected = await verifiedRows(catalog, ids, 'full', checkpoint, withBodies('identity'))
  // The verified graph is in reference order, with Sun first. Verify
  // its origin before requesting any craft position or velocity.
  if (!bodies.length) {
    checkpoint()
    await readBodies(maxInFlight)
  }
  requireTelemetry(bodies[0]?.id === catalog.root.body.id, 'frame')
  checkOrigin(bodies[0])
  const commonRows = await groups(selected, 3, async row => {
    const [localFrame, common] = await Promise.all([
      row.parent.handle.getNonRotatingReferenceFrame(), motion(row.id, row.handle, frame, transform),
    ])
    return { ...row, localFrame, common }
  }, checkpoint, withBodies('vessels'))
  const pairs = await groups(commonRows, 4, async row => {
    const { localFrame, handle, id, parent, common } = row
    const [localBasis, position, velocity] = await Promise.all([
      axes(c, localFrame), handle.position(localFrame), handle.velocity(localFrame),
    ])
    const convert = projection(localBasis)
    const local = { id, positionM: convert(position), velocityMps: convert(velocity) }
    const state = { parentId: parent.body.id, loaded: row.loaded!, packed: row.packed!, situation: row.situation! }
    return { common: { ...common, state }, local, parent: parent.body }
  }, checkpoint, withBodies('vessels'))
  while (bodies.length < measured.length) {
    checkpoint()
    await readBodies(maxInFlight)
  }
  const final = await measure('identity', () => verifiedRows(catalog, ids, 'full', checkpoint))
  final.forEach((row, i) => {
    const before = selected[i]!
    requireTelemetry(row.loaded === before.loaded && row.packed === before.packed
      && row.situation === before.situation, 'session-changed')
  })
  const vessels = pairs.map(({ common, local }) => ({
    ...common,
    parentFrame: { positionM: local.positionM, velocityMps: local.velocityMps },
  }))
  return {
    positions: {
      frame: metadata(catalog),
      bodies, vessels, vessel: vessels.length === 1 ? vessels[0] : undefined,
    },
    check(start: number, span: number) {
      requireTelemetry(span <= 1, 'skew')
      const residuals = measured.flatMap(({ body }, i) => {
        if (!body.orbit) return []
        const index = bodies.findIndex(b => b.id === body.parentId)
        return [compareBody(bodies[i]!, bodies[index]!, body.orbit,
          measured[index]!.body.gravitationalParameter!, start, span)]
      })
      for (const { common, parent, local } of pairs) {
        residuals.push(compareVessel(common, bodies.find(b => b.id === parent.id)!, local, parent.gravitationalParameter!, span))
      }
      return residuals
    },
  }
}

export async function observe(c: Connection, catalog: Catalog, ids: readonly string[] | null, previous?: number,
  mode: GroupMode = 'detailed', cancelled = () => false, peak?: () => number,
  dispatch?: number, decoded?: () => number, request?: Intent): Promise<Observation | MapObservation> {
  const started = performance.now()
  const sent = catalog.calls()
  const { inventory, loads, frame, basis, root } = catalog
  const limits = inventory.capabilities?.limits ?? gameLimits
  requireTelemetry(Object.hasOwn(limits, mode) && (mode === 'detailed' || ids?.length) && (!ids || ids.length <= limits[mode]
    && new Set(ids).size === ids.length), 'inventory')
  const scope = request && resolveScope(inventory, request, limits)
  const measured = scope ? scope.measured.map(body => catalog.bodies.find(r => r.body.id === body.id)!) : catalog.bodies
  const timings: Timings = { dispatch }
  let latest = previous
  function active() {
    if (cancelled()) throw new BatchCancelled(latest)
  }
  const measure: Measure = async (phase, run) => {
    active()
    const before = performance.now()
    try {
      return await run()
    } finally {
      timings[phase] = (timings[phase] ?? 0) + performance.now() - before
    }
  }
  await measure('flight', () => checkFlight(c, loads))
  active()
  const [fromUT, paused] = await Promise.all([
    measure('opening', () => c.spaceCenter.getUT()), c.krpc.getPaused(),
  ])
  requireTelemetry(typeof paused === 'boolean')
  checkBracket(fromUT, fromUT, previous)
  latest = fromUT

  // Only soft-budget drops complete closing safety checks. Explicit
  // cancellation drains the in-flight wave and issues no further reads.
  const interrupted = Symbol()
  function checkpoint() {
    active()
    if (performance.now() - started >= batchSoftLimitMs) throw interrupted
  }
  let batch: Awaited<ReturnType<typeof spatial>> | undefined
  let markers: MapObservation['markers'] | undefined
  if (ids) {
    sameAxes(basis, await measure('axes', () => axes(c, frame)))
    try {
      if (mode === 'background') markers = await background(catalog, ids, checkpoint, measure)
      else batch = await spatial(c, catalog, measured, ids, checkpoint, measure)
    } catch (error) {
      if (error !== interrupted) throw error
    }
    const [closingAxes, closingFrame] = await measure('axes', () =>
      Promise.all([axes(c, frame), root.handle.getNonRotatingReferenceFrame()]))
    sameAxes(basis, closingAxes)
    requireTelemetry(closingFrame === frame, 'frame')
  }
  const utS = await measure('closing', () => c.spaceCenter.getUT())
  const span = checkBracket(fromUT, utS)
  latest = utS
  await measure('flight', () => checkFlight(c, loads))
  active()
  const clock = { sessionId: inventory.sessionId, systemId: inventory.systemId, paused, fromUT, utS,
    measurement: request && scope ? evidence(request, scope, fromUT, utS) : undefined }
  const validating = performance.now()
  const stats = () => ({
    peak: peak?.(), calls: catalog.calls() - sent, durationMs: performance.now() - started,
    timings: { ...timings, validation: performance.now() - validating, decode: decoded?.() },
  })
  const reject = (reason: 'skew' | 'duration'): never => {
    throw new GroupUnavailable({ reason, ...clock, ...stats() })
  }
  if (span > 1) reject('skew')
  let residuals
  try {
    residuals = batch?.check(fromUT, span) ?? []
  } catch (error) {
    if (error instanceof InvalidTelemetry && error.reason === 'skew') reject('skew')
    throw error
  }
  if (performance.now() - started >= batchSoftLimitMs) reject('duration')
  if (mode === 'background') {
    requireTelemetry(markers)
    return { ...clock, kind: mode, frame: metadata(catalog), markers, diagnostics: stats() }
  }
  return {
    ...clock, kind: !ids ? 'clock' : !ids.length ? 'bodies' : mode,
    positions: batch?.positions, diagnostics: { ...stats(), residuals },
  }
}
