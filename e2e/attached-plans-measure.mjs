// Node 24, loopback production builds only. Run from the repository root with
// CHROMIUM=/usr/bin/chromium node e2e/attached-plans-measure.mjs
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { gzipSync } from 'node:zlib'
import { chromium } from '@playwright/test'
import { returningPlayerState } from './fixtures/returningPlayer.ts'
import { seedAttached } from './fixtures/attachedPlans.ts'
import { button, field } from './fixtures/timeline.ts'

const baseline = 'http://127.0.0.1:4218'
const candidate = 'http://127.0.0.1:4219'
const profiles = ['ordinary', 'dense', 'custom', 'near']
const rounds = 5, repeats = 4
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM })
const errors = []
const log = record => console.log(JSON.stringify(record))

async function fresh(baseURL) {
  const context = await browser.newContext({ baseURL, storageState: returningPlayerState(baseURL), viewport: { width: 1440, height: 900 }, serviceWorkers: 'block' })
  context.setDefaultTimeout(10000)
  context.on('weberror', err => errors.push(err.error().message))
  await context.route('**/*', route => {
    const url = new URL(route.request().url())
    if (url.origin === baseURL) return route.continue()
    errors.push('Unexpected request outside the local build')
    return route.abort()
  })
  return context
}

// Keep the fixture bundle in a separate blank tab. The measured tabs run only the built app.
async function prepare(tab, profile) {
  const dense = profile === 'dense' || profile === 'near'
  const data = await seedAttached(tab, { size: dense ? 2000 : 18, full: dense, attached: 'mission' })
  return tab.evaluate(async ({ data, profile }) => {
    const { state, plans, storage, campaign: { campaigns, backupLimits }, stock: { stockPack } } = window.AttachmentFixture
    const bytes = x => new TextEncoder().encode(JSON.stringify(x)).length
    const backup = (campaign = data) => ({ kind: 'ksp-deltav-campaign', version: 1, campaign })
    function value(result) {
      if (!['ok', 'valid'].includes(result.status)) throw Error(JSON.stringify(result))
      return result.value
    }
    value(await campaigns.delete(value(await campaigns.load(data.id))))
    const db = await storage.openWorkingPlanDatabase(indexedDB)
    const working = await db.read()
    const source = value(await plans.validatePlanningSnapshot(working.value.draft))
    let custom
    if (profile === 'custom') {
      custom = { ...structuredClone(stockPack), id: 'atlas', name: 'Duna Atlas' }
      // Pad only permitted assumption text. Leave room for all three planning sections.
      let missing = 510000 - bytes(custom)
      for (const edge of custom.maneuvers) {
        while (edge.assumptions.length < 30 && missing > 0) {
          edge.assumptions.push('a'.repeat(1000))
          missing -= 1003
        }
      }
      localStorage.setItem('ksp-deltav:custom-packs:v1', JSON.stringify({ version: 1, packs: [custom] }))
      const empty = value(await campaigns.create(data.name, custom.id))
      data.system = empty.campaign.system
      value(await campaigns.delete(empty))
      const { packId, atmosphericPlan } = state.defaultMission(custom, false)
      Object.assign(source.mission, { packId, atmosphericPlan })
      source.relay.profiles.get(source.relay.bodyId).edited = true
      const draft = value(await plans.captureWorkingDraft(source, custom))
      if ((await db.write(working, draft)).status !== 'saved') throw Error('Custom working draft failed')
    }
    db.close()
    // 5% → 10% reserve, add Network, retain Signals. Exercise real v1 import and validation.
    const expected = value(await plans.capturePortablePlan(source, custom))
    const prior = value(await plans.capturePortablePlan({
      ...source, mission: { ...source.mission, redundancy: 5 },
    }, custom, ['mission', 'signals']))
    const owner = data.missions[0]
    owner.snapshot.plan = prior
    data.updatedAt = Date.now()
    const events = data.missions.flatMap(m => m.events)
    if (profile === 'near') {
      let pad = backupLimits.bytes - bytes(backup()) - 4096
      for (const event of events) {
        const length = Math.min(4096 - event.notes.length, pad)
        event.notes += 'x'.repeat(length)
        pad -= length
      }
      if (pad) throw Error('Near-capacity fixture too small')
    }
    const review = value(await campaigns.inspect(JSON.stringify(backup())))
    let before = value(await review.commit())
    const sizes = {
      missions: data.missions.length, events: events.length, used: data.missions.filter(m => m.snapshot).length,
      before: bytes(backup()), plan: bytes(expected), after: bytes(backup()) - bytes(prior) + bytes(expected),
    }
    // Read through a separate connection after each receipt. Reset the one plan outside timings.
    window.verify = async reset => {
      const after = value(await campaigns.load(data.id))
      const mission = after.campaign.missions[0]
      const snapshot = mission.snapshot
      if (before.token === after.token || before.campaign.missions[0].snapshot.revision === snapshot.revision ||
        snapshot.id !== owner.snapshot.id || JSON.stringify(snapshot.plan) !== JSON.stringify(expected) ||
        bytes(backup(after.campaign)) !== sizes.after) {
        throw Error('Unexpected durable update')
      }
      if (reset) before = value(await campaigns.update(after, {
        type: 'replace-snapshot', missionId: mission.id, missionRevision: mission.revision,
        snapshotId: snapshot.id, snapshotRevision: snapshot.revision, plan: prior,
      }))
    }
    return sizes
  }, { data, profile })
}

