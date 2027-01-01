import { expect, test, type Page } from './fixtures/returningPlayer'
import { test as unseeded } from '@playwright/test'
import type { Campaign } from '../src/campaign'
import { attachmentFixture, readAttached, seedAttached } from './fixtures/attachedPlans'
import { button } from './fixtures/timeline'
import { accessWorkingRecord as working } from './fixtures/workingRecords'

const review = (page: Page) => page.getByRole('dialog', { name: 'Add to Timeline', exact: true })
const confirm = (page: Page) => review(page).getByRole('button', { name: 'Add plan', exact: true })

async function choose(page: Page, data: Campaign, index = 0) {
  await page.goto('/')
  await button(page, 'Show breakdown').click()
  await button(page, 'Add to Timeline').click()
  await review(page).getByLabel('Campaign', { exact: true }).selectOption(data.id)
  await review(page).getByLabel('Mission', { exact: true }).selectOption(data.missions[index]!.id)
}

async function destination(page: Page, name: string, title: string, pack = 'stock') {
  return page.evaluate(async ({ name, title, pack }) => {
    const { campaigns } = window.AttachmentFixture.campaign
    const created = await campaigns.create(name, pack)
    if (created.status !== 'ok') throw Error(created.message)
    let current = created.value
    for (let i = 0; i < 2; i++) {
      const result = await campaigns.update(current, { type: 'add-mission', title })
      if (result.status !== 'ok') throw Error(result.message)
      current = result.value
    }
    return current
  }, { name, title, pack })
}

unseeded('Timeline defaults to the sole initialized route without initializing either communications workspace', async ({ page }) => {
  const data = await seedAttached(page)
  await page.evaluate(async () => {
    const { storage, plans } = window.AttachmentFixture
    const db = await storage.openWorkingPlanDatabase(indexedDB)
    try {
      const current = await db.read()
      const mission = storage.readWorkingRecord(current.value)!.draft!.inputs.mission
      const route = await plans.captureWorkingDraft({ mission })
      if (route.status !== 'valid' || (await db.write(current, route.value)).status !== 'saved') throw Error('Route fixture failed')
    } finally { db.close() }
  })
  const before = (await working(page))!
  expect(Object.keys(before.draft.inputs)).toEqual(['mission'])
  await page.goto('/timeline')
  await page.getByRole('button', { name: /Red Horizon.*Open/ }).click()
  await button(page, 'Attached plans').click()
  await button(page, 'Add plan').click()
  const add = page.getByRole('dialog', { name: 'Add plan', exact: true })
  await expect(add.getByLabel('Mission route')).toBeChecked()
  for (const name of ['Network & Deployment', 'Signals']) {
    await expect(add.getByLabel(name)).toBeDisabled()
    await expect(add.getByLabel(name)).not.toBeChecked()
  }
  await expect(add).toContainText('Open Network & Deployment')
  await expect(add).toContainText('Open Signals')
  await button(page, 'Add plan').click()
  await expect(page.getByRole('dialog', { name: 'Attached plans' })).toContainText('1 of 8')
  const after = await readAttached(page, data.id)
  expect(after.campaign.missions[0]!.snapshot!.plan).toMatchObject({ sections: ['mission'], inputs: before.draft.inputs })
  expect(await working(page)).toEqual(before)
})

test('long, identical campaigns and zero-event missions keep separate choices and owners', async ({ page }) => {
  await seedAttached(page)
  const name = 'Duna campaign · Reusable transfer vehicle, surface laboratory and communications demonstration'
  const title = 'Polar sample return · Remote survey, transfer and autonomous relay deployment for the northern crew'
  const first = await destination(page, name, title)
  const second = await destination(page, name, title)
  await choose(page, second.campaign, 1)
  const form = review(page)
  const campaigns = form.getByLabel('Campaign', { exact: true }).locator('option', { hasText: name })
  const missions = form.getByLabel('Mission', { exact: true }).locator('option', { hasText: title })
  for (const options of [campaigns, missions]) {
    await expect(options).toHaveCount(2)
    expect(new Set(await options.allTextContents()).size).toBe(2)
  }
  await expect(missions).toHaveText([/^1 .*0 events/, /^2 .*0 events/])
  await expect(form.locator('.ap-path')).toContainText(name)
  await expect(form.locator('.ap-path')).toContainText(title)
  // The seeded Red Horizon campaign may sort before, between or after the
  // two twins. Derive the displayed ordinal from the exact selected identity.
  const campaign = form.getByLabel('Campaign', { exact: true })
  await expect(campaign).toHaveValue(second.campaign.id)
  const ordinal = await campaign.evaluate((select: HTMLSelectElement) => select.selectedIndex)
  expect(ordinal).toBeGreaterThan(0)
  await expect(form.locator('.ap-path')).toContainText(`Campaign ${ordinal} · Mission 2 of 2`)
  expect(await form.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true)
  await confirm(page).click()
  await button(page, 'View in Timeline').click()
  const detail = page.getByRole('dialog', { name: 'Attached plans', exact: true })
  await expect(detail.getByLabel('Mission', { exact: true })).toHaveValue(second.campaign.missions[1]!.id)
  await expect(detail).toContainText('0 events')
  expect(await readAttached(page, first.campaign.id)).toEqual(first)
  const saved = await readAttached(page, second.campaign.id)
  expect(saved.campaign.missions[0]).toEqual(second.campaign.missions[0])
  expect(saved.campaign.missions[1]).toMatchObject({
    id: second.campaign.missions[1]!.id, events: [], snapshot: { plan: { sections: ['mission'] } },
  })
})

