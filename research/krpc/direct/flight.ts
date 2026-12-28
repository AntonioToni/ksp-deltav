import { matchIdentities, verifySystem } from '../../../src/telemetry/krpc/systems'
import { IncompatibleSystem } from '../../../src/telemetry/krpc/profiles'
import type { Body, Connection, Frame, Vessel } from './client'
import { GroupUnavailable, type GroupMode, type Inventory, type Observation, type MapObservation } from '../../../src/telemetry/provider'
import { bodyOrbit, checkBracket, compareBody, compareVessel, projection, sameAxes, type Motion } from '../../../src/telemetry/krpc/geometry'
import { batchSoftLimitMs, gameLimits, inventoryLimits, InvalidTelemetry, readSituation, requireTelemetry } from '../../../src/telemetry/krpc/policy'

type Catalog = Awaited<ReturnType<typeof discover>>

// Limit concurrent reads even when every inventory slot is occupied.
async function groups<A, B>(items: readonly A[], width: number, read: (item: A, index: number) => Promise<B>, checkpoint?: () => void) {
  const result: B[] = []
  for (let i = 0; i < items.length; i += width) {
    checkpoint?.()
    result.push(...await Promise.all(items.slice(i, i + width).map((item, index) => read(item, i + index))))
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
  requireTelemetry(bodies instanceof Map && bodies.size > 0 && bodies.size <= inventoryLimits.bodyLimit, 'inventory')
  const family = matchIdentities([...bodies.keys()])
  const modded = family.profile.id !== 'stock'
  const issue = (name: string, stage: 'identities' | 'graph' | 'orbit', field: 'identity' | 'parent' | 'periodS') =>
    new IncompatibleSystem({ stage, field, kind: 'mismatch', count: bodies.size,
      candidate: family.profile.id, body: family.names.get(name)?.id })
  const distinct = new Set(bodies.values())
  requireTelemetry(distinct.size === bodies.size && bodies.values().every(handle => !!handle), 'inventory')
  const rows = await groups([...bodies], 4, async ([key, handle], index) => {
    const [name, radiusM, gravitationalParameter, orbit] = await Promise.all([
      handle.getName(), handle.getEquatorialRadius(), handle.getGravitationalParameter(), handle.getOrbit(),
    ])
    if (key !== name) throw issue(key, 'identities', 'identity')
    if ((orbit === null) !== (family.names.get(key)!.parentId === null)) throw issue(key, 'graph', 'parent')
    return { handle, orbit, name, radiusM, gravitationalParameter, id: sessionId + '/b' + index }
  })
  const byHandle = new Map(rows.map(row => [row.handle, row]))
  // One extra getter per row on reviewed extensions only. Check orbital
  // periods independently (including the binary), plus Kerbin's day once.
  const times = modded ? await groups(rows, 16, row => row.orbit
    ? row.orbit.getPeriod() : bodies.get('Kerbin')!.getRotationalPeriod()) : []
  const rotation = times[rows.findIndex(row => row.orbit === null)]
  const observed = await groups(rows, 2, async ({ id, name, radiusM, gravitationalParameter, orbit }, index) => {
    const body = { id, name, radiusM, gravitationalParameter }
    if (orbit === null) return { ...body, parentId: null }
    const [parent, ...values] = await Promise.all([
      orbit.getBody(), orbit.getSemiMajorAxis(), orbit.getEccentricity(), orbit.getInclination(),
      orbit.getLongitudeOfAscendingNode(), orbit.getArgumentOfPeriapsis(), orbit.getMeanAnomalyAtEpoch(), orbit.getEpoch(),
    ])
    const match = byHandle.get(parent)
    if (!match) throw issue(name, 'graph', 'parent')
    const period = times[index]
    if (modded && (!period || !Number.isFinite(period) || period < 0)) throw issue(name, 'orbit', 'periodS')
    return { ...body, parentId: match.id, orbit: bodyOrbit(values, match.gravitationalParameter, period) }
  })
  const { profile, bodies: checked } = verifySystem(observed, rotation, expectedId)
  return { profile, entries: checked.map(body => ({ body, handle: bodies.get(body.name)! })) }
}

async function identity(handle: Vessel, bodies: Awaited<ReturnType<typeof inspectBodies>>['entries']) {
  const [name, orbit] = await Promise.all([handle.getName(), handle.getOrbit()])
  const parent = await orbit.getBody()
  const match = bodies.find(row => row.handle === parent)
  requireTelemetry(match && typeof name === 'string' && name.length <= 256, 'inventory')
  return { name: name.trim() || undefined, parentId: match.body.id }
}

export async function discover(c: Connection, start: number, calls: () => number, limits = gameLimits, protocol: 2 | 3 = 2,
  expectedId?: string, permitInventory?: (b: number) => void, peak?: () => number) {
  const status = await c.krpc.getStatus()
  requireTelemetry(status.version === (protocol === 2 ? '0.8.0' : '0.9.0') && status.protocolVersion === protocol, 'protocol')
  const loads = await checkFlight(c)
  const sessionId = crypto.randomUUID()
  const before = performance.now()
  const { profile, entries: bodies } = await inspectBodies(c, sessionId, expectedId)
  const root = bodies.find(b => b.body.parentId === null)!
  const frame = await root.handle.getNonRotatingReferenceFrame()
  const basis = await axes(c, frame)
  projection(basis)
  permitInventory?.(bodies.length)
  const handles = await c.spaceCenter.getVessels()
  requireTelemetry(Array.isArray(handles) && handles.length <= inventoryLimits.vesselLimit && new Set(handles).size === handles.length, 'inventory')
  const full = readSituation(bodies.length, handles.length)
  const vessels = await groups(handles, 5, async (handle, index) => {
    const { name, parentId } = await identity(handle, bodies)
    const atDiscovery = full ? await stateOf(handle, parentId) : await loadState(handle, parentId)
    return { id: sessionId + '/v' + index, name, parentId, atDiscovery }
  })
  const inventoryMs = performance.now() - before
  await checkFlight(c, loads)
  const inventory: Inventory = {
    sessionId, systemId: profile.id, calendar: profile.calendar, bodies: bodies.map(row => row.body), vessels,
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

async function verifiedHandle(catalog: Catalog, id: string) {
  const i = catalog.inventory.vessels.findIndex(v => v.id === id)
  const initial = catalog.inventory.vessels[i]
  const handle = catalog.handles[i]
  requireTelemetry(initial && handle, 'inventory')
  const { name, parentId } = await identity(handle, catalog.bodies)
  requireTelemetry(name === initial.name && parentId === initial.parentId, 'session-changed')
  return { handle, parentId }
}

async function loadState(handle: Vessel, parentId: string) {
  const [loaded, packed] = await Promise.all([handle.getLoaded(), handle.getPacked()])
  requireTelemetry(typeof loaded === 'boolean' && typeof packed === 'boolean')
  return { parentId, loaded, packed }
}

async function stateOf(handle: Vessel, parentId: string) {
  const [state, situation] = await Promise.all([loadState(handle, parentId), handle.getSituation()])
  requireTelemetry(['preLaunch', 'orbiting', 'subOrbital', 'escaping', 'flying', 'landed', 'splashed', 'docked'].includes(situation.name))
  return { ...state, situation: situation.name }
}

async function vesselState(catalog: Catalog, id: string) {
  const { handle, parentId } = await verifiedHandle(catalog, id)
  return { handle, state: await stateOf(handle, parentId) }
}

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
async function background(catalog: Catalog, ids: readonly string[], checkpoint: () => void) {
  const { root, frame, basis } = catalog
  const transform = projection(basis)
  checkOrigin(await motion(root.body.id, root.handle, frame, transform))
  return groups(ids, 8, async id => {
    const { handle } = await verifiedHandle(catalog, id)
    return { id, positionM: transform(await handle.position(frame)) }
  }, checkpoint)
}

async function spatial(c: Connection, catalog: Catalog, ids: readonly string[], checkpoint: () => void) {
  const { frame, basis } = catalog
  const transform = projection(basis)
  const selected = await groups(ids, 5, id => vesselState(catalog, id), checkpoint)
  const bodies = await groups(catalog.bodies, 8, row => motion(row.body.id, row.handle, frame, transform), checkpoint)
  checkOrigin(bodies.find(b => b.id === catalog.root.body.id)!)
  const pairs = await groups(ids, 4, async id => {
    const { handle, state } = selected[ids.indexOf(id)]!
    const parent = catalog.bodies.find(row => row.body.id === state.parentId)!
    const localFrame = await parent.handle.getNonRotatingReferenceFrame()
    const localTransform = projection(await axes(c, localFrame))
    const [common, local] = await Promise.all([
      motion(id, handle, frame, transform), motion(id, handle, localFrame, localTransform),
    ])
    const after = (await vesselState(catalog, id)).state
    requireTelemetry(after.parentId === state.parentId && after.loaded === state.loaded && after.packed === state.packed
      && after.situation === state.situation, 'session-changed')
    return { common: { ...common, state }, local, parent: parent.body }
  }, checkpoint)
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
      const residuals = catalog.bodies.flatMap(({ body }, i) => {
        if (!body.orbit) return []
        const index = bodies.findIndex(b => b.id === body.parentId)
        return [compareBody(bodies[i]!, bodies[index]!, body.orbit,
          catalog.bodies[index]!.body.gravitationalParameter!, start, span)]
      })
      for (const { common, parent, local } of pairs) {
        residuals.push(compareVessel(common, bodies.find(b => b.id === parent.id)!, local, parent.gravitationalParameter!, span))
      }
      return residuals
    },
  }
}

export async function observe(c: Connection, catalog: Catalog, ids: readonly string[] | null, previous?: number,
  mode: GroupMode = 'detailed', cancelled = () => false, peak?: () => number): Promise<Observation | MapObservation> {
  const started = performance.now()
  const sent = catalog.calls()
  const { inventory, loads, frame, basis, root } = catalog
  const limits = inventory.capabilities?.limits ?? gameLimits
  requireTelemetry((mode === 'detailed' || ids?.length) && (!ids || ids.length <= limits[mode]
    && new Set(ids).size === ids.length), 'inventory')
  await checkFlight(c, loads)
  const [fromUT, paused] = await Promise.all([c.spaceCenter.getUT(), c.krpc.getPaused()])
  requireTelemetry(typeof paused === 'boolean')
  checkBracket(fromUT, fromUT, previous)

  // Yield only between complete groups. Never abandon in-flight SDK calls or
  // short-circuit closing frame, UT and session checks on a recoverable drop.
  const interrupted = Symbol()
  function checkpoint() {
    if (cancelled() || performance.now() - started >= batchSoftLimitMs) throw interrupted
  }
  let batch: Awaited<ReturnType<typeof spatial>> | undefined
  let markers: MapObservation['markers'] | undefined
  if (ids) {
    sameAxes(basis, await axes(c, frame))
    try {
      if (mode === 'background') markers = await background(catalog, ids, checkpoint)
      else batch = await spatial(c, catalog, ids, checkpoint)
    } catch (error) {
      if (error !== interrupted) throw error
    }
    sameAxes(basis, await axes(c, frame))
    requireTelemetry(await root.handle.getNonRotatingReferenceFrame() === frame, 'frame')
  }
  const utS = await c.spaceCenter.getUT()
  await checkFlight(c, loads)
  const span = checkBracket(fromUT, utS)
  const clock = { sessionId: inventory.sessionId, systemId: inventory.systemId, paused, fromUT, utS }
  const stats = () => ({ peak: peak?.(), calls: catalog.calls() - sent, durationMs: performance.now() - started })
  const reject = (reason: 'skew' | 'cancelled' | 'duration'): never => {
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
  if (cancelled()) reject('cancelled')
  if (stats().durationMs >= batchSoftLimitMs) reject('duration')
  if (mode === 'background') {
    requireTelemetry(markers)
    return { ...clock, kind: mode, frame: metadata(catalog), markers, diagnostics: stats() }
  }
  return {
    ...clock, kind: !ids ? 'clock' : !ids.length ? 'bodies' : mode,
    positions: batch?.positions, diagnostics: { ...stats(), residuals },
  }
}
