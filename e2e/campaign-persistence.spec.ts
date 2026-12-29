import { readFileSync } from 'node:fs'
import { expect, test, type Page } from '@playwright/test'
import type { LoadedCampaign } from '../src/campaign'
import { buildCampaignFixture } from './fixtures/campaignBundle'
import type {} from './fixtures/campaignHarness'
import { accessWorkingRecord } from './fixtures/workingRecords'

const example = readFileSync('docs/examples/campaign.json', 'utf8')
const custom = JSON.parse(readFileSync('docs/examples/custom-pack.json', 'utf8'))
const frozen = JSON.parse(readFileSync('src/planning/fixtures/v1.3.0.json', 'utf8'))
const name = 'ksp-deltav:campaigns'
let bundle: string

async function fixture(page: Page, preview = false) {
  bundle ??= await buildCampaignFixture()
  await page.route('**/__campaign-fixture', route => route.fulfill({ contentType: 'text/html', body: '<!doctype html>' }))
  await page.goto('/__campaign-fixture')
  await page.addScriptTag({ content: preview ? await buildCampaignFixture('17') : bundle })
}

const load = (page: Page, id: string) => page.evaluate(async key => {
  const { ok, campaigns } = window.campaignFixture
  return ok(await campaigns.load(key))
}, id)

const rename = (page: Page, entry: LoadedCampaign, name: string) => page.evaluate(({ entry, name }) =>
  window.campaignFixture.campaigns.update(entry, { type: 'rename', name }), { entry, name })

test('round-trips two same-name campaigns, independent plan copies and Earth UT in a clean profile', async ({ page, browser, baseURL }) => {
  await fixture(page)
  const backups = await page.evaluate(async () => {
    const { campaigns, ok, seed, backup, target } = window.campaignFixture
    const a = await seed()
    const b = await seed(false)
    const rss = ok(await campaigns.create('Archive', 'rss'))
    const visit = ok(await campaigns.update(rss, { type: 'add-mission', title: 'Pre-epoch' }))
    const timed = ok(await campaigns.update(visit, {
      type: 'add-event', ...target(visit), event: { title: 'Launch', utS: -0.5, durationS: 1.25 },
    }))
    return [a, b, await backup(timed.campaign.id)]
  })
  const originals = backups.map(text => JSON.parse(text).campaign)
  const [a, b, rss] = originals
  expect(a.name).toBe(b.name)
  expect(a.id).not.toBe(b.id)
  expect(a.system).toEqual(b.system)
  const [crew, trip] = [a.missions[0], b.missions[0]]
  expect(crew.events).toMatchObject([
    { title: 'Visit Mun', utS: 322.25, durationS: 0.125, provenance: { text: 'Rotation notes' } },
    { title: 'Visit Mun', utS: 0, durationS: 0, notes: '', intervention: false },
  ])
  expect(crew.events[0].id).not.toBe(crew.events[1].id)
  expect(trip.events[0]).not.toHaveProperty('utS')
  expect(trip).not.toHaveProperty('span')
  expect(crew.snapshot.id).not.toBe(trip.snapshot.id)
  expect(crew.snapshot.plan.sections).toEqual(['mission'])
  expect(trip.snapshot.plan.inputs.mission.endId).toBe('stock:duna:surface')
  expect(rss.system.calendar).toBe('earth')
  expect(rss.missions[0].events[0].utS).toBe(-0.5)

  const clean = await browser.newContext({ baseURL })
  try {
    const restore = await clean.newPage()
    await fixture(restore)
    expect(await restore.evaluate(async docs => {
      const { campaigns, ok } = window.campaignFixture
      const before = ok(await campaigns.list())
      for (const text of docs) {
        const review = ok(await campaigns.inspect(text))
        review.summary.name = 'Edited preview'
        ok(await review.commit())
      }
      return [before.length, ok(await campaigns.list()).length]
    }, backups)).toEqual([0, 3])
    await restore.close()
    const reopened = await clean.newPage()
    await fixture(reopened)
    for (const original of originals) expect((await load(reopened, original.id)).campaign).toEqual(original)
    const replacement = await reopened.evaluate(async ({ id, plan }) => {
      const { campaigns, ok, target } = window.campaignFixture
      const prior = ok(await campaigns.load(id))
      const snapshot = prior.campaign.missions[0]!.snapshot!
      const command = {
        type: 'replace-snapshot' as const, ...target(prior), snapshotId: snapshot.id, snapshotRevision: snapshot.revision, plan,
      }
      const replaced = ok(await campaigns.update(prior, command))
      const stale = await campaigns.update(replaced, { ...command, ...target(replaced) })
      return { snapshot: replaced.campaign.missions[0]!.snapshot!, stale }
    }, { id: a.id, plan: trip.snapshot.plan })
    expect(replacement.snapshot.id).toBe(crew.snapshot.id)
    expect(replacement.snapshot.revision).not.toBe(crew.snapshot.revision)
    expect(replacement.stale).toMatchObject({ code: 'conflict' })
    expect((await load(reopened, b.id)).campaign).toEqual(b)
  } finally { await clean.close() }
})