test('matching names cannot bridge systems and losing a custom pack invalidates its preview', async ({ page, context }) => {
  const stock = await seedAttached(page)
  const before = await readAttached(page, stock.id)
  const draft = await working(page)
  const key = 'ksp-deltav:custom-packs:v1'
  await page.evaluate(async key => {
    const { state, plans, named, stock: { stockPack } } = window.AttachmentFixture
    const pack = { ...structuredClone(stockPack), id: 'atlas', name: 'Duna Atlas' }
    localStorage.setItem(key, JSON.stringify({ version: 1, packs: [pack] }))
    const mission = { ...state.defaultMission(pack, false), startId: 'stock:kerbin:orbit', endId: 'stock:duna:orbit' }
    const result = await plans.captureWorkingDraft({ mission }, pack)
    if (result.status !== 'valid') throw Error(JSON.stringify(result.issues))
    await named.changePlan({ kind: 'create', draft: result.value, name: 'Atlas route' })
  }, key)
  const custom = await destination(page, stock.name, stock.missions[0]!.title, 'atlas')
  const other = await context.newPage()
  await attachmentFixture(other)
  await choose(page, custom.campaign)
  const form = review(page)
  await expect(form.getByRole('alert')).toContainText('Different systems')
  await expect(confirm(page)).toBeDisabled()
  await form.getByLabel('Plan source', { exact: true }).selectOption({ label: 'Atlas route' })
  await expect(form).toContainText('custom pack included')
  await expect(confirm(page)).toBeEnabled()
  await other.evaluate(key => localStorage.removeItem(key), key)
  await expect(form.getByRole('alert')).toContainText(/changed|unavailable|no longer available/i)
  await expect(confirm(page)).toBeDisabled()
  await button(page, 'Cancel').click()
  expect(await readAttached(page, stock.id)).toEqual(before)
  expect(await readAttached(page, custom.campaign.id)).toEqual(custom)
  expect(await working(page)).toEqual(draft)
})

test('a silent working revision from another tab blocks confirmation without overwriting either side', async ({ page, context }) => {
  const data = await seedAttached(page)
  const before = await readAttached(page, data.id)
  const other = await context.newPage()
  await attachmentFixture(other)
  await page.bringToFront()
  await choose(page, data)
  await expect(confirm(page)).toBeEnabled()
  // The working repository does not send its own notifications. This simulates
  // a missed notification without mocking the application's freshness check.
  const newer = await other.evaluate(async () => {
    const { storage } = window.AttachmentFixture
    const db = await storage.openWorkingPlanDatabase(indexedDB)
    try {
      const current = await db.read()
      const draft = storage.readWorkingRecord(current.value)!.draft!
      draft.inputs.mission.redundancy = 25
      const result = await db.write(current, draft)
      if (result.status !== 'saved') throw Error('Concurrent edit failed')
      return result.entry.value
    } finally { db.close() }
  })
  await confirm(page).click()
  await expect(review(page).getByRole('alert')).toContainText('Cannot verify the working plan')
  await expect(confirm(page)).toBeDisabled()
  expect(await readAttached(page, data.id)).toEqual(before)
  expect(await working(page)).toEqual(newer)
})

test('double activation, Escape and Back cannot cancel or duplicate a pending campaign write', async ({ page }) => {
  const data = await seedAttached(page)
  await choose(page, data)
  await expect(confirm(page)).toBeEnabled()
  // Keep the real transaction alive with queued reads. Let it complete only
  // after Back has returned to the review entry. No timers or fake receipt.
  const pending = await page.evaluateHandle(() => {
    const put = IDBObjectStore.prototype.put
    const indices: number[] = []
    const index = () => window.navigation.currentEntry!.index
    const start = index()
    const record = () => indices.push(index())
    window.navigation.addEventListener('currententrychange', record)
    let hold = true, writes = 0
    IDBObjectStore.prototype.put = function (...args) {
      const request = put.apply(this, args)
      if (this.transaction.db.name.endsWith(':campaigns')) {
        writes++
        const wait = () => { if (hold) this.count().onsuccess = wait }
        wait()
      }
      return request
    }
    return {
      start, indices, writes: () => writes,
      release() {
        hold = false
        IDBObjectStore.prototype.put = put
        window.navigation.removeEventListener('currententrychange', record)
      },
    }
  })
  try {
    await confirm(page).dblclick()
    await expect.poll(() => pending.evaluate(state => state.writes())).toBe(1)
    await page.keyboard.press('Escape')
    await page.evaluate(() => history.back())
    const index = await pending.evaluate(state => state.start)
    await expect.poll(() => pending.evaluate(state => state.indices)).toEqual([index - 1, index])
    await expect(review(page).getByRole('button', { name: 'Saving…' })).toBeDisabled()
    await expect(button(page, 'Cancel')).toBeDisabled()
    expect(await pending.evaluate(state => state.writes())).toBe(1)
  } finally { await pending.evaluate(state => state.release()) }
  await button(page, 'Stay here').click()
  const result = await readAttached(page, data.id)
  expect(result.campaign.missions.filter(m => m.snapshot)).toHaveLength(1)
  expect(result.campaign.missions[0]!.events).toEqual(data.missions[0]!.events)
})
