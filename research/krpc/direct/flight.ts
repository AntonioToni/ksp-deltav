import { getObjectId, type Connection, type SpaceCenter } from '@krpc-org/krpc'
import { maxSelectedVessels, type Inventory, type Observation } from '../../../src/telemetry/provider'
import { bodyOrbit, checkBracket, compareBody, compareVessel, projection, sameAxes, stockBodyCount, verifyStock, type Motion } from '../../../src/telemetry/krpc/geometry'
import { requireTelemetry } from '../../../src/telemetry/krpc/policy'

type Catalog = Awaited<ReturnType<typeof discover>>
type Frame = SpaceCenter.ReferenceFrame

// Limit concurrent reads even when every inventory slot is occupied.
async function groups<A, B>(items: readonly A[], width: number, read: (item: A) => Promise<B>) {
  const result: B[] = []
  for (let i = 0; i < items.length; i += width) {
    result.push(...await Promise.all(items.slice(i, i + width).map(read)))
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

async function inspectBodies(c: Connection, sessionId: string) {
  const bodies = await c.spaceCenter.getBodies()
  requireTelemetry(bodies instanceof Map && bodies.size > 0 && bodies.size <= 256, 'inventory')
  requireTelemetry(bodies.size === stockBodyCount, 'incompatible')
  const rows = await groups([...bodies], 4, async ([key, handle]) => {
    const [name, radiusM, gravitationalParameter, orbit] = await Promise.all([
      handle.getName(), handle.getEquatorialRadius(), handle.getGravitationalParameter(), handle.getOrbit(),
    ])
    requireTelemetry(key === name && getObjectId(handle) > 0n, 'inventory')
    return { handle, orbit, name, radiusM, gravitationalParameter, id: sessionId + '/b' + getObjectId(handle) }
  })
  requireTelemetry(new Set(rows.map(row => row.id)).size === bodies.size, 'inventory')
  const checked = verifyStock(await groups(rows, 2, async ({ id, name, radiusM, gravitationalParameter, orbit }) => {
    const body = { id, name, radiusM, gravitationalParameter }
    if (orbit === null) return { ...body, parentId: null }
    const [parent, ...values] = await Promise.all([
      orbit.getBody(), orbit.getSemiMajorAxis(), orbit.getEccentricity(), orbit.getInclination(),
      orbit.getLongitudeOfAscendingNode(), orbit.getArgumentOfPeriapsis(), orbit.getMeanAnomalyAtEpoch(), orbit.getEpoch(),
    ])
    const match = rows.find(row => row.handle === parent)
    requireTelemetry(match, 'incompatible')
    return { ...body, parentId: match.id, orbit: bodyOrbit(values, match.gravitationalParameter) }
  }))
  return checked.map(body => ({ body, handle: rows.find(row => row.id === body.id)!.handle }))
}

async function identity(handle: SpaceCenter.Vessel, bodies: Awaited<ReturnType<typeof inspectBodies>>) {
  const [name, orbit] = await Promise.all([handle.getName(), handle.getOrbit()])
  const parent = await orbit.getBody()
  const match = bodies.find(row => row.handle === parent)
  requireTelemetry(match && typeof name === 'string' && name.length <= 256, 'inventory')
  return { name: name.trim() || undefined, parentId: match.body.id }
}

export async function discover(c: Connection, start: number, calls: () => number) {
  const status = await c.krpc.getStatus()
  requireTelemetry(status.version === '0.8.0' && status.protocolVersion === 2, 'protocol')
  const loads = await checkFlight(c)
  const sessionId = crypto.randomUUID()
  const before = performance.now()
  const bodies = await inspectBodies(c, sessionId)
  const root = bodies.find(b => b.body.parentId === null)!
  const frame = await root.handle.getNonRotatingReferenceFrame()
  const basis = await axes(c, frame)
  projection(basis)
  const handles = await c.spaceCenter.getVessels()
  requireTelemetry(Array.isArray(handles) && handles.length <= 1000 && new Set(handles).size === handles.length, 'inventory')
  const vessels = await groups(handles, 8, async handle => {
    requireTelemetry(getObjectId(handle) > 0n, 'inventory')
    return { id: sessionId + '/v' + getObjectId(handle), ...await identity(handle, bodies) }
  })
  const inventoryMs = performance.now() - before
  await checkFlight(c, loads)
  const inventory: Inventory = {
    sessionId, systemId: 'stock', bodies: bodies.map(row => row.body), vessels,
    capabilities: { vesselPosition: true, velocity: true, bodyPosition: true, maxVessels: maxSelectedVessels },
    discovery: { inventoryMs, durationMs: performance.now() - start, calls: calls() },
  }
  return { loads, root, bodies, handles, inventory, frame, basis, calls }
}

async function motion(id: string, object: SpaceCenter.Vessel | SpaceCenter.CelestialBody, frame: Frame,
  transform: ReturnType<typeof projection>): Promise<Motion> {
  const [position, velocity] = await Promise.all([object.position(frame), object.velocity(frame)])
  return { id, positionM: transform(position), velocityMps: transform(velocity) }
}

async function vesselState(catalog: Catalog, id: string) {
  const i = catalog.inventory.vessels.findIndex(v => v.id === id)
  const initial = catalog.inventory.vessels[i]
  const handle = catalog.handles[i]
  requireTelemetry(initial && handle, 'inventory')
  const { name, parentId } = await identity(handle, catalog.bodies)
  const [loaded, packed, situation] = await Promise.all([handle.getLoaded(), handle.getPacked(), handle.getSituation()])
  requireTelemetry(name === initial.name && parentId === initial.parentId, 'session-changed')
  requireTelemetry(typeof loaded === 'boolean' && typeof packed === 'boolean'
    && ['preLaunch', 'orbiting', 'subOrbital', 'escaping', 'flying', 'landed', 'splashed', 'docked'].includes(situation.name))
  return { handle, state: { parentId, loaded, packed, situation: situation.name } }
}

async function spatial(c: Connection, catalog: Catalog, ids: readonly string[]) {
  requireTelemetry(ids.length <= maxSelectedVessels && new Set(ids).size === ids.length, 'inventory')
  const { root, frame, basis } = catalog
  sameAxes(basis, await axes(c, frame))
  const transform = projection(basis)
  const selected = await groups(ids, 5, id => vesselState(catalog, id))
  const bodies = await groups(catalog.bodies, 8, row => motion(row.body.id, row.handle, frame, transform))
  const origin = bodies.find(b => b.id === root.body.id)!
  requireTelemetry(Object.values(origin.positionM).every(v => Math.abs(v) < 1)
    && Object.values(origin.velocityMps).every(v => Math.abs(v) < .1), 'frame')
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
  })
  sameAxes(basis, await axes(c, frame))
  requireTelemetry(await root.handle.getNonRotatingReferenceFrame() === frame, 'frame')
  const vessels = pairs.map(({ common, local }) => ({
    ...common,
    parentFrame: { positionM: local.positionM, velocityMps: local.velocityMps },
  }))
  return {
    positions: {
      frame: { originBodyId: root.body.id, basis, orientation: 'D, D × N, N', handedness: 'right' as const,
        rotating: false, validation: 'diagnostic' as const },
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

export async function observe(c: Connection, catalog: Catalog, ids: readonly string[] | null, previous?: number): Promise<Observation> {
  const started = performance.now()
  const sent = catalog.calls()
  const { inventory, loads } = catalog
  await checkFlight(c, loads)
  const [fromUT, paused] = await Promise.all([c.spaceCenter.getUT(), c.krpc.getPaused()])
  requireTelemetry(typeof paused === 'boolean')
  checkBracket(fromUT, fromUT, previous)
  const batch = ids === null ? undefined : await spatial(c, catalog, ids)
  const utS = await c.spaceCenter.getUT()
  await checkFlight(c, loads)
  const span = checkBracket(fromUT, utS)
  const residuals = batch?.check(fromUT, span) ?? []
  return {
    sessionId: inventory.sessionId, systemId: inventory.systemId, paused, fromUT, utS, positions: batch?.positions,
    diagnostics: { calls: catalog.calls() - sent, durationMs: performance.now() - started, residuals },
  }
}