test('same-origin tabs arbitrate racing edits, stale children and delete/recreate without notifications', async ({ page, context }) => {
  const other = await context.newPage()
  for (const tab of [page, other]) {
    await fixture(tab)
    await tab.evaluate(() => Object.defineProperty(window, 'BroadcastChannel', { value: undefined }))
  }
  const id = await page.evaluate(async () => JSON.parse(await window.campaignFixture.seed()).campaign.id)
  const a = await load(page, id)
  const b = await load(other, id)
  expect(b).toEqual(a)
  const results = await Promise.all([rename(page, a, 'First'), rename(other, b, 'Second')])
  expect(results.filter(result => result.status === 'ok')).toHaveLength(1)
  expect(results.filter(result => result.status === 'error')).toMatchObject([{ code: 'conflict' }])
  const latest = await load(other, id)
  expect(latest.campaign.name).toBe(results[0]!.status === 'ok' ? 'First' : 'Second')
  const sibling = await page.evaluate(async () => {
    const { ok, campaigns } = window.campaignFixture
    return ok(await campaigns.create('Separate', 'stock'))
  })
  const [child, independent] = await Promise.all([
    page.evaluate(async entry => {
      const { ok, campaigns, target } = window.campaignFixture
      return ok(await campaigns.update(entry, { type: 'add-event', ...target(entry), event: { title: 'Landing' } }))
    }, latest),
    rename(other, sibling, 'Independent'),
  ])
  expect(independent.status).toBe('ok')
  expect(await rename(other, latest, 'Stale')).toMatchObject({ code: 'conflict' })
  const remove = (entry: LoadedCampaign) => other.evaluate(v => window.campaignFixture.campaigns.delete(v), entry)
  expect(await remove(latest)).toMatchObject({ code: 'conflict' })
  const text = await page.evaluate(id => window.campaignFixture.backup(id), id)
  expect((await load(other, id)).campaign.missions[0]!.events.at(-1)!.title).toBe('Landing')
  expect(await remove(child)).toMatchObject({ status: 'ok' })
  expect(await rename(page, child, 'Resurrect')).toMatchObject({ code: 'conflict' })
  expect(await other.evaluate(async text => {
    const { ok, campaigns } = window.campaignFixture
    const stale = ok(await campaigns.inspect(text))
    const restored = ok(await ok(await campaigns.inspect(text)).commit())
    ok(await campaigns.delete(restored))
    const failure = await stale.commit()
    ok(await ok(await campaigns.inspect(text)).commit())
    return failure
  }, text)).toMatchObject({ code: 'conflict' })
  const restored = await load(page, id)
  expect(restored.campaign).toEqual(child.campaign)
  expect(restored.token).not.toBe(child.token)
  expect(await rename(page, child, 'Stale again')).toMatchObject({ code: 'conflict' })
  expect((await load(page, sibling.campaign.id)).campaign.name).toBe('Independent')
})

