import { readFileSync } from 'node:fs'
import { test, expect, type Locator, type Page } from './fixtures/returningPlayer'
import { test as unseeded } from '@playwright/test'
import type { Campaign, LoadedCampaign } from '../src/campaign'
import type { PlanSection } from '../src/planning/snapshots'
import { attachmentFixture, readAttached, seedAttached } from './fixtures/attachedPlans'
import { button } from './fixtures/timeline'
import { accessWorkingRecord as working } from './fixtures/workingRecords'
import { showNetworkView } from './helpers/networkWorkspace'
import { showSignalsView } from './helpers/signalsWorkspace'

const dialog = (page: Page, name: string) => page.getByRole('dialog', { name, exact: true })
const review = (page: Page) => dialog(page, 'Add to Timeline')
const detail = (page: Page) => dialog(page, 'Attached plans')
const action = (inDialog: Locator, name: string) => inDialog.getByRole('button', { name, exact: true })
const section = (inDialog: Locator, name: string) => inDialog.getByRole('checkbox', { name, exact: true })
const mission = (page: Page) => button(page, 'Show breakdown').click()
const attached = (loaded: LoadedCampaign) => loaded.campaign.missions[0]!.snapshot!
const all: PlanSection[] = ['mission', 'relay', 'signals']

async function start(page: Page) {
  await page.goto('/')
  await mission(page)
  await button(page, 'Add to Timeline').click()
}

async function destination(page: Page, data: Campaign, index = 0) {
  await review(page).getByLabel('Campaign', { exact: true }).selectOption(data.id)
  await review(page).getByLabel('Mission', { exact: true }).selectOption(data.missions[index]!.id)
}

async function named(page: Page, name: string) {
  const source = review(page).getByLabel('Plan source', { exact: true })
  const value = await source.locator('option').filter({ hasText: name }).getAttribute('value')
  await source.selectOption(value!)
}

async function save(page: Page, label: string, leave = false) {
  await action(review(page), label).click()
  const receipt = dialog(page, 'Plan saved')
  await action(receipt, leave ? 'View in Timeline' : 'Stay here').click()
  if (leave) await expect(detail(page)).toBeVisible()
  else await expect(receipt).toBeHidden()
}

// Only the association, its owner's revision and the campaign revision, token
// and timestamp can change. Compare every event (including fractional UT).
async function changed(page: Page, before: LoadedCampaign, sections: PlanSection[]) {
  const after = await readAttached(page, before.campaign.id)
  const prior = before.campaign.missions[0]!
  const next = after.campaign.missions[0]!
  expect(after.token).not.toBe(before.token)
  expect(after.campaign.revision).not.toBe(before.campaign.revision)
  expect(next.revision).not.toBe(prior.revision)
  expect(after.campaign).toEqual({ ...before.campaign,
    revision: after.campaign.revision, updatedAt: after.campaign.updatedAt, missions: [
      { ...prior, revision: next.revision, snapshot: next.snapshot }, ...before.campaign.missions.slice(1),
    ],
  })
  expect(after.campaign.missions.filter(m => m.snapshot)).toHaveLength(sections.length ? 1 : 0)
  if (sections.length) {
    expect(next.snapshot!.plan.sections).toEqual(sections)
    if (prior.snapshot) {
      expect(next.snapshot!.id).toBe(prior.snapshot.id)
      expect(next.snapshot!.revision).not.toBe(prior.snapshot.revision)
    }
  }
  return after
}

