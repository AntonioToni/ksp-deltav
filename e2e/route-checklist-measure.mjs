// Node 24, loopback production build. Run from the repository root:
// CHROMIUM=/usr/bin/chromium node e2e/route-checklist-measure.mjs 4219
import assert from 'node:assert/strict'
import { chromium } from '@playwright/test'
import { countCampaignWrites, plannerRecords, revisedPlan, seedRouteChecklist } from './fixtures/routeChecklist.ts'
import { button, field } from './fixtures/timeline.ts'

const port = process.argv[2] ?? '4219'
assert.match(port, /^\d{1,5}$/)
const baseURL = new URL('http://127.0.0.1:' + port).origin
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM ?? '/usr/bin/chromium' })
const rounds = 5, repeats = 4
const log = record => console.log(JSON.stringify(record))
const errors = []

// Only this separate blank tab has access to the fixture bundle. Verify the
// actual saved campaigns via new connections, outside the interaction clocks.
async function prepare(tab, profile) {
  const dense = profile === 'dense' || profile === 'near'
  const { id } = await seedRouteChecklist(tab, {
    attached: true, events: dense ? undefined : 1, variant: profile === 'ordinary' ? undefined : profile,
  })
  return tab.evaluate(async id => {
    const { campaigns } = window.AttachmentFixture.campaign
    const bytes = text => new TextEncoder().encode(text).length
    function value(result) {
      if (result.status !== 'ok') throw Error(result.message)
      return result.value
    }
    const original = value(await campaigns.export(id))
    let previous = value(await campaigns.load(id))
    const first = previous.campaign.missions[0]
    const paired = first.events[0]
    window.verify = async checklist => {
      const current = value(await campaigns.load(id))
      const owner = current.campaign.missions[0]
      const prior = previous.campaign.missions[0]
      const same = (a, b) => JSON.stringify(a) === JSON.stringify(b)
      if (previous.token === current.token || previous.campaign.revision === current.campaign.revision ||
        prior.revision === owner.revision || !same(previous.campaign.missions.slice(1), current.campaign.missions.slice(1))) {
        throw Error('Expected one new generation and untouched sibling missions')
      }
      if (checklist) {
        const [updated, added, ...rest] = owner.events
        if (!same(prior.snapshot, owner.snapshot) || !same(rest, first.events.slice(1)) ||
          updated.revision === paired.revision ||
          !same(updated, { ...paired, revision: updated.revision, provenance: updated.provenance }) ||
          !updated.provenance.text.includes('860 m/s') || !added.provenance.text.includes('280 m/s') ||
          'utS' in added || 'durationS' in added || added.notes || added.status !== 'planned') {
          throw Error('Expected exactly one source update and one unscheduled insertion')
        }
      } else if (owner.snapshot.id !== prior.snapshot.id || owner.snapshot.revision === prior.snapshot.revision ||
        owner.snapshot.plan.inputs.mission.waypointIds.length !== 2 || !same(owner.events, prior.events)) {
        throw Error('Expected the revised route and unchanged events')
      }
      previous = current
      return bytes(value(await campaigns.export(id)))
    }
    window.resetFixture = async () => {
      value(await campaigns.delete(previous))
      const review = value(await campaigns.inspect(original))
      previous = value(await review.commit())
      if (value(await campaigns.export(id)) !== original) throw Error('Fixture reset failed')
    }
    return {
      eventId: paired.id, count: first.events.length,
      total: previous.campaign.missions.reduce((n, m) => n + m.events.length, 0),
      planBytes: bytes(JSON.stringify(first.snapshot.plan)), originalBytes: bytes(original),
    }
  }, id)
}

