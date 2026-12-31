// No socket. Compare the effective model to the C# fixture's complete
// synthetic vectors at the same dates. Only aggregate errors leave here.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { build } from 'esbuild'
import { profiles, releaseBodies } from './release.mjs'

const { outputFiles } = await build({ stdin: { contents: [
  'telemetry/krpc/model', 'telemetry/krpc/systems', 'telemetry/modelPath', 'utils/orbitalGeometry', 'utils/signalPath',
].map(path => 'export * from "../../src/' + path + '"').join('\n'), resolveDir: process.cwd() },
  format: 'esm', bundle: true, write: false })
const { createModel, verifySystem, modelPath, vectorDistance, pointToSegmentDistance, evaluatePathHop } =
  await import('data:text/javascript;base64,' + Buffer.from(outputFiles[0].contents).toString('base64'))
const convert = v => ({ x: v.Item1, y: v.Item3, z: v.Item2 })
for (const protocol of [2,3]) for (const profile of profiles) {
  const rotationS = 21549.425183090
  const { bodies } = verifySystem(releaseBodies(profile), rotationS)
  const model = createModel({ sessionId: 'fixture', systemId: profile, bodies, calendar: 'kerbin', coverage: { complete: true },
    configuration: { basis: { direction: [1,0,0], north: [0,1,0] }, rotationS, revision: 'calibration' } })
  const raw = execFileSync('dotnet', ['bin/p' + protocol + '/Stock.dll','--profile',profile,'--vectors'],
    { cwd: 'direct/fixture', encoding: 'utf8' }).trim().split('\n').map(line => JSON.parse(line))
  const error = { positionM: 0, velocityMps: 0, distanceM: 0, signal: 0, efficiency: 0, scienceBps: 0 }
  let blocked = 0, compared = 0, unknown = 0
  for (const { time, rows } of raw) {
    const frame = model.at(time)
    const points = new Map()
    for (const row of rows) {
      const body = model.bodies.find(b => b.name === row.Name)
      const actual = frame.relative(body.id)
      points.set(body.id, convert(row.p))
      error.positionM = Math.max(error.positionM, vectorDistance(actual.positionM, convert(row.p)))
      error.velocityMps = Math.max(error.velocityMps, vectorDistance(actual.velocityMps, convert(row.v)))
    }
    assert.equal(points.size, bodies.length)
    const planets = ['stock:kerbin','stock:duna','stock:laythe','stock:tylo','stock:vall','stock:bop','stock:pol',
      ...model.profile.distanceFactor ? ['kcalbeloh:efil','kcalbeloh:onrefni'] : []]
    for (const [i, a] of planets.entries()) for (const b of planets.slice(i + 1)) {
      const hop = { name: 'example', maximumRangeM: b.startsWith('kcalbeloh') ? 1e15 : 2e11, baseRate: 1e6 }
      const radio = { status: 'success', direct: hop, hops: [hop], kerbalism: { speed: 1, exponent: 6, minimumRate: 0 },
        network: { candidates: [[0]], edges: [{ from: 0, to: 1, hop }] } }
      const modelLink = modelPath(model, { ids: [a,b], radio, start: time, end: time + 1 }).exact(time)
      if (modelLink.source === 'unknown') { unknown++; continue }
      const distance = vectorDistance(points.get(a), points.get(b))
      const obstruction = model.bodies.some(c => c.id !== a && c.id !== b
        && pointToSegmentDistance(points.get(c.id), points.get(a), points.get(b)) < c.radiusM)
      assert.equal(modelLink.result.directBlocked, obstruction)
      const independent = evaluatePathHop(hop, distance, radio.kerbalism, obstruction)
      compared++
      blocked += Number(obstruction)
      error.distanceM = Math.max(error.distanceM, Math.abs(modelLink.distanceM - distance))
      for (const key of ['signal','efficiency','science']) {
        const name = key === 'science' ? 'scienceBps' : key
        const value = modelLink.result.performance[key]
        assert.ok(Number.isFinite(value) && Number.isFinite(independent[key]))
        error[name] = Math.max(error[name], Math.abs(value - independent[key]))
      }
    }
  }
  assert.ok(error.positionM < 1 && error.velocityMps < .01 && error.distanceM < 1 && error.signal < 1e-8)
  console.log(JSON.stringify({ protocol, profile, dates: raw.length, bodies: bodies.length, compared, blocked, unknown, ...error }))
}
