// Node 24, two local production builds. Use a fresh browser context per first open.
import assert from 'node:assert/strict'
import { gzipSync } from 'node:zlib'
import { chromium } from '@playwright/test'
import { build } from 'vite'
import { openRedHorizon, seedReleases } from './fixtures/deploymentReleases.ts'
import { openEvent, seedInspection, watchInspection } from './fixtures/eventSignals.ts'
import { button } from './fixtures/timeline.ts'

const [oldPort = '4218', newPort = '4219', ...groups] = process.argv.slice(2)
const selected = group => groups.length === 0 || groups.includes(group)
const origin = port => {
  assert.match(port, /^\d{1,5}$/)
  return new URL('http://127.0.0.1:' + port).origin
}
const base = origin(oldPort), candidate = origin(newPort)
assert.notEqual(base, candidate)
const rounds = 5, repeats = 4
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM ?? '/usr/bin/chromium' })
const log = record => console.log(JSON.stringify(record))
const errors = []

async function fresh(baseURL, run) {
  const context = await browser.newContext({ baseURL, viewport: { width: 1440, height: 900 },
    reducedMotion: 'reduce', serviceWorkers: 'block' })
  context.on('weberror', err => errors.push(err.error().message))
  await context.route('**/*', route => {
    if (new URL(route.request().url()).origin === baseURL) return route.continue()
    errors.push('Unexpected request outside the local build')
    return route.abort()
  })
  const page = await context.newPage()
  await page.addInitScript(() => {
    window.frame = () => new Promise(resolve => requestAnimationFrame(resolve))
    window.timed = async (act, ready) => {
      await window.frame()
      const start = performance.now()
      act()
      do {
        await window.frame()
        if (performance.now() - start > 5000) throw Error('Missing outcome: ' + ready)
      } while (!ready())
      return performance.now() - start
    }
  })
  try { return await run(page) }
  finally { await context.close() }
}

function summary(rows) {
  const n = rows.length
  return { n, ...Object.fromEntries(Object.keys(rows[0]).map(key => {
    const values = rows.map(r => r[key]).sort((a, b) => a - b)
    const median = (values[Math.floor((n - 1) / 2)] + values[Math.floor(n / 2)]) / 2
    return [key, [+median.toFixed(2), +values[Math.ceil(.95 * n) - 1].toFixed(2)]]
  })) }
}

function report(label, rows) {
  log({ label, cold: summary(rows.map(r => r[0])), warm: summary(rows.flatMap(r => r.slice(1))) })
}

async function compare(page) {
  await seedReleases(page, { start: 'full' })
  await page.goto('/signals')
  await page.locator('[aria-label="Next inspection step"]:enabled').waitFor()
  await page.locator('[data-chain-node]').first().waitFor()
  const rows = []
  for (let i = 0; i <= repeats; i++) {
    rows.push(await page.evaluate(async () => {
      const ut = () => document.querySelector('[data-testid=signal-inspection]').dataset.parameter
      const x = () => document.querySelector('[data-chain-node]').dataset.xM
      const time = ut(), position = x()
      const point = await window.timed(() => document.querySelector('[aria-label="Next inspection step"]').click(),
        () => ut() !== time && x() !== position)
      return { point }
    }))
  }
  await openRedHorizon(page)
  await button(page, 'Attached plans').click()
  for (const row of rows) {
    await button(page, 'Schedule releases').waitFor()
    row.release = await page.evaluate(() => {
      const find = name => [...document.querySelectorAll('.ap-review button')].find(el => el.textContent === name)
      return window.timed(() => find('Schedule releases').click(), () => find('Add 3 unscheduled releases')?.matches(':enabled'))
    })
    await button(page, 'Cancel').click()
  }
  return rows
}

// Measure the pure adapter only on the synthetic fixture document, before app navigation.
// Chromium main-thread CPU excludes waiting for workers, other processes and the driver.
async function derive(page, code) {
  await page.addScriptTag({ content: code })
  const cdp = await page.context().newCDPSession(page)
  await cdp.send('Performance.enable')
  const cpu = async () => (await cdp.send('Performance.getMetrics')).metrics.find(m => m.name === 'ThreadTime').value
  const samples = []
  for (let i = 0; i <= repeats; i++) {
    const start = await cpu()
    const result = await page.evaluate(async () => {
      const { campaign } = window.pointInput
      const owner = campaign.missions[0], event = owner.events[0]
      const start = performance.now()
      const point = await window.PointEngine.evaluateEvent(campaign, owner.id, event.id)
      if (point.utS !== event.utS) throw Error('Wrong point')
      return { derive: performance.now() - start }
    })
    samples.push({ ...result, cpu: (await cpu() - start) * 1000 })
  }
  await cdp.detach()
  return samples
}

