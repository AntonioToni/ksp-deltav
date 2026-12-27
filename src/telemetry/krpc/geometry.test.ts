import { describe, expect, it } from 'vitest'
import { stockOrbitalElements } from '../../data/stockOrbitalElements'
import { stockPhysicalReferences } from '../../data/stockPhysics'
import { stockPack } from '../../data/stock'
import { addVectors, orbitalPositionAtUT, vectorDistance } from '../../utils/orbitalGeometry'
import { bodyOrbit, checkBracket, compareBody, compareVessel, projection, sameAxes, verifyStock } from './geometry'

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