test('Duna keeps one independent plan through three planners, replacement, backup, removal and fresh restore',
  async ({ page, context, browser, baseURL, isMobile }) => {
    const data = await seedAttached(page)
    // Count only completed campaign writes in this tab, across reload. Seed
    // and restore use separate documents and are deliberately outside the count.
    await page.addInitScript(() => {
      const put = IDBObjectStore.prototype.put
      IDBObjectStore.prototype.put = function (...args) {
        if (this.transaction.db.name === 'ksp-deltav:campaigns') {
          this.transaction.addEventListener('complete', () => {
            sessionStorage.setItem('test-writes', String(Number(sessionStorage.getItem('test-writes')) + 1))
          })
        }
        return put.apply(this, args)
      }
    })
    const writes = () => page.evaluate(() => Number(sessionStorage.getItem('test-writes')))
    const original = await readAttached(page, data.id)
    const initial = (await working(page))!
    const routeA = initial.draft.inputs.mission
    await page.goto('/')
    await mission(page)
    const entry = button(page, 'Add to Timeline')
    if (isMobile) await entry.tap()
    else await entry.press('Enter')
    await destination(page, data)
    await expect(section(review(page), 'Mission route')).toBeChecked()
    await expect(section(review(page), 'Network & Deployment')).not.toBeChecked()
    await expect(section(review(page), 'Signals')).not.toBeChecked()
    await expect(review(page)).toContainText('Duna Expedition')
    await expect(review(page)).toContainText('Kerbin calendar')
    await expect(review(page)).toContainText(/Mun.*Minmus.*Mun.*Duna/)
    await save(page, 'Add plan')
    const first = await changed(page, original, ['mission'])
    expect(await writes()).toBe(1)
    expect(attached(first).plan.inputs).toEqual({ mission: routeA })
    expect(await working(page)).toEqual(initial)

    await button(page, 'Close breakdown').click()
    await button(page, 'Clear route').click()
    for (const body of ['kerbin', 'eve']) await page.locator('[data-node-id="stock:' + body + ':surface"]').press('Enter')
    await expect.poll(async () => (await working(page))?.draft.inputs.mission.endId).toBe('stock:eve:surface')
    const unrelated = (await working(page))!
    const nav = page.getByRole('navigation', { name: 'Workspaces' })
    await nav.getByRole('link', { name: 'Network & Deployment' }).click()
    await showNetworkView(page, 'Deployment')
    await entry.click()
    await destination(page, data)
    await named(page, 'Mun relay survey')
    await expect(section(review(page), 'Network & Deployment')).toBeChecked()
    await expect(section(review(page), 'Mission route')).not.toBeChecked()
    await expect(review(page)).toContainText('4 satellites')
    await save(page, 'Update plan')
    const second = await changed(page, first, ['mission', 'relay'])
    const other = await context.newPage()
    await attachmentFixture(other)
    const draftB = await other.evaluate(async () =>
      (await window.AttachmentFixture.named.listPlans()).find(p => p.record?.name === 'Mun relay survey')!.record!.draft)
    expect(draftB.inputs.mission.endId).toBe('stock:mun:orbit')
    const pair = { mission: routeA, relay: draftB.inputs.relay, radio: draftB.inputs.radio }
    expect(await writes()).toBe(2)
    expect(attached(second).plan.inputs).toEqual(pair)
    expect(await working(page)).toEqual(unrelated)

    await nav.getByRole('link', { name: 'Signals' }).click()
    await showSignalsView(page, 'Setup')
    await entry.click()
    await destination(page, data)
    await expect(section(review(page), 'Signals')).toBeChecked()
    await expect(section(review(page), 'Mission route')).not.toBeChecked()
    await save(page, 'Update plan')
    const third = await changed(page, second, all)
    expect(await writes()).toBe(3)
    expect(attached(third).plan.inputs).toEqual({ ...pair, signals: unrelated.draft.inputs.signals })
    expect(await working(page)).toEqual(unrelated)

    await page.getByRole('combobox', { name: 'Duna antenna', exact: true }).click()
    await page.getByRole('option', { name: 'HG-5', exact: true }).click()
    await expect.poll(async () => (await working(page))?.draft.inputs.signals?.savedBDraft.selection).toBe('hg-5')
    const updated = (await working(page))!
    await entry.click()
    await destination(page, data)
    await save(page, 'Update plan', true)
    await expect(detail(page).getByLabel('Mission', { exact: true })).toHaveValue(data.missions[0]!.id)
    const fourth = await changed(page, third, all)
    expect(await writes()).toBe(4)
    expect(attached(fourth).plan.inputs).toEqual({ ...pair, signals: updated.draft.inputs.signals })

    // Change, then delete, the named source via a second tab using the real repository.
    await other.evaluate(async () => {
      const { named } = window.AttachmentFixture
      const record = (await named.listPlans()).find(p => p.record?.name === 'Mun relay survey')!.record!
      const renamed = (await named.changePlan({ kind: 'rename', expected: record, name: 'Retired network' }))!
      const draft = structuredClone(renamed.draft)
      draft.inputs.relay!.satelliteCount = 5
      const edited = (await named.changePlan({ kind: 'update', expected: renamed, draft }))!
      await named.changePlan({ kind: 'delete', expected: edited })
    })
    await other.close()
    await page.reload()
    await page.getByRole('button', { name: /Red Horizon.*Open/ }).click()
    await button(page, 'Attached plans').click()
    await expect(detail(page)).toContainText('4 satellites')
    expect(await readAttached(page, data.id)).toEqual(fourth)
    expect(await working(page)).toEqual(updated)

    expect(await writes()).toBe(4)
    for (const confirm of [false, true]) {
      await action(detail(page), 'Replace entire plan').click()
      const replace = dialog(page, 'Replace entire plan')
      await section(replace, 'Mission route').check()
      await expect(replace).toContainText('Eve')
      await expect(action(replace, 'Replace entire plan')).toBeDisabled()
      await section(replace, 'Remove unselected sections').check()
      await expect(action(replace, 'Replace entire plan')).toBeEnabled()
      await action(replace, confirm ? 'Replace entire plan' : 'Cancel').click()
      await expect(detail(page)).toBeVisible()
      if (!confirm) expect(await readAttached(page, data.id)).toEqual(fourth)
    }
    const replaced = await changed(page, fourth, ['mission'])
    expect(await writes()).toBe(5)
    expect(attached(replaced).plan.inputs).toEqual({ mission: unrelated.draft.inputs.mission })

    await action(detail(page), 'Remove plan').click()
    const removal = dialog(page, 'Remove plan')
    page.once('dialog', d => d.accept())
    const download = page.waitForEvent('download')
    await action(removal, 'Download campaign backup').click()
    const buffer = readFileSync(await (await download).path())
    expect(JSON.parse(buffer.toString())).toEqual({ kind: 'ksp-deltav-campaign', version: 1, campaign: replaced.campaign })
    expect(await readAttached(page, data.id)).toEqual(replaced)
    await action(removal, 'Remove plan').click()
    await expect(detail(page)).toBeVisible()
    await changed(page, replaced, [])
    expect(await writes()).toBe(6)
    expect(await working(page)).toEqual(updated)

    const clean = await browser.newContext({ baseURL, storageState: { cookies: [], origins: [] } })
    try {
      const fresh = await clean.newPage()
      await fresh.goto('/timeline')
      await button(fresh, 'Restore backup').click()
      await fresh.locator('input[type=file]').setInputFiles({ name: 'campaign.json', mimeType: 'application/json', buffer })
      await button(fresh, 'Confirm restore').click()
      await button(fresh, 'Attached plans').click()
      await expect(detail(fresh)).toContainText('Eve')
      const restored = await readAttached(fresh, data.id)
      expect(restored.campaign).toEqual(replaced.campaign)
      expect(restored.token).not.toBe(replaced.token)
      expect(await working(fresh)).toBeUndefined()
    } finally { await clean.close() }
  })