test('post-commit invalidation lets a second tab re-read without replacing its dirty draft', async ({ page, context }) => {
  await fixture(page)
  const other = await context.newPage()
  await fixture(other)
  const entry = await page.evaluate(async () => {
    const { ok, campaigns } = window.campaignFixture
    return ok(await campaigns.create('Initial', 'stock'))
  })
  const ready = other.waitForEvent('console', { predicate: msg => msg.text() === 'observing' })
  const observed = other.evaluate(async id => {
    const { ok, campaigns, observeCampaigns } = window.campaignFixture
    const draft = ok(await campaigns.load(id))
    draft.campaign.name = 'Local draft'
    return new Promise(resolve => {
      const stop = observeCampaigns(async () => {
        const fresh = ok(await campaigns.load(id))
        if (fresh.token === draft.token) return
        stop()
        resolve([draft.campaign.name, fresh.campaign.name, await campaigns.update(draft, { type: 'rename', name: draft.campaign.name })])
      })
      console.log('observing')
    })
  }, entry.campaign.id)
  await ready
  expect((await rename(page, entry, 'Committed')).status).toBe('ok')
  expect(await observed).toMatchObject(['Local draft', 'Committed', { code: 'conflict' }])
})

test('inspection cancels, catches collisions including child races and rechecks the exact installed system', async ({ page }) => {
  await fixture(page)
  const result = await page.evaluate(async ({ example, custom }) => {
    const { ok, campaigns, backup } = window.campaignFixture
    const review = ok(await campaigns.inspect(example))
    review.cancel()
    const cancelled = await review.commit()
    const before = ok(await campaigns.list())
    const copy = JSON.parse(example)
    copy.campaign.id = crypto.randomUUID()
    const duplicateChild = JSON.stringify(copy)
    const pending = ok(await campaigns.inspect(duplicateChild))
    const installed = ok(await ok(await campaigns.inspect(example)).commit())
    const collision = await pending.commit()
    const duplicate = await campaigns.inspect(example)
    const owned = await campaigns.inspect(duplicateChild)
    const key = 'ksp-deltav:custom-packs:v1'
    const install = () => localStorage.setItem(key, JSON.stringify({ version: 1, packs: [custom] }))
    install()
    const local = ok(await campaigns.create('Custom', custom.id))
    const text = await backup(local.campaign.id)
    ok(await campaigns.delete(local))
    const confirmation = ok(await campaigns.inspect(text))
    localStorage.removeItem(key)
    const missing = await campaigns.inspect(text)
    custom.maneuvers[0].deltaV += 1
    install()
    const changed = await confirmation.commit()
    const incompatible = await campaigns.inspect(text)
    custom.maneuvers[0].deltaV -= 1
    install()
    ok(await ok(await campaigns.inspect(text)).commit())
    localStorage.removeItem(key)
    const unavailable = await campaigns.load(local.campaign.id)
    const recovered = ok(await campaigns.recover(local.campaign.id))
    return { cancelled, before, collision, duplicate, owned, missing, changed, incompatible, unavailable,
      recoveryExact: text === recovered, unchanged: ok(await campaigns.load(installed.campaign.id)), installed,
      summaries: ok(await campaigns.list()).length, packs: localStorage.getItem(key) }
  }, { example, custom })
  expect(result).toMatchObject({
    cancelled: { code: 'closed' }, before: [], collision: { code: 'collision' },
    duplicate: { code: 'collision' }, owned: { code: 'collision' }, missing: { code: 'missing-system' },
    changed: { code: 'incompatible-system' }, incompatible: { code: 'incompatible-system' },
    unavailable: { code: 'missing-system' }, recoveryExact: true, summaries: 2, packs: null,
  })
  expect(result.unchanged).toEqual(result.installed)
})

