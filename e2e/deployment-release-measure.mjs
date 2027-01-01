// Node 24, production builds on two loopback ports. No fixture code on app routes.
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { gzipSync } from 'node:zlib'
import { chromium } from '@playwright/test'
import { build } from 'vite'
import { anchorReleases, openReleaseReview, releaseTitle, releaseUT, seedReleases, selectRelease } from './fixtures/deploymentReleases.ts'
import { countCampaignWrites, plannerRecords } from './fixtures/routeChecklist.ts'
import { button, field, manual } from './fixtures/timeline.ts'

const [oldPort = '4218', newPort = '4219', ...groups] = process.argv.slice(2)
const selected = key => !groups.length || groups.includes(key)
assert.ok(groups.every(g => ['readers', 'layout', 'compare', 'timing'].includes(g)))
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
const frames = () => document.fonts.ready.then(() => new Promise(resolve =>
  requestAnimationFrame(() => requestAnimationFrame(() => resolve()))))

async function fresh(baseURL, run, width = 1440, height = 900) {
  const context = await browser.newContext({ baseURL, viewport: { width, height }, hasTouch: width < 900,
    reducedMotion: 'reduce', serviceWorkers: 'block' })
  const page = await context.newPage()
  context.on('weberror', err => errors.push(err.error().message))
  context.on('console', m => { if (m.type() === 'error') errors.push(m.text()) })
  await context.route('**/*', route => {
    if (new URL(route.request().url()).origin === baseURL) return route.continue()
    errors.push('Unexpected request outside the local build')
    return route.abort()
  })
  try { return await run(page) }
  finally { await context.close() }
}

function summary(rows) {
  const n = rows.length
  return { n, ...Object.fromEntries(Object.keys(rows[0]).map(key => {
    const values = rows.map(r => r[key]).sort((a, b) => a - b)
    const median = (values[Math.floor((n - 1) / 2)] + values[Math.floor(n / 2)]) / 2
    return [key, { median: +median.toFixed(2), p95: +values[Math.ceil(.95 * n) - 1].toFixed(2) }]
  })) }
}

function report(label, rows) {
  log({ ...label, cold: summary(rows.map(r => r[0])), warm: summary(rows.flatMap(r => r.slice(1))) })
}

async function download(page) {
  await page.locator('.tl .campaign').click()
  page.once('dialog', d => d.accept())
  const pending = page.waitForEvent('download')
  await button(page, 'Export backup').click()
  const buffer = await readFile(await (await pending).path())
  await button(page, 'Close dialog').click()
  return buffer
}

async function importAndCompare(page, buffer) {
  await page.goto('/timeline')
  await button(page, 'Restore backup').click()
  await page.locator('input[type=file]').setInputFiles({ name: 'campaign.json', mimeType: 'application/json', buffer })
  await button(page, 'Confirm restore').click()
  assert.deepEqual(await download(page), buffer)
}

async function readers() {
  const bytes = await fresh(candidate, async page => {
    const data = await seedReleases(page, { start: 'full', events: 1 })
    await openReleaseReview(page)
    await anchorReleases(page)
    await button(page, 'Add 3 releases').click()
    await button(page, 'Done').click()
    await button(page, 'Attached plans').click()
    await button(page, 'Schedule releases').click()
    await selectRelease(page, 1).uncheck()
    await field(page, 'Allow possible duplicates').check()
    await button(page, 'Add 2 unscheduled releases').click()
    await button(page, 'Done').click()
    const bytes = await download(page)
    const owner = JSON.parse(bytes).campaign.missions[0]
    assert.deepEqual(owner.snapshot, data.missions[0].snapshot)
    const events = owner.events.slice(1)
    assert.deepEqual(events.map(e => e.utS), [...releaseUT, undefined, undefined])
    assert.ok(events.slice(3).every(e => !('utS' in e)))
    assert.ok(events.every(e => e.durationS === 0 && e.provenance.kind === 'source'))
    return bytes
  })
  const edited = await fresh(base, async page => {
    await importAndCompare(page, bytes)
    await page.locator('.tl .campaign').click()
    await button(page, 'Rename campaign').click()
    await field(page, 'Campaign name').fill('Red Horizon II')
    await button(page, 'Save').click()
    await page.locator('.editor').waitFor({ state: 'hidden' })
    const next = await download(page)
    assert.equal(JSON.parse(next).campaign.name, 'Red Horizon II')
    assert.deepEqual(JSON.parse(next).campaign.missions, JSON.parse(bytes).campaign.missions)
    return next
  })
  await fresh(candidate, page => importAndCompare(page, edited))
  log({ candidateToBaseBytes: bytes.length, baseToCandidateBytes: edited.length, exact: true })
}