unseeded('unchanged copies and cancelled reviews preserve the original token, focus and browser history', async ({ page }) => {
  const data = await seedAttached(page, { attached: 'mission' })
  const before = await readAttached(page, data.id)
  const draft = await working(page)
  await page.goto('/?view=duna#notes')
  await button(page, 'Show breakdown').press('Enter')
  const trigger = button(page, 'Add to Timeline')
  await trigger.press('Enter')
  await destination(page, data)
  await expect(review(page)).toContainText('No changes to save.')
  await expect(action(review(page), 'Update plan')).toBeDisabled()
  await page.keyboard.press('Escape')
  await expect(trigger).toBeFocused()
  await trigger.press('Enter')
  const optional = section(review(page), 'Signals')
  await optional.check()
  await destination(page, data, 1)
  await expect(optional).toBeChecked()
  await expect(action(review(page), 'Add plan')).toBeEnabled()
  await review(page).getByLabel('Mission', { exact: true }).selectOption(data.missions[2]!.id)
  await expect(optional).not.toBeChecked()
  await page.goBack()
  await expect(trigger).toBeFocused()
  await page.goForward()
  await expect(page).toHaveURL(/\/?\?view=duna#notes$/)
  await expect(review(page)).toHaveCount(0)
  expect(await readAttached(page, data.id)).toEqual(before)
  expect(await working(page)).toEqual(draft)
})

unseeded('incompatible shared radio needs both communications sections or another source', async ({ page }) => {
  const data = await seedAttached(page, { attached: 'relay' })
  const before = await readAttached(page, data.id)
  const draft = await working(page)
  await page.goto('/signals')
  await showSignalsView(page, 'Setup')
  await button(page, 'Add to Timeline').click()
  await named(page, 'Extended range')
  await destination(page, data)
  await expect(review(page).getByRole('alert')).toContainText(/Range multiplier.*1.*2/)
  await expect(action(review(page), 'Update plan')).toBeDisabled()
  await section(review(page), 'Network & Deployment').check()
  await expect(action(review(page), 'Update plan')).toBeEnabled()
  await action(review(page), 'Cancel').click()
  expect(await readAttached(page, data.id)).toEqual(before)
  expect(await working(page)).toEqual(draft)
})

test('after a quota abort the same review can be retried explicitly', async ({ page }) => {
  const data = await seedAttached(page)
  const before = await readAttached(page, data.id)
  const draft = await working(page)
  await start(page)
  await destination(page, data)
  await page.evaluate(() => {
    const put = IDBObjectStore.prototype.put
    IDBObjectStore.prototype.put = function (...args) {
      if (this.transaction.db.name.endsWith(':campaigns')) {
        IDBObjectStore.prototype.put = put
        throw new DOMException('Storage full', 'QuotaExceededError')
      }
      return put.apply(this, args)
    }
  })
  await action(review(page), 'Add plan').click()
  await expect(review(page).getByRole('alert')).toContainText(/space/i)
  await expect(section(review(page), 'Mission route')).toBeChecked()
  expect(await readAttached(page, data.id)).toEqual(before)
  await save(page, 'Add plan')
  await changed(page, before, ['mission'])
  expect(await working(page)).toEqual(draft)
})

test('campaign storage denial never turns into a new blank campaign', async ({ page }) => {
  const data = await seedAttached(page)
  const before = await readAttached(page, data.id)
  await page.goto('/')
  await mission(page)
  await page.evaluate(() => {
    const open = indexedDB.open.bind(indexedDB)
    indexedDB.open = (name, version) => {
      if (name.endsWith(':campaigns')) throw new DOMException('Blocked', 'SecurityError')
      return open(name, version)
    }
  })
  await button(page, 'Add to Timeline').click()
  await expect(review(page).getByRole('alert')).toContainText(/storage/i)
  await action(review(page), 'Cancel').click()
  await page.reload()
  expect(await readAttached(page, data.id)).toEqual(before)
})

test('full campaigns allow updating existing copies but block a ninth', async ({ page }) => {
  const data = await seedAttached(page, { full: true })
  const before = await readAttached(page, data.id)
  await start(page)
  await destination(page, data)
  await expect(review(page).getByRole('alert')).toContainText(/all eight/i)
  await expect(action(review(page), 'Add plan')).toBeDisabled()
  await review(page).getByLabel('Mission', { exact: true }).selectOption(data.missions[1]!.id)
  await section(review(page), 'Signals').check()
  await expect(action(review(page), 'Update plan')).toBeEnabled()
  await action(review(page), 'Cancel').click()
  expect(await readAttached(page, data.id)).toEqual(before)
})

test('empty destination requires a mission in Timeline first', async ({ page }) => {
  const data = await seedAttached(page, { empty: true })
  const before = await readAttached(page, data.id)
  await start(page)
  await review(page).getByLabel('Campaign', { exact: true }).selectOption(data.id)
  await expect(review(page)).toContainText(/no missions|add a mission|create a mission/i)
  await action(review(page), 'Cancel').click()
  expect(await readAttached(page, data.id)).toEqual(before)
})

for (const notify of [true, false]) {
  test('two tabs reviewing the same mission with notifications ' + (notify ? 'enabled' : 'disabled'), async ({ page, context }) => {
    const data = await seedAttached(page)
    const before = await readAttached(page, data.id)
    if (!notify) await context.addInitScript(() => { Object.defineProperty(window, 'BroadcastChannel', { value: undefined }) })
    const other = await context.newPage()
    for (const tab of [page, other]) {
      await start(tab)
      await destination(tab, data)
      await expect(action(review(tab), 'Add plan')).toBeEnabled()
    }
    await section(review(page), 'Signals').check()
    await save(other, 'Add plan')
    const winner = await changed(page, before, ['mission'])
    if (!notify) await action(review(page), 'Add plan').click()
    await expect(review(page).getByRole('alert')).toContainText(/changed|latest/i)
    expect(await readAttached(page, data.id)).toEqual(winner)
    await action(review(page), 'Review latest').click()
    await expect(review(page)).toContainText('1 of 8')
    expect(await readAttached(page, data.id)).toEqual(winner)
  })
}

test('delete and restore of the identical backup invalidates an open review even without notifications', async ({ page, context }) => {
  const data = await seedAttached(page)
  const before = await readAttached(page, data.id)
  const other = await context.newPage()
  await attachmentFixture(other)
  await page.addInitScript(() => { Object.defineProperty(window, 'BroadcastChannel', { value: undefined }) })
  await start(page)
  await destination(page, data)
  await expect(action(review(page), 'Add plan')).toBeEnabled()
  await other.evaluate(async base => {
    const { campaigns } = window.AttachmentFixture.campaign
    const text = await campaigns.export(base.campaign.id)
    if (text.status !== 'ok') throw Error(text.message)
    const deleted = await campaigns.delete(base)
    if (deleted.status !== 'ok') throw Error(deleted.message)
    const inspected = await campaigns.inspect(text.value)
    if (inspected.status !== 'ok') throw Error(inspected.message)
    const restored = await inspected.value.commit()
    if (restored.status !== 'ok') throw Error(restored.message)
  }, before)
  const restored = await readAttached(page, data.id)
  expect(restored.campaign).toEqual(before.campaign)
  expect(restored.token).not.toBe(before.token)
  await action(review(page), 'Add plan').click()
  await expect(review(page).getByRole('alert')).toContainText(/changed|latest/i)
  expect(await readAttached(page, data.id)).toEqual(restored)
})

test('a named plan deleted after preview cannot be copied from stale memory', async ({ page, context }) => {
  const data = await seedAttached(page)
  const before = await readAttached(page, data.id)
  const other = await context.newPage()
  await attachmentFixture(other)
  await start(page)
  await destination(page, data)
  await named(page, 'Mun relay survey')
  await expect(action(review(page), 'Add plan')).toBeEnabled()
  await other.evaluate(async () => {
    const { named } = window.AttachmentFixture
    const expected = (await named.listPlans()).find(p => p.record?.name === 'Mun relay survey')!.record!
    await named.changePlan({ kind: 'delete', expected })
  })
  await action(review(page), 'Add plan').click()
  await expect(review(page).getByRole('alert')).toContainText(/changed|deleted/i)
  expect(await readAttached(page, data.id)).toEqual(before)
})

test('missing campaigns require an explicit trip to Timeline and unreadable destinations are disabled', async ({ page }) => {
  const data = await seedAttached(page)
  const before = await readAttached(page, data.id)
  await page.evaluate(async base => {
    const deleted = await window.AttachmentFixture.campaign.campaigns.delete(base)
    if (deleted.status !== 'ok') throw Error(deleted.message)
  }, before)
  await start(page)
  await expect(review(page)).toContainText('Create a campaign and mission in Timeline first')
  await action(review(page), 'Open Timeline').click()
  await expect(button(page, 'New campaign')).toBeVisible()
  await expect(page.locator('.library .entry')).toHaveCount(0)

  // A damaged record is not an empty slot. Preserve its recoverable bytes.
  await attachmentFixture(page)
  const damaged = '{"incomplete":'
  await page.evaluate(({ id, damaged }) => new Promise<void>((resolve, reject) => {
    const open = indexedDB.open('ksp-deltav:campaigns')
    open.onerror = () => reject(open.error)
    open.onsuccess = () => {
      const db = open.result
      const tx = db.transaction('campaigns', 'readwrite')
      tx.objectStore('campaigns').put({ version: 1, token: crypto.randomUUID(), ids: [], json: damaged }, id)
      tx.oncomplete = () => { db.close(); resolve() }
      tx.onabort = () => { db.close(); reject(tx.error) }
    }
  }), { id: data.id, damaged })
  await start(page)
  await expect(review(page).getByLabel('Campaign', { exact: true }).locator('option', { hasText: /recover/i })).toBeDisabled()
  await expect(action(review(page), 'Add plan')).toBeDisabled()
  await action(review(page), 'Cancel').click()
  await attachmentFixture(page)
  expect(await page.evaluate(id => window.AttachmentFixture.campaign.campaigns.recover(id), data.id))
    .toEqual({ status: 'ok', value: damaged })
})

unseeded('Timeline requires explicit sections, returns to the selected mission and preserves an unfinished edit', async ({ page }) => {
  const data = await seedAttached(page)
  const before = await readAttached(page, data.id)
  const draft = await working(page)
  await page.goto('/timeline')
  await page.getByRole('button', { name: /Red Horizon.*Open/ }).click()
  await button(page, 'Attached plans').click()
  await action(detail(page), 'Add plan').click()
  const add = dialog(page, 'Add plan')
  await expect(add.getByRole('checkbox', { checked: true })).toHaveCount(0)
  await expect(action(add, 'Add plan')).toBeDisabled()
  await section(add, 'Signals').check()
  await action(add, 'Add plan').click()
  await expect(detail(page)).toContainText('1 of 8')
  await expect(detail(page).getByLabel('Mission', { exact: true })).toHaveValue(data.missions[0]!.id)
  const first = await changed(page, before, ['signals'])
  await action(detail(page), 'Update plan').click()
  const update = dialog(page, 'Update plan')
  await section(update, 'Mission route').check()
  await action(update, 'Update plan').click()
  await expect(detail(page)).toContainText('Mission route')
  const second = await changed(page, first, ['mission', 'signals'])
  expect(attached(second).plan.inputs.signals).toEqual(attached(first).plan.inputs.signals)
  await action(detail(page), 'Remove plan').click()
  await action(dialog(page, 'Remove plan'), 'Cancel').click()
  await action(detail(page), 'Done').click()
  await expect(button(page, 'Attached plans')).toBeFocused()
  if (await button(page, 'Add').isVisible()) await button(page, 'Add').click()
  await button(page, 'Add event').click()
  await page.getByLabel('Event title', { exact: true }).fill('Unfinished correction')
  await expect(button(page, 'Attached plans')).toHaveCount(0)
  const warning = page.waitForEvent('dialog')
  page.once('dialog', d => d.dismiss())
  await page.getByRole('navigation', { name: 'Workspaces' }).getByRole('link', { name: 'Mission', exact: true }).click()
  expect((await warning).message()).toContain('discard unsaved changes')
  await expect(page.getByLabel('Event title', { exact: true })).toHaveValue('Unfinished correction')
  expect(await readAttached(page, data.id)).toEqual(second)
  expect(await working(page)).toEqual(draft)
})