test('aborting after put success, quota and storage denial leave the previous record and index intact', async ({ page }) => {
  await fixture(page)
  const result = await page.evaluate(async example => {
    const { campaigns, ok } = window.campaignFixture
    const saved = ok(await campaigns.create('Original', 'stock'))
    const review = ok(await campaigns.inspect(example))
    const prototype = IDBObjectStore.prototype
    const put = prototype.put
    const open = IDBFactory.prototype.open
    let provisional = 0
    try {
      prototype.put = function (...args) {
        const request = put.apply(this, args)
        request.addEventListener('success', () => { provisional++; this.transaction.abort() })
        return request
      }
      const interrupted = await review.commit()
      const edit = await campaigns.update(saved, { type: 'add-mission', title: 'Transient' })
      prototype.put = () => { throw new DOMException('Full', 'QuotaExceededError') }
      const deletion = await campaigns.delete(saved)
      IDBFactory.prototype.open = () => { throw new DOMException('Denied', 'SecurityError') }
      const denied = await campaigns.list()
      return { provisional, interrupted, edit, deletion, denied, saved }
    } finally { prototype.put = put; IDBFactory.prototype.open = open }
  }, example)
  expect(result).toMatchObject({
    provisional: 2, interrupted: { code: 'aborted' }, edit: { code: 'aborted' },
    deletion: { code: 'quota' }, denied: { code: 'unavailable' },
  })
  await fixture(page)
  expect(await load(page, result.saved.campaign.id)).toEqual(result.saved)
  expect(await page.evaluate(async example => {
    const { campaigns, ok } = window.campaignFixture
    const before = ok(await campaigns.list())
    ok(await ok(await campaigns.inspect(example)).commit())
    return [before.length, ok(await campaigns.list()).length]
  }, example)).toEqual([1, 2])
})

test('preserves unreadable and future rows, cancels blocked upgrades and leaves a newer schema intact', async ({ page }) => {
  await fixture(page)
  const result = await page.evaluate(async () => {
    const { campaigns, ok, campaignDatabase, backup } = window.campaignFixture
    const saved = ok(await campaigns.create('Healthy', 'stock'))
    const original = await backup(saved.campaign.id)
    const open = (version: number) => new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open(campaignDatabase, version)
      request.onerror = () => reject(request.error)
      request.onsuccess = () => resolve(request.result)
    })
    const blocker = await open(1)
    const damaged = crypto.randomUUID()
    const newer = crypto.randomUUID()
    await new Promise<void>((resolve, reject) => {
      const tx = blocker.transaction('campaigns', 'readwrite')
      const store = tx.objectStore('campaigns')
      store.put({ version: 1, ids: [damaged], token: crypto.randomUUID(), json: '{bad' }, damaged)
      store.put({ version: 2, ids: [newer], token: crypto.randomUUID(), json: 'future' }, newer)
      store.put(null, 99)
      tx.oncomplete = () => resolve()
      tx.onabort = () => reject(tx.error)
    })
    const invalid = await campaigns.load(damaged)
    const unsupported = await campaigns.load(newer)
    const rows = ok(await campaigns.list())
    const copy = ok(await campaigns.recover(damaged))
    const future = ok(await campaigns.recover(newer))
    // Exercise a real blocked event by requesting a higher version on this test origin.
    const factory = IDBFactory.prototype.open
    let blocked
    try {
      IDBFactory.prototype.open = function (name) { return factory.call(this, name, 2) }
      blocked = await campaigns.list()
    } finally { IDBFactory.prototype.open = factory; blocker.close() }
    const reopened = await backup(saved.campaign.id)
    const upgraded = await open(2)
    upgraded.close()
    const schema = await campaigns.list()
    const preserved = await open(2)
    const values = await new Promise<unknown[]>((resolve, reject) => {
      const request = preserved.transaction('campaigns').objectStore('campaigns').getAll()
      request.onsuccess = () => resolve(request.result)
      request.onerror = () => reject(request.error)
    })
    preserved.close()
    return { invalid, unsupported, rows, copy, future, blocked, intact: original === reopened, schema, values }
  })
  expect(result).toMatchObject({
    invalid: { code: 'corrupt' }, unsupported: { code: 'unsupported' }, copy: '{bad', future: 'future',
    blocked: { code: 'blocked' }, intact: true, schema: { code: 'unsupported' },
  })
  expect(result.rows).toHaveLength(4)
  expect(result.rows).toContainEqual(expect.objectContaining({ name: 'Healthy' }))
  expect(result.values).toContainEqual(expect.objectContaining({ json: 'future' }))
  expect(result.values).toContainEqual(expect.objectContaining({ json: '{bad' }))
})

