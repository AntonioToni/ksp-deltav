// Node 24, two local production builds. Optional groups after the two ports:
// node e2e/route-checklist-readers.mjs 4218 4219 readers timeline derive
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { gzipSync } from 'node:zlib'
import { chromium, expect } from '@playwright/test'
import { returningPlayerState } from './fixtures/returningPlayer.ts'
import { build } from 'vite'
import { readAttached } from './fixtures/attachedPlans.ts'
import { openRouteReview, revisedPlan, seedRouteChecklist } from './fixtures/routeChecklist.ts'
import { button, career, field, manual, restore } from './fixtures/timeline.ts'

const [oldPort = '4218', newPort = '4219', ...groups] = process.argv.slice(2)
const selected = key => !groups.length || groups.includes(key)
assert.ok(groups.every(g => ['readers', 'timeline', 'derive'].includes(g)))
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

async function fresh(baseURL, run, width = 1280, height = 720) {
  const page = await browser.newPage({ baseURL, storageState: returningPlayerState(baseURL), viewport: { width, height }, hasTouch: width < 900, serviceWorkers: 'block' })
  page.on('pageerror', err => errors.push(err.message))
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()) })
  await page.context().route('**/*', route => {
    if (new URL(route.request().url()).origin === baseURL) return route.continue()
    errors.push('Unexpected request outside the local build')
    return route.abort()
  })
  try { return await run(page) }
  finally { await page.context().close() }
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

async function roundtrip(bytes, stage) {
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
  log({ stage, candidateToBaseBytes: bytes.length, baseToCandidateBytes: edited.length, exact: true })
}

async function importAndCompare(page, buffer) {
  await page.goto('/timeline')
  await button(page, 'Restore backup').click()
  await page.locator('input[type=file]').setInputFiles({ name: 'campaign.json', mimeType: 'application/json', buffer })
  await button(page, 'Confirm restore').click()
  assert.deepEqual(await download(page), buffer)
}

async function readers() {
  const [generated, regenerated] = await fresh(candidate, async page => {
    const { id } = await seedRouteChecklist(page, { attached: true })
    // A precise, player-authored sibling event must also survive both readers.
    await page.evaluate(async id => {
      const { campaigns } = window.AttachmentFixture.campaign
      const loaded = await campaigns.load(id)
      if (loaded.status !== 'ok') throw Error(loaded.message)
      const owner = loaded.value.campaign.missions[1]
      const saved = await campaigns.update(loaded.value, {
        type: 'add-event', missionId: owner.id, missionRevision: owner.revision,
        event: { title: 'Milestone', notes: 'Réserve 🚀 · fuel check', utS: .125, durationS: 0 },
      })
      if (saved.status !== 'ok') throw Error(saved.message)
    }, id)
    const before = (await readAttached(page, id)).campaign
    await openRouteReview(page)
    await button(page, 'Add 10 tasks').click()
    await button(page, 'View Checklist').click()
    const first = await download(page)
    const saved = JSON.parse(first).campaign
    assert.deepEqual(saved.missions[0].snapshot, before.missions[0].snapshot)
    assert.deepEqual(saved.missions.slice(1), before.missions.slice(1))
    const events = saved.missions[0].events
    assert.equal(events.length, 10)
    assert.ok(events.every(e => !('utS' in e || 'durationS' in e) && e.provenance.kind === 'source'))

    await button(page, 'Attached plans').click()
    await button(page, 'Update plan').click()
    await field(page, 'Plan source').selectOption({ label: revisedPlan })
    await field(page, 'Mission route').check()
    await button(page, 'Update plan').click()
    await button(page, 'Review route checklist').click()
    const updated = (await readAttached(page, id)).campaign
    assert.deepEqual(updated.missions[0].events, events)
    await button(page, 'Compare task 9').click()
    await field(page, 'Existing event for task 9').selectOption(events[9].id)
    await field(page, 'Update source for task 9').check()
    await button(page, 'Apply 1 change').click()
    await button(page, 'View Checklist').click()
    const second = await download(page)
    const revised = JSON.parse(second).campaign
    const rows = revised.missions[0].events
    assert.deepEqual(revised.missions[0].snapshot, updated.missions[0].snapshot)
    assert.deepEqual(revised.missions.slice(1), before.missions.slice(1))
    assert.deepEqual(rows.slice(0, 9), events.slice(0, 9))
    assert.equal(rows.length, 10)
    assert.deepEqual(rows[9], { ...events[9], revision: rows[9].revision, provenance: rows[9].provenance })
    assert.notEqual(rows[9].revision, events[9].revision)
    assert.match(rows[9].provenance.text, /Ideal capture.*Reference 360 m\/s/)
    return [first, second]
  })
  await roundtrip(generated, 'generated')
  await roundtrip(regenerated, 'regenerated')
}