async function interact(page, { count, eventId }, changed) {
  return page.evaluate(async ({ count, eventId, changed }) => {
    const times = {}
    const dialog = () => document.querySelector('.ap-review')
    const find = name => [...document.querySelectorAll('.ap-review button')].find(el => el.textContent.trim() === name)
    const field = name => dialog()?.querySelector('[aria-label="' + name + '"]')
    const picker = () => field('Existing event for task 1')
    const confirm = () => find('Apply 2 changes')
    const frame = () => new Promise(resolve => requestAnimationFrame(resolve))
    // Synthetic actions. Stop at the first animation frame with the expected controls.
    async function time(step, act, ready) {
      await frame()
      const start = performance.now()
      act()
      do {
        await frame()
        if (performance.now() - start > 10000) throw Error(step + ': ' + dialog()?.innerText.slice(0, 500))
      } while (!ready())
      times[step] = performance.now() - start
    }
    await time(changed ? 'changedOpen' : 'open', () => find('Review route checklist').click(), () =>
      document.querySelectorAll('.rc-step').length === (changed ? 9 : 10) && find('Add 0 tasks')?.disabled &&
      !field('Add task 2')?.disabled && (!changed || dialog().textContent.includes('Route changed')))
    if (!changed) {
      await time('select', () => field('Add task 2').click(), () =>
        field('Add task 2').checked && field('Allow possible duplicates') && find('Add 1 task')?.disabled)
    }
    await time(changed ? 'changedPicker' : 'picker', () => field('Compare task 1').click(), () =>
      picker()?.options.length === count + (changed ? 2 : 1))
    if (changed) {
      if (picker().value || !picker().querySelector('optgroup[label^="Possible matches"]')) throw Error('Expected hints only')
      return times
    }
    await time('pair', () => {
      picker().value = eventId
      picker().dispatchEvent(new Event('change', { bubbles: true }))
    }, () => picker().value === eventId && field('Update source for task 1') && field('Add task 1').disabled)
    await time('source', () => field('Update source for task 1').click(), () => confirm()?.disabled)
    await time('consent', () => field('Allow possible duplicates').click(), () => confirm()?.matches(':enabled'))
    await time('receipt', () => confirm().click(), () =>
      document.querySelector('#rc-heading')?.textContent === 'Checklist saved' && find('Done'))
    await time('return', () => find('Done').click(), () =>
      !document.querySelector('[role=dialog]') && document.activeElement.matches('.attached-entry'))
    return times
  }, { count, eventId, changed })
}

async function sample(page, tab, data, writes, index) {
  await page.getByRole('button', { name: /Red Horizon.*Open/ }).click()
  await button(page, 'Attached plans').click()
  await button(page, 'Review route checklist').waitFor()
  await page.evaluate(() => document.fonts.ready)
  const initial = await interact(page, data, false)
  const savedBytes = await tab.evaluate(() => window.verify(true))
  assert.equal(await writes(), 2 * index + 1)

  // A separate 19B write. Opening the changed comparison must never apply it.
  await button(page, 'Attached plans').click()
  await button(page, 'Update plan').click()
  await field(page, 'Plan source').selectOption({ label: revisedPlan })
  await field(page, 'Mission route').check()
  await button(page, 'Update plan').click()
  await button(page, 'Review route checklist').waitFor()
  const changed = await interact(page, data, true)
  await page.keyboard.press('Escape')
  await page.getByRole('dialog').waitFor({ state: 'hidden' })
  const revisedBytes = await tab.evaluate(() => window.verify(false))
  assert.equal(await writes(), 2 * index + 2)
  await page.locator('.tl .campaign').click()
  await button(page, 'All campaigns').click()
  await page.locator('.library').waitFor()
  return { times: { ...initial, ...changed }, savedBytes, revisedBytes }
}

function summary(rows) {
  const n = rows.length
  return { n, ...Object.fromEntries(Object.keys(rows[0]).map(key => {
    const values = rows.map(r => r[key]).sort((a, b) => a - b)
    const median = (values[Math.floor((n - 1) / 2)] + values[Math.floor(n / 2)]) / 2
    return [key, { median: +median.toFixed(2), p95: +values[Math.ceil(.95 * n) - 1].toFixed(2) }]
  })) }
}

async function measure(profile) {
  const cold = [], warm = []
  for (let round = 0; round < rounds; round++) {
    const context = await browser.newContext({ baseURL, viewport: { width: 1440, height: 900 }, serviceWorkers: 'block' })
    try {
      context.setDefaultTimeout(10000)
      context.on('weberror', err => errors.push(err.error().message))
      context.on('console', m => { if (m.type() === 'error') errors.push(m.text()) })
      await context.route('**/*', route => {
        if (new URL(route.request().url()).origin === baseURL) return route.continue()
        errors.push('Unexpected request outside the local build')
        return route.abort()
      })
      const tab = await context.newPage()
      const data = await prepare(tab, profile)
      const records = await plannerRecords(tab)
      const page = await context.newPage()
      const writes = await countCampaignWrites(page)
      await page.goto('/timeline')
      const { count, total, originalBytes, planBytes } = data
      log({ profile, round, count, total, originalBytes, planBytes })
      for (let i = 0; i <= repeats; i++) {
        if (i) await tab.evaluate(() => window.resetFixture())
        const result = await sample(page, tab, data, writes, i)
        log({ profile, round, phase: i ? 'warm' : 'cold', ...result })
        if (i) warm.push(result.times)
        else cold.push(result.times)
      }
      assert.deepEqual(await plannerRecords(tab), records)
    } finally { await context.close() }
  }
  log({ profile, cold: summary(cold), warm: summary(warm) })
}

try {
  const start = performance.now()
  log({ baseURL, version: browser.version(), rounds, repeats })
  for (const profile of ['ordinary', 'dense', 'custom', 'near']) await measure(profile)
  assert.deepEqual(errors, [])
  log({ runnerSeconds: +((performance.now() - start) / 1000).toFixed(2) })
} finally { await browser.close() }
