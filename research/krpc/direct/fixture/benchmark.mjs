// Synthetic only. Start from research/krpc after building the fixture.
// All output is aggregate. Neither endpoint nor RPC names come from input.
import assert from 'node:assert/strict'
import { spawn, execFileSync } from 'node:child_process'
import { once } from 'node:events'
import { existsSync, readFileSync } from 'node:fs'
import { chromium, expect } from '@playwright/test'

const executablePath = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH
  ?? (existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined)
const ticks = process.platform === 'linux' ? Number(execFileSync('getconf', ['CLK_TCK'])) : undefined
const report = data => console.log(JSON.stringify(data))
const sizes = process.argv.includes('--mixed-only') ? [200] : process.argv.slice(2).map(Number)
assert(sizes.every(n => [1, 50, 200, 500].includes(n)))
const browser = await chromium.launch({ executablePath })
report({ browser: browser.version(), platform: process.platform, node: process.version })

function server(command, args, cwd, ready) {
  const child = spawn(command, args, { cwd, stdio: ['ignore', 'pipe', 'inherit'] })
  child.ready = new Promise((resolve, reject) => {
    child.stdout.on('data', data => { if (data.toString().includes(ready)) resolve() })
    child.on('error', reject)
    child.on('exit', () => reject(new Error('Local fixture unavailable')))
  })
  return child
}

async function stop(child) {
  if (child.pid && child.exitCode === null && child.signalCode === null) {
    const done = once(child, 'exit')
    child.kill()
    await done
  }
}

function resources(child) {
  if (!ticks) return {}
  const fields = readFileSync('/proc/' + child.pid + '/stat', 'utf8').split(' ')
  const rss = readFileSync('/proc/' + child.pid + '/status', 'utf8').match(/VmRSS:\s+(\d+)/)
  return { cpuMs: (Number(fields[13]) + Number(fields[14])) * 1000 / ticks, rssKiB: Number(rss[1]) }
}

async function measure(n) {
  const core = server('dotnet', ['bin/run/Stock.dll', '--vessels', String(n)], 'direct/fixture', 'Synthetic 17')
  const page = await browser.newPage()
  const at = id => page.locator('#' + id)
  try {
    await core.ready
    await page.goto('http://127.0.0.1:4179/')
    await expect(at('target')).toHaveText('kRPC 0.8.0 · Synthetic fixture · ws://127.0.0.1:50011/')
    const cdp = await page.context().newCDPSession(page)
    async function memory(stage) {
      await cdp.send('HeapProfiler.collectGarbage')
      const heap = await cdp.send('Runtime.getHeapUsage')
      report({ n, stage, pageHeap: heap.usedSize, ...resources(core) })
    }
    for (let i = 0; i <= 3; i++) {
      await at('connect').click()
      await expect(at('stats')).toContainText(n + ' vessels · Connect', { timeout: 35000 })
      await expect(at('mode')).toHaveValue('inventory')
      await expect(at('vessels').locator('span')).toHaveCount(n)
      report({ n, discovery: i, stats: await at('stats').textContent() })
      if (i !== 3) await at('disconnect').click()
    }

    async function run(mode, count = 0, cadence = 0) {
      await at('mode').selectOption(mode)
      if (['mixed', 'detailed', 'analysis'].includes(mode)) await at('size').fill(String(count))
      if (['mixed', 'background'].includes(mode)) {
        await at('tracks').fill(String(mode === 'mixed' ? 50 : count))
        if (cadence) await at('delay').selectOption(String(cadence))
      }
      await at('duration').selectOption(cadence ? 'cadence' : 'burst')
      const start = performance.now()
      const before = resources(core)
      await at('run').click()
      await page.waitForFunction(() => document.getElementById('stop').disabled, null, { timeout: 95000 })
      const elapsedMs = performance.now() - start
      const end = resources(core)
      const result = await at('metrics').getAttribute('data-summary')
      if (!result) throw new Error(await at('state').textContent())
      const summary = JSON.parse(result)
      report({ n, mode, count, cadence, elapsedMs, serverMs: ticks && end.cpuMs - before.cpuMs, ...summary })
      assert.equal((summary.background ?? summary.primary).n, cadence ? 4 : 10)
      for (const [channel, row] of Object.entries(summary)) {
        assert(row.peak <= 16)
        const delay = !cadence ? 100 : channel === 'background' ? cadence * 1000 : 1000
        assert(row.cadence >= delay, 'No reads before the configured delay')
      }
    }
    await memory('before')
    if (process.argv.includes('--mixed-only')) {
      await run('mixed', 5, 5)
      return
    }
    await run('clock')
    await run('bodies')
    const counts = [1, 5, 10, 25, 50, 100, 200].filter(count => count <= n)
    // The full group sweep is on the reference inventory. Other sizes
    // isolate inventory overhead, then test representative loads.
    for (const count of counts) {
      if (n !== 200 && ![1, 5, 10, 50, 100].includes(count)) continue
      await run('background', count)
      if (count <= 10 || n === 200 && count <= 50) await run('detailed', count)
      if (count <= 10 || n === 200 && count <= 25) await run('analysis', count)
    }
    if (n === 200) {
      for (const seconds of [2, 5, 10]) await run('background', 50, seconds)
      await run('mixed', 5, 5)
    }
    await memory('after')
    await at('disconnect').click()
    await expect(at('vessels')).toBeEmpty()
    await expect.poll(() => page.workers().length).toBe(0)
    await memory('disconnected')
  } finally {
    await page.close()
    await stop(core)
  }
}

const app = server(process.execPath, ['serve.mjs', '--provider'], '.', '127.0.0.1:4179')
try {
  await app.ready
  for (const n of sizes.length ? sizes : [1, 50, 200, 500]) await measure(n)
} finally {
  await stop(app)
  await browser.close()
}
