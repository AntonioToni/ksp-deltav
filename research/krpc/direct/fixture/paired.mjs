// Run from research/krpc. A clean git archive of the reviewed commit and
// its isolated npm ci are required. No game flags or arbitrary destinations.
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { expect } from '@playwright/test'
import { diagnostics, fixture, launch, stop } from './runtime.mjs'
import { target } from './release.mjs'

const baseline = '22d236dedee981239f9fc9de2182bcc7f4b45266'
const archive = resolve(process.argv[2])
const group = process.argv[3] ?? 'all'
const suites = ['discovery','body','fleet','mixed','warp','sustained','pilot']
if (!suites.includes(group) && group !== 'all') throw Error('Choose a benchmark group')
const git = args => execFileSync('git', args, { cwd: '../..', maxBuffer: 8e6 })
const files = git(['ls-tree','-r','--name-only',baseline,'src','research/krpc']).toString().trim().split('\n')
const hashes = git(['hash-object','--',...files.map(name => join(archive,name))]).toString().trim().split('\n')
expect(hashes).toEqual(git(['ls-tree','-r','--format=%(objectname)',baseline,'src','research/krpc']).toString().trim().split('\n'))
const browser = await launch()
const system = await browser.newBrowserCDPSession()
const ticks = Number(execFileSync('getconf', ['CLK_TCK']))
const cpu = async () => new Map((await system.send('SystemInfo.getProcessInfo')).processInfo.map(p => [p.id, p.cpuTime]))
const serverTime = pid => readFileSync('/proc/' + pid + '/stat', 'utf8').split(' ').slice(13,15)
  .reduce((n,value) => n + 1000 * Number(value) / ticks, 0)
const rss = pid => Number(readFileSync('/proc/' + pid + '/status', 'utf8').match(/VmRSS:\s+(\d+)/)[1])
const emit = row => console.log(JSON.stringify(row, (key, value) =>
  typeof value === 'number' && Number.isFinite(value) ? Number(value.toFixed(5)) : value))

async function scenario({ protocol, strategy, profile = target, region = 'duna', warp = 1, n = 50, repeat = 1, tasks, stall = false }) {
  const B = profile === 'stock' ? 17 : 65
  const hybrid = strategy === 'hybrid'
  const core = fixture(protocol, n, '--trace', '--profile', profile, '--region', region,
    '--warp', String(warp), ...stall ? ['--stall','--recover'] : [])
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } })
  const at = id => page.locator('#' + id)
  const click = id => at(id).click()
  const select = (id, value) => at(id).selectOption(String(value))
  const log = data => emit({ protocol, strategy, B, n, region, warp, stall, ...data })
  try {
    await core.ready
    await page.goto('http://127.0.0.1:4179/')
    await expect(at('source')).toHaveText('Synthetic fixture')
    await expect(at('target')).toHaveText('ws://127.0.0.1:50011/')
    await select('version', protocol)
    const cdp = await page.context().newCDPSession(page)
    const heap = async () => (await cdp.send('Runtime.getHeapUsage')).usedSize
    for (let trial = 1; trial <= repeat; trial++) {
      if (trial > 1) await click('disconnect')
      const previous = core.calls
      await click('connect')
      if (n === 1001) {
        await expect(at('state')).toContainText('oversized inventory', { timeout: 35000 })
        expect(core.calls - previous).toBe(846)
        log({ mode: 'capacity-rejected', trial, wire: core.calls - previous })
        return
      }
      await expect(at('state')).toHaveText('Connected · idle', { timeout: 35000 })
      const stats = JSON.parse(await at('stats').getAttribute('data-discovery'))
      const fixed = 3 + B * (B === 17 ? 12 : 13)
      expect(stats.calls).toBe(fixed + n * (fixed + n * 6 > 6207 ? 5 : 6))
      await expect.poll(() => core.calls - previous).toBe(stats.calls)
      log({ mode: 'discovery', trial, wire: core.calls - previous, ...stats })
    }
    for (const [task, s = 0, t = 0, delay = 2, seconds = 0, checks = false] of tasks) {
      // Baseline has no clock + tracking mode. Keep its actual marker-only
      // control distinct. No simulated clock totals are attributed to it.
      const mode = hybrid ? task : ({ model:'bodies', system:'bodies', coherent:'analysis',
        scoped:'detailed', 'scoped-map':'mixed', 'model-map':'background' })[task] ?? task
      const systemView = task === 'system'
      await select('mode', mode === 'system' ? 'model' : mode)
      if (hybrid && !['background','clock'].includes(task)) {
        const preset = region === 'legacy' ? s === 1 ? 'outer' : 'cross'
          : region === 'moon' ? 'moon' : region === 'fast' ? 'fast' : 'path'
        await select('region', preset)
        await select('checks', checks ? 'on' : 'off')
        await select('view', systemView ? 'system' : 'path')
      }
      if (s) await at('size').fill(String(s))
      if (t) {
        await at('tracks').fill(String(t))
        await select('delay', delay)
      }
      await select('duration', seconds ? 0 : 'cadence')
      await expect(at('run')).toBeEnabled()
      const cpuBefore = await cpu(), heapBefore = await heap()
      const proc = serverTime(core.pid), wire = core.calls, motion = core.motions
      await page.evaluate(() => {
        let last = performance.now()
        window.framesMs = []
        function frame() {
          const now = performance.now()
          window.framesMs.push(now - last)
          last = now
          window.raf = requestAnimationFrame(frame)
        }
        window.raf = requestAnimationFrame(frame)
      })
      if (stall) await page.evaluate(() => {
        const metrics = document.getElementById('metrics')
        window.epochs = []
        window.sampleWatch = new MutationObserver(() => {
          const s = JSON.parse(metrics.dataset.summary ?? '{}').primary
          if (s && s.n > window.epochs.length) window.epochs.push([s.accepted, s.span])
        })
        window.sampleWatch.observe(metrics, { attributes: true, attributeFilter: ['data-summary'] })
      })
      const start = performance.now()
      await click('run')
      if (seconds) {
        await page.waitForTimeout(seconds * 1000)
        await click('stop')
      }
      await expect(at('stop')).toBeDisabled({ timeout: 48000 })
      await expect(at('state')).toHaveText('Connected · idle')
      const wall = performance.now() - start
      const frames = await page.evaluate(() => {
        cancelAnimationFrame(window.raf)
        const a = window.framesMs.sort((a,b) => a-b)
        return { frames: a.length, p95Frame: a[Math.ceil(a.length * .95)-1], maxFrame: a.at(-1) }
      })
      const heapAfter = await heap()
      const after = await cpu()
      let browserMs = 0
      for (const [id, value] of after) if (cpuBefore.has(id)) browserMs += (value - cpuBefore.get(id)) * 1000
      const coreMs = serverTime(core.pid) - proc
      const result = JSON.parse(await at('metrics').getAttribute('data-summary'))
      if (stall) {
        const recovery = await page.evaluate(() => {
          window.sampleWatch.disconnect()
          return window.epochs
        })
        expect(recovery.length).toBe(4)
        result.stallAccepted = recovery[0][0]
        result.stallSpan = recovery[0][1]
        result.recovered = recovery[3][0] - recovery[0][0]
      }
      const { primary, background, validation } = result
      if (primary) expect(primary.peak).toBeLessThanOrEqual(16)
      const measured = hybrid ? primary?.scoped ?? 0 : primary && mode !== 'clock' ? B : 0
      const expected = mode === 'clock' || hybrid && !s ? 7 : 12 + measured * 2 + s * 19
      if (primary && !primary.duration) expect(primary.calls).toBe(expected)
      if (background && !background.duration) expect(background.calls).toBe(14 + t * 4)
      if (checks) expect(validation?.n).toBeGreaterThan(0)
      // Let the final in-flight wave drain on timed Stop. The independent
      // server counter includes partial work, warm-up and all channels.
      await page.waitForTimeout(120)
      const sent = core.calls - wire
      const bodyCalls = core.motions - motion
      if (hybrid && ['model','system'].includes(task) && !checks) expect(bodyCalls).toBe(0)
      const warmup = seconds ? 0 : 1
      const requested = (primary ? (primary.n + warmup) * expected : 0)
        + (background ? (background.n + warmup) * (14 + t * 4) : 0) + (validation?.requested ?? 0)
      log({ task, mode, s, t, delay, seconds, checks, measured, wire: sent, requested, bodyCalls, wall,
        perSecond: 1000 * sent / wall, perMinute: 60000 * sent / wall,
        browserMs, coreMs, rssKiB: rss(core.pid), heapBefore, heapAfter, ...frames, ...result })
    }
    expect(core.prompts).toBe(repeat)
  } finally {
    await page.close()
    await stop(core)
  }
}