async function layout() {
  await fresh(candidate, async page => {
    await seedReleases(page, { long: true })
    await openReleaseReview(page)
    await anchorReleases(page)
    await page.locator('.release-evidence summary').click()
    await field(page, 'Day').fill('999')
    await page.locator('.ap-error').waitFor()
    for (const [width, height, scale] of [[1440, 900], [1920, 1080], [1280, 720], [390, 844], [320, 568],
      [568, 320], [390, 370], [390, 844, 1.5], [320, 568, 1.5]]) {
      await page.setViewportSize({ width, height })
      await page.evaluate(scale => { document.documentElement.style.fontSize = scale * 100 + '%' }, scale ?? 1)
      await field(page, 'Day').focus()
      await field(page, 'Day').evaluate(el => el.scrollIntoView({ block: 'center' }))
      await page.evaluate(frames)
      const metrics = await page.evaluate(() => {
        const $ = sel => document.querySelector('.release-review ' + sel)
        const box = sel => $(sel).getBoundingClientRect()
        const frame = box('.ap-body'), day = box('.fields label:nth-child(2) input')
        const controls = [...document.querySelectorAll('.release-review button, .release-review input')].filter(el => el.offsetHeight)
        return {
          overflow: Math.max(...['.ap-body', '.ap-error', 'footer'].map(s => $(s).scrollWidth - $(s).clientWidth)),
          bodyHeight: frame.height, footerBottom: box('footer').bottom,
          target: Math.min(...controls.map(el => el.offsetHeight)), dayVisible: day.top >= frame.top - 1 && day.bottom <= frame.bottom + 1,
          errorHeight: box('.ap-error').height,
        }
      })
      log({ width, height, scale, ...metrics })
      assert.ok(metrics.overflow <= 1 && metrics.footerBottom <= height + 1 && metrics.dayVisible && metrics.target >= 44)
    }
  })
}

// A browser clock spanning synthetic DOM input to the first animation frame
// with the expected result. The driver never substitutes a receipt.
async function installClock(page) {
  await page.addInitScript(() => {
    const frame = () => new Promise(resolve => requestAnimationFrame(resolve))
    window.timed = async (act, ready) => {
      await frame()
      const start = performance.now()
      act()
      do {
        await frame()
        if (performance.now() - start > 5000) throw Error('Missing outcome: ' + ready)
      } while (!ready())
      return performance.now() - start
    }
    const tx = IDBDatabase.prototype.transaction
    IDBDatabase.prototype.transaction = function (...args) {
      const current = tx.apply(this, args)
      if (this.name === 'ksp-deltav:campaigns' && args[1] === 'readwrite') {
        const start = performance.now()
        current.addEventListener('complete', () => { window.transactionMs = performance.now() - start })
      }
      return current
    }
  })
}

