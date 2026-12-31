import { verifyStock } from './systems'
import { describe, expect, it } from 'vitest'
import { stockOrbitalElements } from '../../data/stockOrbitalElements'
import { stockPhysicalReferences } from '../../data/stockPhysics'
import { stockPack } from '../../data/stock'
import { addVectors, orbitalPositionAtUT, vectorDistance } from '../../utils/orbitalGeometry'
import { bodyOrbit, checkBracket, compareBody, compareVessel, orbitalVelocity, projection, sameAxes } from './geometry'

const axes = { direction: [1, 0, 0], north: [0, 1, 0] }
const zero = { x: 0, y: 0, z: 0 }
const parent = { id: 'planet', positionM: { x: 1e10, y: 0, z: -30 }, velocityMps: { x: 0, y: 9000, z: 0 } }

describe('kRPC conversion boundary', () => {
  it('tests handedness, prograde motion, inclination and signed epoch independently of scalar separation', () => {
    const convert = projection(axes)
    const radius = 250000
    const speed = 500
    const mu = speed ** 2 * radius
    const orbit = bodyOrbit([radius, 0, 0, 0, 0, 0, -750.125], mu)
    const local = { id: 'moon', positionM: convert([radius, 0, 0]), velocityMps: convert([0, 0, speed]) }
    const observed = { id: local.id, positionM: addVectors(parent.positionM, local.positionM),
      velocityMps: addVectors(parent.velocityMps, local.velocityMps) }
    expect(compareBody(observed, parent, orbit, mu, -750.125, 0).positionM).toBe(0)
    expect(orbitalPositionAtUT(orbit, orbit.epochS + orbit.periodS / 4).y).toBeCloseTo(radius)
    expect(() => compareBody({ ...observed, velocityMps: { ...zero, y: 8500 } }, parent, orbit, mu, -750.125, 0)).toThrow('frame')
    const polar = bodyOrbit([radius, 0, Math.PI / 2, Math.PI, 0, Math.PI / 2, -.125], mu)
    expect(polar).toMatchObject({ inclinationDeg: 90, longitudeAscendingNodeDeg: 180, meanAnomalyAtEpochRad: Math.PI / 2 })
    expect(orbitalPositionAtUT(polar, -.125).z).toBeCloseTo(convert([0, radius, 0]).z)
    expect(projection({ direction: [0, 0, 1], north: [0, 1, 0] })([-2, 3, 1])).toEqual({ x: 1, y: 2, z: 3 })
  })

  it('matches signed node crossings independently calculated from release a/e, true anomaly and p = a(1−e²)', () => {
    const d = Math.PI / 180
    const sun = 1.1723327948324872e18
    const kcal = bodyOrbit([2.718e13, .001, 30 * d, 135 * d, 90 * d, 0, 0], sun)
    const efil = bodyOrbit([36466000, .035, -3 * d, 75 * d, 36 * d, 184 * d, 0], 685207771360000)
    const simetra = bodyOrbit([10360079.11088615, .003, -4 * d, 0, 2 * Math.PI, 0, 0], 382378065440000, 46140.9776743941)
    // Goldens use the radial and transverse speeds at f = -ω, π-ω.
    for (const [o, time, x, y, vx, vy, vz] of [
      [kcal, 616984330539.019, -19219143093488.047, 19219143093488.05, -127.03249, -127.326198, 103.8415],
      [kcal, 205312449978.35092, 19219143093488.047, -19219143093488.05, 127.326198, 127.03249, -103.8415],
      [efil, 20894.31465725, 9166965.55, 34211581.183, -4325.465842, 1066.625454, -233.431699],
      [efil, 46630.23141815, -9701229.722, -36205482.218, 4042.336723, -1175.520486, 220.576195],
      [simetra, 0, 10328998.874, 0, 0, 1411.561566, -98.706],
      [simetra, 23070.48883719705, -10391159.348, 0, 0, -1403.117529, 98.115536],
    ] as const) {
      expect(vectorDistance(orbitalPositionAtUT(o, time), { x, y, z: 0 })).toBeLessThan(.2)
      expect(vectorDistance(orbitalVelocity(o, time), { x: vx, y: vy, z: vz })).toBeLessThan(1e-5)
    }
  })

  it('rejects subsecond uncertainty near Onrefni even for a correct signed periapsis state', () => {
    // Release orbit, Ω = −90°, ω = 0°, M0 = 1 rad. At periapsis r
    // points along −Y and velocity has positive X and Z components.
    const a = 19_560_000_000, e = .0462, i = 2.6742 * Math.PI / 180, mu = 7.8641018344e20
    const orbit = bodyOrbit([a, e, i, -Math.PI / 2, 0, 1, 0], mu)
    const time = -Math.sqrt(a ** 3 / mu)
    const speed = Math.sqrt(mu * (1 + e) / (a * (1 - e)))
    const center = { id: 'kcalbeloh', positionM: { ...zero, x: 2.718e13 }, velocityMps: { ...zero, y: 208 } }
    const observed = { id: 'onrefni', positionM: { ...center.positionM, y: -a * (1 - e) },
      velocityMps: { x: speed * Math.cos(i), y: 208, z: speed * Math.sin(i) } }
    const measure = (span: number) => compareBody(observed, center, orbit, mu, time - span / 2, span)
    expect(measure(0).velocityMps).toBeLessThan(1e-6)
    expect(measure(.22).limitM).toBeCloseTo(100 + (speed + 208) * .22)
    expect(() => measure(.24)).toThrow('skew')
  })

  it('detects cancellation and velocity reflections at a distant parent without loosening the metre caps', () => {
    const distant = { ...parent, positionM: { x: 2.718e14, y: -2.718e14, z: 2.718e14 } }
    const local = { id: 'craft', positionM: { x: 10000.125, y: -4.25, z: .01 }, velocityMps: { x: 10, y: -16, z: 125 } }
    const common = { id: 'craft', positionM: addVectors(distant.positionM, local.positionM),
      velocityMps: addVectors(distant.velocityMps, local.velocityMps) }
    expect(compareVessel(common, distant, local, 7.8e9, 0).limitM).toBe(10)
    const reflected = { ...common, velocityMps: { ...common.velocityMps, z: -125 } }
    expect(() => compareVessel(reflected, distant, local, 7.8e9, 0)).toThrow('frame')
    const shifted = { ...common, positionM: { ...common.positionM, x: common.positionM.x + 11 } }
    expect(() => compareVessel(shifted, distant, local, 7.8e9, 0)).toThrow('frame')
  })

  it('checks both position and velocity through a moving parent and rejects high uncertainty', () => {
    const local = { id: 'craft', positionM: { x: 200000, y: 10, z: 4 }, velocityMps: { ...zero, y: 1200 } }
    const common = { id: 'craft', positionM: addVectors(parent.positionM, local.positionM),
      velocityMps: addVectors(parent.velocityMps, local.velocityMps) }
    expect(compareVessel(common, parent, local, 6e10, .125)).toMatchObject({ positionM: 0, velocityMps: 0, limitM: 1285 })
    expect(vectorDistance(common.positionM, parent.positionM)).toBeCloseTo(vectorDistance(local.positionM, zero))
    expect(() => compareVessel(local, parent, local, 6e10, 0)).toThrow('frame')
    expect(() => compareVessel({ ...common, velocityMps: local.velocityMps }, parent, local, 6e10, .1)).toThrow('frame')
    expect(() => compareVessel(common, parent, local, 6e10, 1.01)).toThrow('skew')
  })

  it('rejects invalid bases, non-elliptic body elements and backward UT, allowing pause and forward warp', () => {
    for (const direction of [[0, 1, 0], [1, 1, 0], [0, 0], [NaN, 0, 0]]) {
      expect(() => projection({ ...axes, direction })).toThrow('frame')
    }
    expect(() => sameAxes(axes, { ...axes, north: [0, -1, 0] })).toThrow('frame')
    expect(() => projection(axes)([0, Infinity, 1])).toThrow('frame')
    expect(() => bodyOrbit([1, 1, 0, 0, 0, 0, -1], 100)).toThrow('incompatible')
    expect(checkBracket(-.25, -.25)).toBe(0)
    expect(checkBracket(10000000, 10000000.25, -.25)).toBe(.25)
    expect(() => checkBracket(-1, 10, -.25)).toThrow('ut-reversed')
    expect(() => checkBracket(0, -.25)).toThrow('ut-reversed')
    expect(() => checkBracket(NaN, 0)).toThrow('invalid')
  })

  it('requires all Stock references and the parent graph, including the root and orbital epoch alignment', () => {
    const bodies = stockPack.bodies.map(({ id, name, parentId }) => {
      const row = stockPhysicalReferences.find(row => row.bodyId === id)
      return { id, parentId, name: name === 'Kerbol' ? 'Sun' : name, radiusM: row?.radiusM ?? 261600000,
        gravitationalParameter: row?.gravitationalParameter ?? 1172332794832490500,
        orbit: stockOrbitalElements.find(row => row.bodyId === id)?.elements }
    })
    expect(verifyStock(bodies).find(b => b.name === 'Sun')?.referenceId).toBe('stock:kerbol')
    const moon = bodies.find(b => b.name === 'Mun')!
    for (const patch of [{ name: 'Kerbin' }, { parentId: 'stock:kerbol' }, { radiusM: 300000 },
      { gravitationalParameter: 1 }, { orbit: undefined }, { orbit: { ...moon.orbit!, epochS: -10000 } }]) {
      expect(() => verifyStock(bodies.map(b => b === moon ? { ...b, ...patch } : b))).toThrow('incompatible')
    }
    expect(() => verifyStock(bodies.slice(1))).toThrow('incompatible')
    expect(() => verifyStock([...bodies, moon])).toThrow('incompatible')
  })
})