async function derive() {
  // A production Vite build of the exact exports, never injected into the app.
  // Import, validation of fixture backups and browser startup are outside the clock.
  const entry = process.cwd() + '/e2e/derive.browser.ts'
  const result = await build({
    configFile: false, logLevel: 'silent',
    plugins: [{
      name: 'route-sample',
      resolveId: id => id === entry ? id : undefined,
      load: id => id === entry
        ? 'export { deriveRoute } from "../src/checklist/route.ts"; export { installedPacks } from "../src/campaign/system.ts"'
        : undefined,
    }],
    build: { write: false, lib: { entry, name: 'RouteSample', formats: ['iife'] } },
  })
  const code = (Array.isArray(result) ? result[0] : result).output.find(file => file.type === 'chunk').code
  for (const profile of ['ordinary', 'dense', 'custom', 'near']) {
    const rows = []
    for (let i = 0; i < rounds; i++) {
      rows.push(await fresh(candidate, async page => {
        const { id } = await seedRouteChecklist(page, { attached: true, variant: profile === 'ordinary' ? undefined : profile })
        await page.addScriptTag({ content: code })
        const { samples, sizes } = await page.evaluate(async ({ id, repeats }) => {
          const { deriveRoute, installedPacks } = window.RouteSample
          const { campaigns } = window.AttachmentFixture.campaign
          const loaded = await campaigns.load(id)
          if (loaded.status !== 'ok') throw Error(loaded.message)
          const { campaign } = loaded.value
          const target = campaign.missions[0]
          const samples = []
          let expected
          for (let run = 0; run <= repeats; run++) {
            const start = performance.now()
            const route = await deriveRoute(campaign, target.id, installedPacks)
            samples.push({ deriveMs: performance.now() - start })
            expected ??= route.signature
            if (route.signature !== expected || route.tasks.length !== 10 || route.budget.baseDeltaV !== 4610) {
              throw Error('Unexpected route')
            }
          }
          const text = await campaigns.export(id)
          if (text.status !== 'ok') throw Error(text.message)
          const bytes = s => new TextEncoder().encode(s).length
          return { samples, sizes: {
            events: campaign.missions.flatMap(m => m.events).length, receiver: target.events.length,
            bytes: bytes(text.value), planBytes: bytes(JSON.stringify(target.snapshot.plan)),
          } }
        }, { id, repeats })
        if (!i) log({ profile, sizes })
        return samples
      }))
    }
    report({ profile }, rows)
  }
}

// Record each JS response once per fresh context, including module preloads.
// Recompress each file separately for comparable totals on local static servers.
async function bundle(url, data) {
  await fresh(url, async page => {
    const scripts = new Map()
    page.on('response', r => {
      const file = new URL(r.url()).pathname
      if (file.endsWith('.js') && !scripts.has(file)) scripts.set(file, r)
    })
    let start = 0
    async function record(phase) {
      await page.evaluate(frames)
      const pending = [...scripts.entries()].slice(start)
      start += pending.length
      const files = await Promise.all(pending.map(async ([file, response]) => {
        assert.equal(response.status(), 200)
        const body = await response.body()
        return { file, bytes: body.length, gzip: gzipSync(body).length }
      }))
      log({ url, phase, files, gzip: files.reduce((total, f) => total + f.gzip, 0) })
    }
    await page.goto('/')
    await page.locator('[data-node-id]').first().waitFor({ state: 'attached' })
    await record('mission')
    await page.getByRole('navigation', { name: 'Workspaces' }).getByRole('link', { name: 'Timeline' }).click()
    await restore(page, data)
    await button(page, 'Attached plans').waitFor()
    await record('timeline')
    await button(page, 'Attached plans').click()
    await button(page, 'Update plan').waitFor()
    await record('plans')
    if (url === candidate) {
      await button(page, 'Review route checklist').click()
      await expect(button(page, 'Add 10 tasks')).toBeEnabled()
      await record('checklist')
    }
  })
}

