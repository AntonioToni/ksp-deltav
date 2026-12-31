// Node 24, from research/krpc. Isolate calculation from canvas, radio and
// transport. GC tracing runs in a separate pass and never leaves the child
// as raw output. No SDK, browser, game or network access.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { writeSync } from 'node:fs'
import { build } from 'esbuild'
import { target, releaseBodies } from './release.mjs'

const modes = ['stock',target]
const cycles = [1,8,9]
const rounds = 20
const batch = 72 // whole cycles for all three cases

async function run(profile, cycle, tracing) {
  const { outputFiles } = await build({ stdin: { contents: [
    'export * from "../../src/telemetry/krpc/model"',
    'export * from "../../src/telemetry/krpc/systems"',
  ].join('\n'), resolveDir: process.cwd() }, format: 'esm', bundle: true, write: false })
  const { verifySystem, createModel } = await import('data:text/javascript;base64,' + Buffer.from(outputFiles[0].contents).toString('base64'))
  const rotationS = 21549.425183090
  const { bodies } = verifySystem(releaseBodies(profile), rotationS)
  const model = createModel({ sessionId:'fixture', systemId:profile, bodies, calendar:'kerbin', coverage:{ complete:true },
    configuration:{ basis:{ direction:[1,0,0], north:[0,1,0] }, rotationS, revision:'test' } })
  function evaluate() {
    let checksum = 0
    for (let i = 0; i < batch; i++) {
      const frame = model.at(1650000 + i % cycle)
      for (const body of model.bodies) {
        const motion = frame.relative(body.id)
        checksum += motion.positionM.y + motion.velocityMps.z
      }
    }
    return checksum
  }
  const reference = evaluate()
  assert(Number.isFinite(reference) && reference !== 0)
  for (let i = 0; i < 5; i++) assert.equal(evaluate(), reference)
  if (tracing) {
    global.gc()
    writeSync(1, 'BEGIN-MODEL\n')
    for (let i = 0; i < rounds; i++) assert.equal(evaluate(), reference)
    global.gc()
    writeSync(1, 'END-MODEL\n')
    return
  }
  const times = []
  const before = process.cpuUsage()
  for (let i = 0; i < rounds; i++) {
    const start = performance.now()
    const result = evaluate()
    times.push(1000 * (performance.now() - start) / batch)
    assert.equal(result, reference)
  }
  const used = process.cpuUsage(before)
  times.sort((a,b) => a - b)
  console.log(JSON.stringify({ bodies: bodies.length, median: (times[9]+times[10])/2,
    p95:times[18], max:times[19], cpu:(used.user+used.system)/(batch*rounds) }))
}

if (process.argv[2] === 'measure') {
  const cycle = Number(process.argv[4])
  assert(cycles.includes(cycle) && modes.includes(process.argv[3]))
  await run(process.argv[3], cycle, !!global.gc)
} else {
  console.log('profile,bodies,cycle,dates,medianUs,p95Us,maxUs,cpuUs,approxBytesPerDate')
  for (const profile of modes) for (const cycle of cycles) {
    const child = flags => execFileSync(process.execPath, [...flags,process.argv[1],'measure',profile,String(cycle)],
      { encoding:'utf8', maxBuffer:16e6 })
    const times = JSON.parse(child([]))
    const trace = child(['--expose-gc','--trace-gc-nvp']).split('BEGIN-MODEL\n')[1].split('END-MODEL\n')[0]
    const allocated = Array.from(trace.matchAll(/\ballocated=(\d+)\b/g), match => Number(match[1]))
    assert(allocated.length > 0 && allocated.every(Number.isSafeInteger))
    const total = allocated.reduce((a,b) => a+b,0)
    console.log([profile,times.bodies,cycle,batch*rounds,
      ...[times.median,times.p95,times.max,times.cpu].map(t => t.toFixed(2)),Math.round(total/(batch*rounds))].join(','))
  }
}