async function compare() {
  const results = new Map([[base, []], [candidate, []]])
  for (let i = 0; i < rounds; i++) {
    for (const url of i % 2 ? [candidate, base] : [base, candidate]) {
      results.get(url).push(await fresh(url, async page => {
        await seedReleases(page, { start: 'full' })
        await installClock(page)
        await page.goto('/network-deployment')
        await button(page, 'Higher carrier').waitFor()
        const rows = []
        for (let run = 0; run <= repeats; run++) {
          const higher = run % 2 === 0
          rows.push(await page.evaluate(async higher => {
            const label = higher ? 'Higher carrier' : 'Lower carrier'
            const action = [...document.querySelectorAll('button')].find(el => el.textContent.trim() === label)
            const before = document.querySelector('[data-testid=relay-release-interval]').textContent
            const network = await window.timed(() => action.click(), () =>
              document.querySelector('[data-testid=deployment-diagram]').dataset.deploymentMode === (higher ? 'higher' : 'lower')
              && document.querySelector('[data-testid=relay-release-interval]').textContent !== before)
            return { network }
          }, higher))
        }
        let count = 0
        const files = new Map()
        page.on('response', r => {
          const file = new URL(r.url()).pathname
          if (file.endsWith('.js') && !files.has(file)) files.set(file, r)
        })
        await page.goto('/timeline')
        await page.getByRole('button', { name: /Red Horizon.*Open/ }).click()
        await button(page, 'Attached plans').click()
        await button(page, 'Review route checklist').waitFor()
        await page.evaluate(frames)
        count = files.size
        async function chunk(phase) {
          const responses = [...files.values()].slice(count)
          count += responses.length
          const sizes = await Promise.all(responses.map(async r => gzipSync(await r.body()).length))
          log({ url, phase, gzip: sizes.reduce((n, size) => n + size, 0), files: sizes.length })
        }
        for (const row of rows) {
          row.route = await page.evaluate(() => {
            const find = name => [...document.querySelectorAll('.ap-review button')].find(el => el.textContent === name)
            return window.timed(() => find('Review route checklist').click(), () => find('Add 10 tasks')?.matches(':enabled'))
          })
          await button(page, 'Cancel').click()
          await button(page, 'Review route checklist').waitFor()
        }
        if (!i) await chunk('route')
        if (!i && url === candidate) {
          await button(page, 'Schedule releases').click()
          await button(page, 'Add 3 unscheduled releases').waitFor()
          await chunk('scheduler after route')
        }
        return rows
      }))
    }
  }
  for (const [url, rows] of results) report({ url }, rows)
}

async function measureEngine(tab, id, code) {
  await tab.addScriptTag({ content: code })
  return tab.evaluate(async ({ id, repeats }) => {
    const { campaigns } = window.AttachmentFixture.campaign
    const { calculateRelayPlan, deriveDeployment, installedPacks } = window.ReleaseEngine
    const data = await campaigns.load(id)
    if (data.status !== 'ok') throw Error(data.message)
    const { campaign } = data.value
    const samples = []
    const owner = campaign.missions[0]
    for (let i = 0; i <= repeats; i++) {
      const start = performance.now()
      const preview = await deriveDeployment(campaign, owner.id, installedPacks)
      const derive = performance.now() - start
      const begin = performance.now()
      for (let j = 0; j < 100; j++) {
        const check = calculateRelayPlan(preview.input)
        if (check.deployment.carrierPeriodS !== 4923.046383054265) throw Error('Unexpected carrier')
      }
      samples.push({ derive, engine100: performance.now() - begin })
    }
    const size = value => new TextEncoder().encode(JSON.stringify(value)).length
    return { samples, planBytes: size(owner.snapshot.plan), bytes: size(JSON.parse((await campaigns.export(id)).value)),
      total: campaign.missions.flatMap(m => m.events).length, count: owner.events.length }
  }, { id, repeats })
}

async function sample(page, run) {
  await button(page, 'Attached plans').click()
  await button(page, 'Schedule releases').waitFor()
  await page.evaluate(frames)
  const open = await page.evaluate(() => {
    const find = label => [...document.querySelectorAll('.ap-review button')].find(el => el.textContent === label)
    return window.timed(() => find('Schedule releases').click(), () => find('Add 3 unscheduled releases'))
  })
  await button(page, 'Set first release time').click()
  await field(page, 'Year').fill('1')
  await field(page, 'Day').fill('426')
  const result = await page.evaluate(async run => {
    const find = label => [...document.querySelectorAll('.ap-review button')].find(el => el.textContent === label)
    const row = () => document.querySelector('.release-row')
    const time = document.querySelector('.fields label:last-child input')
    const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set
    const change = value => {
      set.call(time, value)
      time.dispatchEvent(new Event('input', { bubbles: true }))
    }
    const first = () => document.querySelector('[aria-label="Add release 1"]')
    // On later passes a coincident saved release takes precedence over the
    // preparation contact. The antenna still participates in the analysis.
    const expected = run ? 'Direct overlap' : 'Preparation overlap'
    const anchor = await window.timed(() => change('05:50:00.5'), () =>
      row()?.textContent.includes(expected) && row().textContent.includes('05:50:00.5'))
    const conflict = await window.timed(() => change('05:48:00.5'), () =>
      row()?.textContent.includes('Direct overlap') && row().textContent.includes('Antenna check'))
    const toggle = await window.timed(() => first().click(), () => find('Add 2 releases') && !row().textContent.includes('Direct overlap'))
    first().click()
    change('05:50:00.5')
    return { anchor, conflict, toggle }
  }, run)
  await page.getByText(run ? 'Direct overlap' : 'Preparation overlap', { exact: true }).first().waitFor()
  if (run) await field(page, 'Allow possible duplicates').check()
  const finish = await page.evaluate(async () => {
    const find = label => [...document.querySelectorAll('.ap-review button')].find(el => el.textContent === label)
    window.transactionMs = undefined
    const receipt = await window.timed(() => find('Add 3 releases').click(), () => find('Done') &&
      document.querySelector('#release-heading')?.textContent === 'Releases saved')
    const back = await window.timed(() => find('View Agenda').click(), () => !document.querySelector('[role=dialog]')
      && document.querySelector('.queue [aria-pressed=true]')?.textContent.includes('Release 1'))
    return { receipt, transaction: window.transactionMs, back }
  })
  assert.ok(Number.isFinite(finish.transaction))
  return { open, anchor: result.anchor, conflict: result.conflict, toggle: result.toggle, ...finish }
}