async function controls(url, data, phone = false) {
  return fresh(url, async page => {
    await page.goto('/timeline')
    await restore(page, data)
    await manual(page)
    await page.locator('.cue').waitFor()
    await page.evaluate(frames)
    const result = await page.evaluate(async ({ phone, repeats, id }) => {
      const $ = sel => document.querySelector(sel)
      const rect = sel => $(sel).getBoundingClientRect()
      const queue = $('.queue')
      const top = Math.max(queue.getBoundingClientRect().top, $('.section-title') ? rect('.section-title').bottom : 0)
      const bottom = Math.min(queue.getBoundingClientRect().bottom, rect('.body').bottom)
      const rows = [...queue.querySelectorAll('.event')].filter(row => {
        const box = row.getBoundingClientRect()
        return box.height > 0 && box.top >= top - .1 && box.bottom <= bottom + .1
      }).length
      const ruler = $('.ruler .track')?.getBoundingClientRect()
      const plot = ruler ? [ruler.width, rect('.lane-scroll').bottom - ruler.bottom] : null
      const samples = []
      const frame = () => new Promise(resolve => requestAnimationFrame(resolve))
      // Synthetic click to two animation frames, with explicit outcome verification.
      async function sample(selector, ready) {
        const element = $(selector)
        await frame()
        const start = performance.now()
        element.click()
        await frame()
        await frame()
        const elapsed = performance.now() - start
        if (!ready()) throw Error('Unexpected Timeline result for ' + selector)
        return elapsed
      }
      if (!phone) for (let i = 0; i <= repeats; i++) {
        const select = await sample('[data-marker="' + id + '"]', () => $('.detail h2')?.textContent === 'Course correction')
        const close = await sample('[aria-label="Close event details"]', () => !$('.detail h2'))
        const agenda = await sample('[data-mode=Agenda]', () => $('.priority .queue') && $('[data-mode=Agenda][aria-pressed=true]'))
        const timeline = await sample('[data-mode=Timeline]', () => $('.wide-chart .gantt') && $('[data-mode=Timeline][aria-pressed=true]'))
        samples.push({ select, close, agenda, timeline })
      }
      return { rows, plot, samples }
    }, { phone, repeats, id: data.missions[0].events[1].id })
    const after = await readAttached(page, data.id)
    assert.deepEqual(after.campaign, data)
    return result
  }, phone ? 390 : 1280, phone ? 844 : 720)
}

async function timeline() {
  const ordinary = career()
  const plan = await fresh(candidate, page => seedRouteChecklist(page, { attached: true }))
  for (const url of [base, candidate]) {
    await bundle(url, plan)
    const { rows } = await controls(url, ordinary, true)
    log({ url, width: 390, height: 844, rows })
    assert.equal(rows, 6)
  }
  for (const data of [ordinary, career(2000)]) {
    const events = data.missions.flatMap(m => m.events).length
    const results = new Map([[base, []], [candidate, []]])
    for (let i = 0; i < rounds; i++) {
      for (const url of i % 2 ? [candidate, base] : [base, candidate]) {
        const { samples, plot } = await controls(url, data)
        if (!i) log({ url, events, width: 1280, height: 720, plot })
        if (data === ordinary) assert.deepEqual(plot.map(Math.round), [1024, 270])
        results.get(url).push(samples)
      }
    }
    for (const [url, rows] of results) report({ url, events }, rows)
  }
}

try {
  const start = performance.now()
  log({ chromium: browser.version(), base, candidate, rounds, repeats })
  if (selected('readers')) await readers()
  if (selected('timeline')) await timeline()
  if (selected('derive')) await derive()
  assert.deepEqual(errors, [])
  log({ runnerSeconds: +((performance.now() - start) / 1000).toFixed(2) })
} finally { await browser.close() }
