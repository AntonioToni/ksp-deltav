// Synthetic only. Start from research/krpc after building the fixture.
// All output is aggregate. Neither endpoint nor RPC names come from input.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { expect } from '@playwright/test'
import { diagnostics, fixture, launch, stop } from './runtime.mjs'

const ticks = process.platform === 'linux' ? Number(execFileSync('getconf', ['CLK_TCK'])) : undefined
const report = data => console.log(JSON.stringify(data))
const screen = process.argv.includes('--screen')
const advancing = process.argv.includes('--advancing')
assert(!advancing || screen, 'Use --screen for advancing measurements at the normal cadence.')
const target = 'opm+kcalbeloh:0.1:wh'
const profiles = process.argv.includes('--target') ? [target] : ['stock']
const sizes = process.argv.includes('--mixed-only') ? [200] : process.argv.slice(2).filter(v => !v.startsWith('--')).map(Number)
assert(sizes.every(n => [1, 3, 30, 50, 200, 500, 1000, 1001].includes(n)))
const browser = await launch()
report({ browser: browser.version(), platform: process.platform, node: process.version, warp: advancing ? 1 : undefined })

const system = await browser.newBrowserCDPSession()
async function browserTimes() {
  const { processInfo } = await system.send('SystemInfo.getProcessInfo')
  return new Map(processInfo.map(p => [p.id, p.cpuTime]))
}

function resources(child) {
  if (!ticks) return {}
  const fields = readFileSync('/proc/' + child.pid + '/stat', 'utf8').split(' ')
  const rss = readFileSync('/proc/' + child.pid + '/status', 'utf8').match(/VmRSS:\s+(\d+)/)
  return { cpuMs: (Number(fields[13]) + Number(fields[14])) * 1000 / ticks, rssKiB: Number(rss[1]) }
}

async function measure(n, protocol, profile) {
  const b = profile === 'stock' ? 17 : 65
  const core = fixture(protocol, n, '--profile', profile, '--warp', advancing ? '1' : '0')
  const fixed = 3 + (b === 17 ? 12 : 13) * b
  const discoveryCalls = fixed + (fixed + n * 6 > 6207 ? 5 : 6) * n
  const log = row => report({ profile, b, protocol, n, ...row })
  const page = await browser.newPage()
  const at = id => page.locator('#' + id)
  try {
    await core.ready
    await page.goto('http://127.0.0.1:4179/')
    await expect(at('target')).toHaveText('ws://127.0.0.1:50011/')
    await expect(at('source')).toHaveText('Synthetic fixture')
    await at('version').selectOption(String(protocol))
    if (n === 1001) {
      await at('connect').click()
      await expect(at('state')).toContainText('oversized inventory', { timeout: 35000 })
      await expect(at('vessels')).toBeEmpty()
      await expect.poll(() => page.workers().length).toBe(0)
      log({ refused: true })
      return
    }
    const cdp = await page.context().newCDPSession(page)
    async function memory(stage) {
      await cdp.send('HeapProfiler.collectGarbage')
      const heap = await cdp.send('Runtime.getHeapUsage')
      log({ stage, pageHeap: heap.usedSize, ...resources(core) })
    }
    for (let i = 0; i <= 3; i++) {
      await at('connect').click()
      await expect(at('state')).toHaveText('Connected · idle', { timeout: 35000 })
      await expect(at('mode')).toHaveValue('inventory')
      await expect(at('stats')).toContainText(b + ' bodies')
      await expect(at('vessels').locator('article')).toHaveCount(Math.min(25, n))
      const stats = JSON.parse(await at('stats').getAttribute('data-discovery'))
      assert.equal(stats.protocol, protocol)
      assert.equal(stats.calls, discoveryCalls)
      log({ discovery: i, ...stats })
      if (i !== 3) await at('disconnect').click()
    }

    async function run(mode, count = 0, cadence = 0, tracked = 0) {
      await at('mode').selectOption(mode)
      if (['mixed', 'detailed', 'analysis'].includes(mode)) await at('size').fill(String(count))
      if (['mixed', 'background'].includes(mode)) {
        await at('tracks').fill(String(mode === 'mixed' ? tracked : count))
        if (cadence) await at('delay').selectOption(String(cadence))
      }
      await at('duration').selectOption(cadence ? 'cadence' : 'burst')
      const cpu = await browserTimes()
      const start = performance.now()
      const before = resources(core)
      await at('run').click()
      await page.waitForFunction(() => document.getElementById('stop').disabled, null, { timeout: 95000 })
      const elapsedMs = performance.now() - start
      const end = resources(core)
      const result = await at('metrics').getAttribute('data-summary')
      if (!result) throw new Error(await at('state').textContent())
      const summary = JSON.parse(result)
      const browserMs = [...await browserTimes()].reduce((ms, [pid, seconds]) =>
        ms + (seconds - (cpu.get(pid) ?? seconds)) * 1000, 0)
      log({ mode, count, tracked, cadence, browserMs, elapsedMs, serverMs: ticks && end.cpuMs - before.cpuMs, ...summary })
      assert.equal((summary.background ?? summary.primary).n, cadence ? 4 : 10)
      for (const [channel, row] of Object.entries(summary)) {
        assert(row.peak <= 16 && row.n === row.accepted + row.rejected && row.timeout === 0)
        if (!row.rejected) {
          const expected = channel === 'background' ? 14 + 4 * (tracked || count) : mode === 'clock' ? 7 : 12 + 2 * b + 19 * count
          assert.equal(row.calls, expected)
        }
        const delay = !cadence ? 100 : channel === 'background' ? cadence * 1000 : 1000
        assert(row.cadence >= delay, 'No reads before the configured delay')
      }
    }
    await memory('before')
    if (screen && n <= 200) {
      // The same completion delays as the game path, one excluded warm-up
      // per active channel, four measured reads of the slower channel.
      const all = Math.min(n, 50)
      await run('clock', 0, 2)
      await run('bodies', 0, 2)
      for (const [mode, counts] of [
        ['detailed', n === 200 ? [10] : [1, 3, 5, 10]],
        ['analysis', n === 200 ? [10] : [1, 3, 10]],
        ['background', n === 200 ? [all] : [10, 25, all]],
        ['mixed', n === 200 ? [10] : [1, 5, 10]],
      ]) {
        for (const count of new Set(counts)) {
          if (count <= n) await run(mode, count, 2, mode === 'mixed' ? all : 0)
        }
      }
    } else if (!process.argv.includes('--mixed-only') && n <= 500) {
      await run('clock')
      await run('bodies')
      const groups = n === 200
        ? { detailed: [1, 3, 5, 10, 25, 50], analysis: [1, 3, 5, 10, 25], background: [1, 10, 25, 50, 100, 200] }
        : { detailed: [1, 10], analysis: [1, 10], background: [1, 10, 50] }
      for (const [mode, counts] of Object.entries(groups)) {
        for (const count of counts) if (count <= n) await run(mode, count)
      }
      if (n === 200) for (const seconds of [2, 5, 10]) await run('background', 50, seconds)
    }
    if (!screen && n === 200) {
      for (const [count, tracked] of [[1, 10], [3, 3], [5, 50]]) await run('mixed', count, 2, tracked)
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

const app = diagnostics()
try {
  await app.ready
  const defaults = advancing ? [30, 50] : screen ? [3, 30, 50, 200, 1000, 1001] : [1, 50, 200, 500, 1000, 1001]
  for (const n of sizes.length ? sizes : defaults) {
    for (const profile of profiles) for (const protocol of [2, 3]) await measure(n, protocol, profile)
  }
} finally {
  await stop(app)
  await browser.close()
}
