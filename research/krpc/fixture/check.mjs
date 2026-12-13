// Exercise the released core with synthetic data only. No configurable target.
import assert from 'node:assert/strict'
import { request } from 'node:http'
import { setTimeout as sleep } from 'node:timers/promises'
import { connect } from '@krpc-org/krpc'
import { enumerate, sample } from '../telemetry.ts'

const port = 50011
const open = () => connect({ name: 'Synthetic fixture check', port })
const deadline = setTimeout(() => {
  console.error('Test timed out')
  process.exit(1)
}, 60000)

async function check() {
  const status = await new Promise((resolve, reject) => {
    request({ host: '127.0.0.1', port, headers: {
      Connection: 'Upgrade', Upgrade: 'websocket', Origin: 'http://127.0.0.1:4199',
      'Sec-WebSocket-Version': '13', 'Sec-WebSocket-Key': 'dGhlIHNhbXBsZSBub25jZQ==',
    } }).on('response', res => { res.resume(); resolve(res.statusCode) })
      .on('upgrade', (_, socket) => { socket.destroy(); reject(Error('Unexpected upgrade')) })
      .on('error', reject).end()
  })
  assert.equal(status, 403)
  if (process.argv.includes('--deny')) {
    await assert.rejects(open(), { status: 'DENIED' })
    console.log('Wrong origin and denied connection rejected')
    return
  }
  const times = []
  for (let i = 0; i < 12; i++) {
    const start = performance.now()
    const c = await open()
    const connectMs = performance.now() - start
    try {
      assert.ok(c.fixture, 'Expected synthetic service')
      const catalog = await enumerate(c)
      const { bodiesMs, vesselsMs, handles } = catalog.inventory
      assert.equal(handles.length, 200)
      const before = performance.now()
      const ut = await c.spaceCenter.getUT()
      const utMs = performance.now() - before
      const result = await sample(c, catalog, handles[0], ut)
      assert.equal(result.vessel.name, 'Synthetic relay 1')
      assert.deepEqual(result.vessel.nonRotating.positionM, [250000, 0, 0])
      assert.deepEqual(result.vessel.kerbinNonRotating.vesselM, [12250000, 0, 0])
      if (i) times.push({ connectMs, bodiesMs, vesselsMs, utMs, sampleMs: result.elapsedMs })
      if (i === 0) {
        const value = await c.fixture.getCounter()
        await c.fixture.setCounter(value + 1)
        assert.equal(await c.fixture.getCounter(), value + 1)
        console.log('Wrong origin rejected. Same admitted session read and changed only the fixture counter.')
        const stream = await c.addStream(() => c.spaceCenter.getUT())
        let updates = 0
        const onUpdate = () => updates++
        try {
          await stream.setRate(2)
          await stream.get()
          stream.addCallback(onUpdate)
          updates = 0 // disregard immediate cached value
          await sleep(5000)
          assert.ok(updates > 0)
          console.log({ updatesInFiveSeconds: updates })
        } finally {
          stream.removeCallback(onUpdate)
          await stream.remove()
        }
        // Stream removal is reconciled on the next server update.
        let count
        for (let attempt = 0; attempt < 10; attempt++) {
          count = (await c.krpc.getStatus()).statistics.streams
          if (count === 0) break
          await sleep(100)
        }
        assert.equal(count, 0)

        // Measure the Node client separately from the simulator and the game.
        const rss = process.memoryUsage.rss()
        const cpu = process.cpuUsage()
        const begun = performance.now()
        let previous = result.utS
        for (let n = 0; n < 10; n++) {
          await sleep(1000)
          previous = (await sample(c, catalog, handles[0], previous)).utS
        }
        const used = process.cpuUsage(cpu)
        console.log({ elapsedMs: performance.now() - begun,
          cpuMs: (used.user + used.system) / 1000, rssBefore: rss, rssAfter: process.memoryUsage.rss() })
      }
    } finally {
      await c.close()
    }
  }
  for (const key of Object.keys(times[0])) {
    const sorted = times.map(row => row[key]).sort((a, b) => a - b)
    console.log(key, 'min / median / max', ...[0, 5, 10].map(i => sorted[i].toFixed(2)))
  }
}

try {
  await check()
} finally {
  clearTimeout(deadline)
}
