// Synthetic engine comparison. Drive a generated movement pattern externally.
// The page has no pointer or keyboard instrumentation. Only aggregates leave it.
import assert from 'node:assert/strict'
import { pathToFileURL } from 'node:url'
import { setTimeout as wait } from 'node:timers/promises'
import { firefox } from '@playwright/test'
import { diagnostics, fixture, launch, stop } from './runtime.mjs'

async function sweep(page, finished) {
  let i = 0
  while (!finished()) {
    // Pace the driver at 40 commands/s, counting only generated commands.
    // Never sample the actual pointer or queue a burst after a delay.
    const next = performance.now() + 25
    await page.mouse.move(100 + Math.abs((i++ * 24) % 1920 - 960), 350)
    await wait(Math.max(0, next - performance.now()))
  }
  return i
}

export async function interaction({ page, select, engine, protocol = 3, warp, quick = false, reverse = false }) {
  const core = fixture(protocol, 3, '--warp', String(warp), '--fast')
  const text = selector => page.$eval(selector, el => el.textContent)
  const choose = (key, value) => select('#' + key, String(value))
  page.setDefaultTimeout(80000)
  try {
    await core.ready
    await page.goto('http://127.0.0.1:4179/')
    assert.deepEqual(await page.evaluate(() => [innerWidth, innerHeight, document.hidden]), [1280, 900, false])
    assert.equal(await text('#source'), 'Synthetic fixture')
    assert.equal(await text('#target'), 'ws://127.0.0.1:50011/')
    await choose('version', protocol)
    await page.click('#connect')
    await page.waitForFunction(() => !document.getElementById('controls').hidden
      || !document.getElementById('compatibility').hidden)
    assert.equal(await text('#state'), 'Connected · idle')
    await choose('mode', 'analysis')
    await page.click('#count')
    await page.click('#vessels article:first-child input[aria-label^="Select "]')
    await page.click('#count')
    assert.match(await text('#count'), /3 discovered · 1 selected · 0 tracked/)
    await page.waitForFunction(() => !document.getElementById('run').disabled)
    const conditions = [['normal', false], ['normal', true], ['reduced', true], ['reduced', false]]
    if (reverse) conditions.reverse()
    for (const [index, [rendering, moving]] of [['normal', false], ...conditions].entries()) {
      const warmup = index === 0
      await choose('rendering', rendering)
      await choose('duration', warmup || quick ? 'cadence' : '60')
      await page.click('#run')
      await page.waitForFunction(() => !document.getElementById('stop').disabled)
      let finished = false
      const motion = moving ? sweep(page, () => finished) : 0
      let generatedMoves
      try {
        await page.waitForFunction(() => document.getElementById('stop').disabled)
      } finally {
        finished = true
        generatedMoves = await motion
      }
      const row = await page.$eval('#metrics', el => JSON.parse(el.dataset.summary).primary)
      assert.equal(row.calls, 65)
      assert.equal(generatedMoves > 0, moving)
      if (warmup || quick) assert.equal(row.n, 4)
      else assert(row.elapsed >= 59990)
      assert.equal(row.accepted + row.rejected, row.n)
      assert.equal(row.rejected, row.skew + row.duration + row.timeout + row.expired)
      assert(row.peak <= 16 && row.n > 1 && row.cadence >= 1000)
      assert.equal(await text('#state'), 'Connected · idle')
      if (!warmup) console.log(JSON.stringify({ engine, protocol, warp, rendering, moving, generatedMoves, quick, reverse, ...row }))
    }
    assert.equal(core.prompts, 1)
    await page.click('#disconnect')
    await page.waitForFunction(() => !document.getElementById('connect').disabled)
    assert.equal(await text('#vessels'), '')
  } finally {
    await stop(core)
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const engines = [false, true].filter(gecko => !process.argv.includes(gecko ? '--chromium' : '--firefox'))
  assert(engines.length, 'Choose at most one engine flag, or omit both for a paired comparison.')
  const app = diagnostics()
  try {
    await app.ready
    for (const warp of [1, 5, 100]) {
      for (const gecko of engines) {
        const browser = await (gecko ? firefox.launch() : launch())
        try {
          const page = await browser.newPage({ viewport: { width: 1280, height: 900 } })
          await interaction({ page, warp, engine: (gecko ? 'Firefox ' : 'Chromium ') + browser.version(),
            select: (key, value) => page.selectOption(key, value), quick: process.argv.includes('--quick'),
            protocol: process.argv.includes('--p2') ? 2 : 3, reverse: process.argv.includes('--reverse') })
        } finally {
          await browser.close()
        }
      }
    }
  } finally {
    await stop(app)
  }
}