async function run(protocol, strategy) {
  const app = diagnostics(strategy === 'baseline' ? join(archive,'research/krpc') : '.')
  const measure = opts => scenario({ protocol, strategy, tasks: [], ...opts })
  const include = key => group === key || group === 'all'
  try {
    await app.ready
    if (group === 'pilot') await measure({ n: 3, tasks: [['model'],['coherent',1]] })
    if (include('discovery')) {
      for (const n of [3,30,50,200,1000,1001]) await measure({ n, repeat: n <= 50 ? 3 : 1 })
    }
    if (include('body')) {
      for (const profile of ['stock',target]) for (const warp of [0,1]) {
        await measure({ n: 3, profile, warp, tasks: [['model'],['system'],['coherent',1]] })
      }
    }
    if (include('fleet')) {
      const counts = [1,3,5,10]
      const coherent = counts.map(s => ['coherent',s])
      await measure({ tasks: [...coherent, ...counts.map(s => ['scoped',s])] })
      await measure({ region: 'legacy', tasks: coherent })
      await measure({ region: 'moon', n: 30, tasks: [['coherent',3],['scoped',5]] })
    }
    if (include('mixed')) await measure({ tasks: [
      ...[10,25,50].map(t => ['model-map',0,t,2,7]),
      ...[1,5,10].map(s => ['scoped-map',s,50,2,9]),
      ...[5,10].map(delay => ['background',0,50,delay,delay + 3]),
    ] })
    if (include('warp')) {
      for (const warp of [1,5,100]) {
        await measure({ n: 3, warp, tasks: [['clock'],['coherent',1]] })
        await measure({ n: 3, warp, region: 'fast', tasks: [['coherent',1]] })
        for (const task of [['clock'],['coherent',1]]) await measure({ n: 3, warp, stall: true, tasks: [task] })
      }
    }
    if (include('sustained')) await measure({ tasks: [['scoped-map',5,50,2,65,strategy === 'hybrid']] })
  } finally {
    await stop(app)
  }
}

try {
  for (const protocol of [2,3]) {
    if (process.argv[4] && process.argv[4] !== String(protocol)) continue
    for (const strategy of protocol === 2 ? ['baseline','hybrid'] : ['hybrid','baseline']) {
      if (!process.argv[5] || process.argv[5] === strategy) await run(protocol, strategy)
    }
  }
} finally { await browser.close() }
