// Both Playwright and WebDriver BiDi can drive the same local experiment.
// Generated motion only. No listener for user input, no event or path log.
import assert from 'node:assert/strict'
import { setTimeout as wait } from 'node:timers/promises'
import { execFileSync } from 'node:child_process'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { firefox } from '@playwright/test'
import { diagnostics, fixture, launch, stop } from './runtime.mjs'
import { target } from './release.mjs'

export async function inputTrial({ page, select, engine, protocol, compact, baseline = false, cpu }) {
  const core = fixture(protocol, 50, '--trace', '--profile', target, '--warp', '1', '--region', 'duna')
  const text = id => page.$eval('#' + id, el => el.textContent)
  const click = id => page.click('#' + id)
  const choose = (id, value) => select('#' + id, String(value))
  const output = values => console.log(JSON.stringify({ engine, compact, protocol, strategy: baseline ? 'baseline' : 'hybrid', ...values }))
  const start = () => page.evaluate(() => {
    const trace = window.frameTrace = { start: performance.now(), values: [], heap: performance.memory?.usedJSHeapSize }
    let previous = trace.start
    function step() {
      const now = performance.now()
      trace.values.push(now - previous)
      previous = now
      trace.id = requestAnimationFrame(step)
    }
    trace.id = requestAnimationFrame(step)
  })
  const finish = () => page.evaluate(() => {
    const { id, start, values, heap } = window.frameTrace
    cancelAnimationFrame(id)
    values.sort((a,b) => a-b)
    return { wall: performance.now() - start, frames: values.length,
      frameMedian: values[Math.floor(values.length / 2)], frameP95: values[Math.ceil(values.length * .95)-1],
      frameMax: values.at(-1), heap, endHeap: performance.memory?.usedJSHeapSize }
  })
  async function disconnect() {
    await click('disconnect')
    await page.waitForFunction(() => document.getElementById('state').textContent === 'Disconnected'
      && !document.getElementById('connect').disabled && document.getElementById('controls').hidden
      && !document.getElementById('vectors').textContent && !document.getElementById('markers').textContent)
    assert.equal(core.prompts, 1)
  }
  page.setDefaultTimeout(50000)
  try {
    await core.ready
    await page.goto('http://127.0.0.1:4179/')
    assert.equal(await text('source'), 'Synthetic fixture')
    assert.equal(await text('target'), 'ws://127.0.0.1:50011/')
    assert.equal(await page.evaluate(() => document.hidden), false)
    await choose('version', protocol)
    for (const control of ['disconnected', 'idle']) {
      if (control === 'idle') {
        await click('connect')
        await page.waitForFunction(() => !document.getElementById('controls').hidden)
        assert.equal(await text('state'), 'Connected · idle')
      }
      const before = core.calls
      await start()
      await wait(2000)
      output({ control, ...await finish(), calls: core.calls - before })
      assert.equal(core.calls, before)
    }
    await choose('mode',baseline ? 'analysis' : 'coherent')
    await click('count')
    await page.click('#vessels article:first-child input[aria-label^="Select "]')
    await click('count')
    await choose('duration','cadence')
    for (const [rendering, moving] of [['normal',false],['normal',true],['reduced',true],['reduced',false]]) {
      await choose('rendering',rendering)
      if (!baseline) await choose('view','system')
      const before = core.calls
      const processes = await cpu?.()
      await start()
      await click('run')
      let done = false
      let generated = 0
      const input = async () => {
        while (!done && moving) {
          const until = performance.now() + 25
          await page.mouse.move(20 + Math.abs((generated++ * 16) % 600 - 300), 220)
          await wait(Math.max(0, until - performance.now()))
        }
      }
      const moves = input()
      try {
        await page.waitForFunction(() => document.getElementById('stop').disabled)
      } finally {
        done = true
        await moves
      }
      const frameStats = await finish()
      if (processes) {
        frameStats.browserMs = 0
        for (const [id, seconds] of await cpu()) {
          if (processes.has(id)) frameStats.browserMs += 1000 * (seconds - processes.get(id))
        }
      }
      const { primary, model } = await page.$eval('#metrics', el => JSON.parse(el.dataset.summary))
      assert.equal(await text('state'), 'Connected · idle')
      assert.equal(primary.calls, baseline ? 161 : 37)
      assert.equal(primary.n, 4)
      assert.equal(core.calls - before, primary.calls * 5)
      assert.equal(moving, generated > 0)
      output({ rendering, moving, generated, wire: core.calls - before, ...frameStats, ...primary, model })
    }
    if (baseline) return await disconnect()
    await choose('rendering','normal')
    await choose('mode','model')
    await choose('duration','0')
    const before = core.motions
    await click('run')
    await page.waitForFunction(() => document.getElementById('geometry').textContent.includes('modeled'))
    await choose('date','manual')
    await start()
    const timings = await page.evaluate(() => {
      const change = (id, value, type) => {
        const node = document.getElementById(id)
        node.value = value
        node.dispatchEvent(new Event(type))
      }
      const results = []
      for (let i = 0; i < 12; i++) {
        const start = performance.now()
        change('view', i % 2 ? 'system' : 'path', 'change')
        const view = performance.now()
        change('manual', String(10000 * i), 'input')
        const scrub = performance.now()
        document.getElementById('fit').click()
        results.push([view-start, scrub-view, performance.now()-scrub])
      }
      return [0,1,2].map(j => {
        const a = results.map(row => row[j]).sort((a,b) => a-b)
        return { median: a[5], max: a[11] }
      })
    })
    await click('history')
    await page.waitForFunction(() => document.getElementById('graphText').textContent.includes('local samples'))
    const frames = await finish()
    await click('stop')
    const { model } = await page.$eval('#metrics', el => JSON.parse(el.dataset.summary))
    assert.ok(model.points >= 241)
    assert.equal(core.motions, before)
    output({ control: 'scrub', ...frames, switch: timings[0], scrub: timings[1], fit: timings[2], model })
    await disconnect()
  } finally { await stop(core) }
}

export function inputApp(archive) {
  if (!archive) return diagnostics()
  const ref = '22d236dedee981239f9fc9de2182bcc7f4b45266'
  const git = args => execFileSync('git', args, { cwd: '../..', encoding: 'utf8' })
  const paths = git(['ls-tree','-r','--name-only',ref,'src','research/krpc']).trim().split('\n')
  assert.equal(git(['hash-object','--',...paths.map(p => join(archive,p))]),
    git(['ls-tree','-r','--format=%(objectname)',ref,'src','research/krpc']))
  return diagnostics(join(archive,'research/krpc'))
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const gecko = process.argv.includes('--firefox')
  const browser = await (gecko ? firefox.launch() : launch())
  const archive = process.argv.find(arg => arg.startsWith('--baseline='))?.slice(11)
  const app = inputApp(archive)
  const system = gecko ? undefined : await browser.newBrowserCDPSession()
  const cpu = system && (async () => new Map((await system.send('SystemInfo.getProcessInfo')).processInfo.map(p => [p.id, p.cpuTime])))
  try {
    await app.ready
    for (const protocol of [2,3]) for (const compact of [false,true]) {
      const page = await browser.newPage({ viewport: compact ? { width:390, height:844 } : { width:1280, height:900 } })
      try {
        await inputTrial({ page, protocol, compact, baseline: !!archive, cpu, engine: (gecko ? 'Firefox ' : 'Chromium ') + browser.version(),
          select: (key,value) => page.selectOption(key, value) })
      } finally { await page.close() }
    }
  } finally {
    await stop(app)
    await browser.close()
  }
}