async function cycle(page) {
  // Time synthetic DOM actions to the first animation frame with the expected controls.
  return page.evaluate(async () => {
    const result = {}
    const find = name => [...document.querySelectorAll('button')].find(el => el.textContent.trim() === name)
    const field = name => document.querySelector('.ap-review [aria-label="' + name + '"]')
    function choose(name) {
      const el = field(name)
      el.selectedIndex = 1
      el.dispatchEvent(new Event('change', { bubbles: true }))
    }
    async function time(step, act, ready) {
      await new Promise(resolve => requestAnimationFrame(resolve))
      const start = performance.now()
      act()
      do {
        await new Promise(resolve => requestAnimationFrame(resolve))
        if (performance.now() - start > 10000) throw Error(step + ': ' + document.querySelector('[role=dialog]')?.innerText)
      } while (!ready())
      result[step] = performance.now() - start
    }
    const entry = find('Add to Timeline')
    const valid = () => find('Update plan')?.matches(':enabled') && document.querySelector('.ap-good')
    await time('open', () => entry.click(), () =>
      field('Campaign')?.options.length === 2 && field('Plan source')?.options.length === 3)
    await time('load', () => choose('Campaign'), () => field('Mission')?.options.length > 1)
    await time('review', () => choose('Mission'), valid)
    await time('toggle', () => field('Network & Deployment').click(), () => valid() &&
      field('Network & Deployment').closest('label').querySelector('strong')?.textContent === 'Add')
    await time('receipt', () => find('Update plan').click(), () =>
      find('Stay here') && document.querySelector('#ap-heading')?.textContent === 'Plan saved')
    await time('return', () => find('Stay here').click(), () =>
      !document.querySelector('.ap-review') && document.activeElement === entry)
    result.readySum = result.open + result.load + result.review
    return result
  })
}

function summary(rows) {
  const stats = Object.keys(rows[0]).map(key => {
    const values = rows.map(r => r[key]).sort((a, b) => a - b)
    const n = values.length
    const median = (values[Math.floor((n - 1) / 2)] + values[Math.floor(n / 2)]) / 2
    return [key, { median: +median.toFixed(1), p95: +values[Math.ceil(.95 * n) - 1].toFixed(1) }]
  })
  return { n: rows.length, ...Object.fromEntries(stats) }
}

async function download(page) {
  await page.locator('.tl .campaign').click()
  page.once('dialog', d => d.accept())
  const pending = page.waitForEvent('download')
  await button(page, 'Export backup').click()
  return readFile(await (await pending).path())
}

async function measure(profile) {
  const cold = [], warm = []
  let exported
  for (let round = 0; round < rounds; round++) {
    const context = await fresh(candidate)
    try {
      const tab = await context.newPage()
      const sizes = await prepare(tab, profile)
      const page = await context.newPage()
      await page.goto('/')
      await button(page, 'Show breakdown').click()
      await button(page, 'Add to Timeline').waitFor()
      await page.evaluate(() => document.fonts.ready)
      for (let i = 0; i <= repeats; i++) {
        const sample = await cycle(page)
        await tab.evaluate(reset => window.verify(reset), i < repeats)
        const phase = i ? 'warm' : 'cold'
        log({ profile, round, phase, sample, ...(!i && { sizes }) })
        if (i) warm.push(sample)
        else cold.push(sample)
      }
      if (profile === 'ordinary' && !round) {
        await page.goto('/timeline')
        await page.locator('.library .entry button').first().click()
        exported = await download(page)
        assert.equal(exported.length, sizes.after)
      }
    } finally { await context.close() }
  }
  log({ profile, cold: summary(cold), warm: summary(warm) })
  return exported
}

async function roundtrip(baseURL, buffer) {
  const context = await fresh(baseURL)
  try {
    const page = await context.newPage()
    await page.goto('/timeline')
    await button(page, 'Restore backup').click()
    await page.locator('input[type=file]').setInputFiles({ name: 'campaign.json', mimeType: 'application/json', buffer })
    await button(page, 'Confirm restore').click()
    const restored = await download(page)
    assert.deepEqual(restored, buffer)
    log({ baseURL, restoredBytes: restored.length })
    if (baseURL === baseline) {
      // Force the old build to perform a real edit and serialize the association again.
      await button(page, 'Close dialog').click()
      await page.locator('.tl .campaign').click()
      await button(page, 'Rename campaign').click()
      await field(page, 'Campaign name').fill('Red Horizon II')
      await button(page, 'Save').click()
      await page.locator('.editor').waitFor({ state: 'hidden' })
      const edited = await download(page)
      assert.equal(JSON.parse(edited).campaign.name, 'Red Horizon II')
      assert.deepEqual(JSON.parse(edited).campaign.missions, JSON.parse(buffer).campaign.missions)
      return edited
    }
  } finally { await context.close() }
}

async function initial(baseURL) {
  const context = await fresh(baseURL)
  try {
    const page = await context.newPage()
    const requests = []
    page.on('response', r => {
      if (r.request().resourceType() === 'script') requests.push(r)
    })
    await page.goto('/', { waitUntil: 'networkidle' })
    await page.locator('[data-node-id]').first().waitFor({ state: 'attached' })
    const scripts = await Promise.all(requests.map(async response => {
      assert.equal(response.status(), 200)
      const body = await response.body()
      return { file: new URL(response.url()).pathname, bytes: body.length, gzip: gzipSync(body).length }
    }))
    log({ baseURL, scripts, totalGzip: scripts.reduce((sum, s) => sum + s.gzip, 0) })
  } finally { await context.close() }
}

try {
  const start = performance.now()
  log({ version: browser.version(), baseline, candidate, rounds, repeats })
  await initial(baseline)
  await initial(candidate)
  for (const profile of profiles) {
    const bytes = await measure(profile)
    if (bytes) await roundtrip(candidate, await roundtrip(baseline, bytes))
  }
  assert.deepEqual(errors, [])
  log({ runnerSeconds: +((performance.now() - start) / 1000).toFixed(2) })
} finally { await browser.close() }
