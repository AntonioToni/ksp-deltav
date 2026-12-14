import { getObjectId, type Connection, type SpaceCenter } from '@krpc-org/krpc'

type Vector = [number, number, number]
type Catalog = Awaited<ReturnType<typeof enumerate>>
export type Inventory = Catalog['inventory']
export type Sample = Awaited<ReturnType<typeof sample>>

// A failed observation invalidates this entire research session.
export class InvalidObservation extends Error {}

function requireValue(valid: boolean, problem: string): asserts valid {
  if (!valid) throw new InvalidObservation(problem)
}

function vector(v: Vector) {
  requireValue(Array.isArray(v) && v.length === 3 && v.every(Number.isFinite), 'Invalid vector')
  return v
}

function label(value: string) {
  requireValue(typeof value === 'string' && !!value.trim() && value.length <= 256, 'Invalid name')
  return value
}

export function checkServer(version: string, protocolVersion: number) {
  const reported = typeof version === 'string' && /^\d+\.\d+\.\d+$/.test(version) ? version.slice(0, 24) : 'unknown'
  requireValue(version === '0.8.0' && protocolVersion === 2,
    `Unsupported server ${reported}. Requires kRPC 0.8.0, protocol 2`)
}

export async function enumerate(connection: Connection) {
  const sc = connection.spaceCenter
  const { version, protocolVersion } = await connection.krpc.getStatus()
  checkServer(version, protocolVersion)
  requireValue([sc?.getUT, sc?.getBodies, sc?.getVessels, connection.krpc.getGameStateLoads,
    connection.krpc.getGameScene, connection.krpc.getPaused].every(fn => typeof fn === 'function'),
    'Missing telemetry capabilities')
  const loads = await connection.krpc.getGameStateLoads()
  const start = performance.now()
  const bodies = await sc.getBodies()
  const middle = performance.now()
  const vessels = await sc.getVessels()
  const end = performance.now()
  requireValue(bodies instanceof Map && bodies.size > 0 && bodies.size <= 256, 'Invalid body catalog')
  requireValue(Array.isArray(vessels) && vessels.length <= 1000, 'Invalid or oversized vessel catalog')
  const byId = new Map(vessels.map(v => [getObjectId(v).toString(), v]))
  requireValue(byId.size === vessels.length && !byId.has('0'), 'Invalid vessel handles')
  return {
    bodies, byId, loads,
    inventory: {
      version, protocolVersion,
      services: Object.keys(connection).slice(0, 64),
      reads: ['UT', 'bodies', 'vessels', 'scene', 'loads', 'paused'],
      bodyNames: [...bodies.keys()].map(label),
      handles: [...byId.keys()],
      bodiesMs: middle - start, vesselsMs: end - middle,
    },
  }
}

async function basis(sc: SpaceCenter.Service, frame: SpaceCenter.ReferenceFrame) {
  const [direction, north] = await Promise.all([
    sc.Orbit.referencePlaneDirection(frame), sc.Orbit.referencePlaneNormal(frame),
  ])
  vector(direction)
  vector(north)
  requireValue(Math.abs(Math.hypot(...direction) - 1) < 1e-5 && Math.abs(Math.hypot(...north) - 1) < 1e-5 &&
    Math.abs(direction.reduce((sum, d, i) => sum + d * north[i]!, 0)) < 1e-5, 'Invalid frame axes')
  return { direction, north }
}

// A second view makes the common-origin check possible on Stock. Never sum
// positions with different origins or assume the equatorial axes line up.
async function stockCheck(sc: SpaceCenter.Service, bodies: Catalog['bodies'], vessel: SpaceCenter.Vessel) {
  const kerbin = bodies.get('Kerbin')
  const mun = bodies.get('Mun')
  const minmus = bodies.get('Minmus')
  if (!kerbin || !mun || !minmus) return null
  const frame = await kerbin.getNonRotatingReferenceFrame()
  const [axes, munM, minmusM, vesselM] = await Promise.all([
    basis(sc, frame), mun.position(frame), minmus.position(frame), vessel.position(frame),
  ])
  return { axes, munM: vector(munM), minmusM: vector(minmusM), vesselM: vector(vesselM) }
}

async function selected(sc: SpaceCenter.Service, catalog: Catalog, id: string) {
  const vessel = catalog.byId.get(id)
  requireValue(!!vessel, 'Unknown selection')
  const orbit = await vessel.getOrbit()
  const body = await orbit.getBody()
  const [frame, bodyName, name, loaded] = await Promise.all([
    body.getNonRotatingReferenceFrame(), body.getName(), vessel.getName(), vessel.getLoaded(),
  ])
  requireValue(catalog.bodies.get(bodyName) === body && typeof loaded === 'boolean', 'Body or vessel changed')
  const [position, velocity, axes, kerbinNonRotating] = await Promise.all([
    vessel.position(frame), vessel.velocity(frame), basis(sc, frame), stockCheck(sc, catalog.bodies, vessel),
  ])
  const positionM = vector(position)
  const velocityMps = vector(velocity)
  const [axisM, eccentricity, inclinationRad, lanRad, argumentRad, meanAtEpochRad, epochS] =
    await Promise.all([orbit.getSemiMajorAxis(), orbit.getEccentricity(), orbit.getInclination(),
      orbit.getLongitudeOfAscendingNode(), orbit.getArgumentOfPeriapsis(), orbit.getMeanAnomalyAtEpoch(),
      orbit.getEpoch()])
  const elements = { axisM, eccentricity, inclinationRad, lanRad, argumentRad, meanAtEpochRad, epochS }
  requireValue(Object.values(elements).every(Number.isFinite) && eccentricity >= 0 &&
    (eccentricity < 1 ? axisM > 0 : eccentricity > 1 && axisM < 0), 'Invalid orbital elements')
  requireValue(await orbit.getBody() === body, 'Sphere of influence changed during read')
  return {
    id, name: label(name), loaded, elements,
    nonRotating: { body: label(bodyName), axes, positionM, velocityMps },
    kerbinNonRotating,
  }
}

export function checkClock(expectedLoads: number, loads: number, scene: string, utS: number, previous?: number) {
  requireValue(Number.isSafeInteger(loads) && loads >= 0 && loads === expectedLoads, 'Game state reloaded')
  requireValue(scene === 'flight', 'Flight scene required')
  requireValue(Number.isFinite(utS), 'Invalid UT')
  requireValue(previous === undefined || utS >= previous, 'UT reversed')
}

export async function sample(connection: Connection, catalog: Catalog, id: string, previous?: number) {
  const { krpc, spaceCenter: sc } = connection
  const start = performance.now()
  const [loads, scene, paused, fromUT] = await Promise.all([
    krpc.getGameStateLoads(), krpc.getGameScene(), krpc.getPaused(), sc.getUT(),
  ])
  checkClock(catalog.loads, loads, scene.name, fromUT, previous)
  requireValue(typeof paused === 'boolean', 'Invalid pause state')
  const vessel = id ? await selected(sc, catalog, id) : null
  // Bound the time skew. A sequence of reads is never an atomic snapshot.
  const [utS, endScene, endLoads] = await Promise.all([sc.getUT(), krpc.getGameScene(), krpc.getGameStateLoads()])
  checkClock(catalog.loads, endLoads, endScene.name, utS, fromUT)
  return { fromUT, utS, loads, paused, elapsedMs: performance.now() - start, vessel }
}