async function timing() {
  const entry = process.cwd() + '/e2e/engine.browser.ts'
  const result = await build({
    configFile: false, logLevel: 'silent',
    plugins: [{
      name: 'engine-sample',
      resolveId: id => id === entry ? id : undefined,
      load: id => id === entry ? 'export { deriveDeployment } from "../src/releases/deployment.ts";' +
        'export { installedPacks } from "../src/campaign/system.ts"; export { calculateRelayPlan } from "../src/utils/relay.ts"' : undefined,
    }],
    build: { write: false, lib: { entry, name: 'ReleaseEngine', formats: ['iife'] } },
  })
  const code = (Array.isArray(result) ? result[0] : result).output.find(file => file.type === 'chunk').code
  for (const profile of ['ordinary', 'dense', 'custom', 'near']) {
    const rows = [], timings = []
    for (let i = 0; i < rounds; i++) {
      await fresh(candidate, async tab => {
        const data = await seedReleases(tab, { variant: profile === 'ordinary' ? undefined : profile })
        const records = await plannerRecords(tab)
        const { samples, ...sizes } = await measureEngine(tab, data.id, code)
        timings.push(samples)
        const page = await tab.context().newPage()
        await installClock(page)
        const writes = await countCampaignWrites(page)
        const files = []
        page.on('response', response => {
          if (new URL(response.url()).pathname.endsWith('.js')) files.push(response)
        })
        await page.goto('/timeline')
        await page.getByRole('button', { name: /Red Horizon.*Open/ }).click()
        await manual(page, '5')
        const cycles = []
        for (let run = 0; run <= repeats; run++) {
          cycles.push(await sample(page, run))
          assert.equal(await writes(), run + 1)
          const events = await tab.evaluate(async id => {
            const { campaigns } = window.AttachmentFixture.campaign
            const fresh = await campaigns.load(id)
            if (fresh.status === 'error') throw Error(fresh.message)
            return fresh.value.campaign.missions[0].events
          }, data.id)
          assert.equal(events.length, sizes.count + (run + 1) * 3)
          assert.deepEqual(events.slice(-3).map(e => e.utS), releaseUT)
          assert.equal(events.at(-3).title, releaseTitle(1))
        }
        assert.deepEqual(await plannerRecords(tab), records)
        if (!i) {
          const chunks = files.filter(r => /\/(?:Review|Choices|BatchDialog|releases|deployment)-/.test(new URL(r.url()).pathname))
          const gzip = await Promise.all(chunks.map(async r => [new URL(r.url()).pathname, gzipSync(await r.body()).length]))
          log({ profile, ...sizes, gzip })
        }
        rows.push(cycles)
      })
    }
    report({ profile }, timings)
    report({ profile }, rows)
  }
}

try {
  const start = performance.now()
  log({ chromium: browser.version(), base, candidate, rounds, repeats })
  if (selected('readers')) await readers()
  if (selected('layout')) await layout()
  if (selected('compare')) await compare()
  if (selected('timing')) await timing()
  assert.deepEqual(errors, [])
  log({ runnerSeconds: +((performance.now() - start) / 1000).toFixed(2) })
} finally { await browser.close() }