// Compare live global listeners on either side of all five opens. No
// instrumentation on the event handlers or app's rendering path.
async function listeners(page) {
  const cdp = await page.context().newCDPSession(page)
  const counts = {}
  for (const expression of ['window', 'document', 'visualViewport']) {
    const { result } = await cdp.send('Runtime.evaluate', { expression })
    const { listeners } = await cdp.send('DOMDebugger.getEventListeners', { objectId: result.objectId, depth: 0 })
    for (const { type } of listeners) {
      if (!['popstate', 'focus', 'pageshow', 'visibilitychange', 'storage', 'resize', 'scroll'].includes(type)) continue
      const key = expression + '.' + type
      counts[key] = (counts[key] ?? 0) + 1
    }
  }
  await cdp.detach()
  return counts
}

async function sample(page) {
  return page.evaluate(async includeRecheck => {
    const find = s => document.querySelector(s)
    const button = name => [...document.querySelectorAll('.event-inspection button')].find(el => el.textContent.trim() === name)
    let start
    const open = await window.timed(() => {
      start = performance.now()
      find('.inspect-signals').click()
    }, () => find('.inspection-strength')?.innerText)
    const map = () => find('[data-testid=signal-orbit-map]')
    const bounds = () => [map()?.outerHTML, map()?.clientWidth, map()?.clientHeight].join('|')
    let last
    do {
      if (performance.now() - start > 5000) throw Error('Unstable map')
      last = bounds()
      await window.frame()
    } while (!map()?.clientWidth || !map()?.querySelector('[data-x-m]') || last !== bounds())
    const stable = performance.now() - start
    const system = await window.timed(() => button('System').click(), () => map().dataset.scope === 'system')
    const second = find('.inspection-route button:nth-of-type(2)')
    const hop = second ? await window.timed(() => second.click(), () => second.getAttribute('aria-pressed') === 'true') : undefined
    let recheck
    if (includeRecheck) {
      find('.inspection-assumptions summary').click()
      button('Recheck').scrollIntoView({ block: 'center' })
      recheck = await window.timed(() => button('Recheck').click(), () =>
        find('.inspection-recheck [role=status]')?.innerText === 'Up to date.')
      if (map().dataset.scope !== 'system') throw Error('Recheck lost System scope')
    }
    const back = await window.timed(() => button('Return to Timeline').click(),
      () => !find('.event-inspection') && find('.inspect-signals') === document.activeElement)
    return { open, stable, system, ...(second && { hop }), ...(includeRecheck && { recheck }), back }
  }, groups.includes('recheck'))
}

async function timing() {
  const entry = process.cwd() + '/e2e/point.browser.ts'
  const result = await build({
    configFile: false, logLevel: 'silent',
    plugins: [{
      name: 'inspection-sample', resolveId: id => id === entry ? id : undefined,
      load: id => id === entry ? 'export { evaluateEvent } from "../src/inspection/evaluate.ts"' : undefined,
    }],
    build: { write: false, lib: { entry, name: 'PointEngine', formats: ['iife'] } },
  })
  const code = (Array.isArray(result) ? result[0] : result).output.find(file => file.type === 'chunk').code
  for (const profile of ['direct', 'relay', 'network', 'modded', 'custom', 'near']) {
    if (!selected(profile)) continue
    const rows = []
    for (let i = 0; i < rounds; i++) {
      rows.push(await fresh(candidate, async page => {
        const data = await seedInspection(page, profile)
        const sizes = await page.evaluate(async id => {
          const { campaigns } = window.AttachmentFixture.campaign
          const record = await campaigns.load(id)
          if (record.status !== 'ok') throw Error(record.message)
          window.pointInput = record.value
          const { missions } = record.value.campaign
          const bytes = x => new TextEncoder().encode(JSON.stringify(x)).length
          return { events: missions.flatMap(m => m.events).length, bytes: bytes(JSON.parse((await campaigns.export(id)).value)),
            plan: bytes(missions[0].snapshot.plan) }
        }, data.id)
        const samples = await derive(page, code)
        await openEvent(page, data)
        const watch = await watchInspection(page)
        const before = await listeners(page)
        const requests = []
        page.on('response', r => { if (new URL(r.url()).pathname.endsWith('.js')) requests.push(r) })
        for (const row of samples) {
          Object.assign(row, await sample(page))
          assert.deepEqual(await watch(), { attempts: [], observers: 0 })
        }
        const after = await listeners(page)
        assert.deepEqual(after, before)
        if (!i) log({ profile, ...sizes, listeners: after, files: requests.length,
          gzip: (await Promise.all(requests.map(async r => gzipSync(await r.body()).length))).reduce((a, b) => a + b, 0) })
        return samples
      }))
    }
    report(profile, rows)
  }
}

try {
  if (selected('compare')) {
    const results = new Map([[base, []], [candidate, []]])
    for (let i = 0; i < rounds; i++) {
      for (const url of i % 2 ? [candidate, base] : [base, candidate]) results.get(url).push(await fresh(url, compare))
    }
    for (const [url, rows] of results) report(url, rows)
  }
  await timing()
  assert.deepEqual(errors, [])
} finally { await browser.close() }