test('isolates preview and planning storage, tombstones, named saves, isolated orbits, preferences and packs', async ({ page, context }) => {
  await fixture(page)
  const tombstone = { ...frozen.working, draft: null, source: undefined }
  const draft = await page.evaluate(input => window.campaignFixture.orbitalDraft(input), frozen.signals)
  expect(draft.version).toBe(3)
  const orbital = { ...frozen.working, revision: 'isolated', draft }
  await accessWorkingRecord(page, tombstone)
  await accessWorkingRecord(page, orbital, undefined, 'current:orbits-v2')
  const inventory = (write = false) => page.evaluate(async ({ write, named, custom }) => {
    const records = await new Promise<unknown[]>((resolve, reject) => {
      const request = indexedDB.open('ksp-deltav:planning')
      request.onsuccess = () => {
        const db = request.result
        const tx = db.transaction('named', 'readwrite')
        const store = tx.objectStore('named')
        if (write) store.put(named)
        const rows = store.getAll()
        tx.oncomplete = () => { db.close(); resolve(rows.result) }
        tx.onabort = () => reject(tx.error)
      }
    })
    if (write) {
      localStorage.setItem('ksp-deltav:custom-packs:v1', JSON.stringify({ version: 1, packs: [custom] }))
      localStorage.setItem('ksp-deltav:relay-planner-mode', 'advanced')
    }
    return { records, local: { ...localStorage } }
  }, { write, named: frozen.named, custom })
  const before = await inventory(true)
  expect(before.records).toEqual([frozen.named])
  const text = await page.evaluate(() => window.campaignFixture.seed())
  const preview = await context.newPage()
  await fixture(preview, true)
  expect(await preview.evaluate(async text => {
    const { ok, campaigns, campaignDatabase } = window.campaignFixture
    const before = ok(await campaigns.list())
    const restored = ok(await ok(await campaigns.inspect(text)).commit())
    ok(await campaigns.delete(restored))
    return { before, campaignDatabase }
  }, text)).toEqual({ before: [], campaignDatabase: 'ksp-deltav:preview:pr-17:' + name })
  expect((await load(page, JSON.parse(text).campaign.id)).campaign).toEqual(JSON.parse(text).campaign)
  expect(await inventory()).toEqual(before)
  const plans = await page.evaluate(async ({ raw, gz, mission }) => {
    const { readPlanFile, decodeFragment } = window.campaignFixture
    return Promise.all([decodeFragment(raw), decodeFragment(gz), readPlanFile(new Blob([JSON.stringify(mission)]))])
  }, frozen)
  expect(plans).toEqual([frozen.mission, frozen.mission, frozen.mission])
  expect(await accessWorkingRecord(page)).toEqual(tombstone)
  expect(await accessWorkingRecord(page, undefined, undefined, 'current:orbits-v2')).toEqual(orbital)
})

test('normal startup, empty Timeline and frozen plan navigation never open campaign storage', async ({ page }) => {
  await page.addInitScript(() => {
    const open = IDBFactory.prototype.open
    IDBFactory.prototype.open = function (name, ...args) {
      if (name.endsWith(':campaigns')) sessionStorage.setItem('campaign-open', name)
      return open.call(this, name, ...args)
    }
  })
  await page.goto('/timeline')
  await expect(page.getByText(/Campaigns and event scheduling are not available yet/)).toBeVisible()
  await page.getByRole('link', { name: 'Open Mission' }).click()
  await expect(page.getByRole('button', { name: 'Plans', exact: true })).toBeVisible()
  await page.goto('/timeline' + frozen.gz)
  await page.getByRole('button', { name: 'Load plan', exact: true }).click()
  await expect(page.getByTestId('route-total')).toBeVisible()
  await page.reload()
  await expect(page.getByTestId('route-total')).toBeVisible()
  expect(await page.evaluate(async () => ({
    opened: sessionStorage.getItem('campaign-open'),
    persisted: (await indexedDB.databases()).some(db => db.name?.endsWith(':campaigns')),
    fixture: 'campaignFixture' in window,
  }))).toEqual({ opened: null, persisted: false, fixture: false })
})

test('renaming and deleting a named source leaves the mission-owned automatic relay plan intact', async ({ page }) => {
  await fixture(page)
  const { plans, expected, actual } = await page.evaluate(input => window.campaignFixture.copyNamedPlan(input), frozen.signals)
  expect(plans).toEqual([])
  expect(actual).toEqual(expected)
  expect(actual).toMatchObject({
    version: 3, sections: ['signals'],
    inputs: { signals: { relays: [{ id: 8, orbit: { radiusM: 17e9, epochS: -207.125 } }] } },
  })
})
