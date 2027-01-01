import { expect, test, type Page } from '@playwright/test'
import { attachmentFixture, readAttached } from './fixtures/attachedPlans'
import { anchorReleases, openRedHorizon, releaseTitle, releaseUT, selectRelease } from './fixtures/deploymentReleases'
import {
  eventGallery, exitInspection, inspect, inspection, openEvent, row, seedInspection, storedState, watchInspection,
} from './fixtures/eventSignals'
import { button, field, manual } from './fixtures/timeline'
import { showSignalsView } from './helpers/signalsWorkspace'

const plans = (p: Page) => button(p, 'Attached plans')
const closeDetails = (p: Page) => button(p, 'Close event details')
const map = (p: Page) => inspection(p).getByTestId('signal-orbit-map')
const strength = (p: Page) => inspection(p).locator('.inspection-strength')

async function exactTime(page: Page, ut: number) {
  await inspection(page).getByText('Exact time & assumptions', { exact: true }).click()
  await expect(inspection(page)).toContainText('UT ' + ut + ' s')
}

for (const skip of [false, true]) {
  test('inspect exact Duna releases without creating relays · ' + (skip ? 'omit the first' : 'all three'),
    async ({ page, isMobile }) => {
      const capture = await eventGallery(page, isMobile)
      const data = await seedInspection(page)
      await openRedHorizon(page)
      await manual(page, '5')
      await button(page, 'Filters').click()
      await page.getByRole('combobox', { name: 'Mission', exact: true }).selectOption(data.missions[0]!.id)
      await button(page, 'Apply').click()
      await plans(page).click()
      await button(page, 'Schedule releases').click()
      await anchorReleases(page)
      if (skip) await selectRelease(page, 1).uncheck()
      await button(page, skip ? 'Add 2 releases' : 'Add 3 releases').click()
      await button(page, 'View Agenda').click()
      const owner = (await readAttached(page, data.id)).campaign.missions[0]!
      expect(owner.snapshot).toEqual(data.missions[0]!.snapshot)
      expect(owner.snapshot!.plan.inputs.signals).toMatchObject({ ut: '0', relays: [] })
      const releases = owner.events.slice(2)
      expect(releases.map(e => e.utS)).toEqual(releaseUT.slice(skip ? 1 : 0))
      const before = await storedState(page, data.id)
      const watch = await watchInspection(page)
      for (const [i, event] of releases.entries()) {
        const n = i + (skip ? 2 : 1)
        await row(page, event.id).click()
        await expect(inspect(page)).toBeEnabled()
        if (n === 1) await capture('entry')
        const url = page.url()
        const previous = await page.locator('.queue').evaluate(el => el.scrollTop)
        if (isMobile) await inspect(page).tap()
        else await inspect(page).press('Enter')
        const dialog = inspection(page)
        await expect(map(page)).toBeVisible()
        await expect(dialog).toContainText(releaseTitle(n))
        await expect(dialog).toContainText(n === 1 ? 'Y1 D426' : 'Y2 D1')
        await expect(map(page).locator('[data-chain-node]')).toHaveCount(2)
        expect(page.url()).toBe(url)
        if (n === 1) {
          await expect(strength(page)).toHaveText('98.65%')
          await expect(map(page).locator('[data-signal-map-hop]')).toHaveAttribute('data-distance-m', '10861334999.993963')
          await capture('direct')
        }
        await exactTime(page, event.utS!)
        if (n === 2) await page.keyboard.press('Escape')
        else if (n === 3) await page.goBack()
        else await exitInspection(page).click()
        await expect(inspect(page)).toBeFocused()
        await expect(page.locator('.detail h2')).toHaveText(event.title)
        expect(await page.locator('.queue').evaluate(el => el.scrollTop)).toBe(previous)
        if (n === 3 && !skip) await capture('return')
        await closeDetails(page).click()
        await expect(row(page, event.id)).toHaveAttribute('aria-pressed', 'true')
      }
      await expect(page.locator('.filters')).toContainText(owner.title)
      await expect(page.locator('.buffer')).toHaveText('Prep 5 min')
      await expect(button(page, 'Manual reference time')).toContainText('02:50')
      expect(await watch()).toEqual({ attempts: [], observers: 0 })
      expect(await storedState(page, data.id)).toEqual(before)
    })
}

test('independent named copy survives source changes and replacement needs a separate review', async ({ page, context, isMobile }) => {
  const capture = await eventGallery(page, isMobile)
  const initial = await seedInspection(page, 'missing')
  const other = await context.newPage()
  await attachmentFixture(other)
  await page.bringToFront()
  await openRedHorizon(page)
  await plans(page).click()
  await button(page, 'Schedule releases').click()
  await anchorReleases(page)
  await button(page, 'Add 3 releases').click()
  await button(page, 'View Agenda').click()
  const data = (await readAttached(page, initial.id)).campaign
  const release = data.missions[0]!.events[2]!
  expect(release.title).toBe(releaseTitle(1))
  await row(page, release.id).click()
  await expect(inspect(page)).toBeDisabled()
  await expect(page.locator('.detail')).toContainText(/Attach Signals/i)
  await capture('missing')
  await closeDetails(page).click()
  async function attach(source: string) {
    await plans(page).click()
    await button(page, 'Update plan').click()
    await field(page, 'Plan source').selectOption({ label: source })
    await page.getByRole('checkbox', { name: 'Signals', exact: true }).check()
    await button(page, 'Update plan').click()
    await button(page, 'Done').click()
  }
  await attach('Duna direct')
  const first = (await readAttached(page, data.id)).campaign.missions[0]!.snapshot!
  expect(first.plan.inputs.relay).toEqual(data.missions[0]!.snapshot!.plan.inputs.relay)
  await other.evaluate(async () => {
    const { named } = window.AttachmentFixture
    const sources = await named.listPlans()
    const direct = sources.find(item => item.record?.name === 'Duna direct')!.record!
    const eve = sources.find(item => item.record?.name === 'Eve chain')!.record!
    const changed = await named.changePlan({ kind: 'update', expected: direct, draft: eve.draft })
    await named.changePlan({ kind: 'delete', expected: changed! })
  })
  await openEvent(page, data, 2)
  await inspect(page).click()
  await expect(strength(page)).toHaveText('98.65%')
  await exitInspection(page).click()
  await closeDetails(page).click()
  expect((await readAttached(page, data.id)).campaign.missions[0]!.snapshot).toEqual(first)
  await attach('Eve chain')
  const latest = (await readAttached(page, data.id)).campaign.missions[0]!.snapshot!
  expect(latest.id).toBe(first.id)
  expect(latest.revision).not.toBe(first.revision)
  expect(latest.plan.inputs.relay).toEqual(first.plan.inputs.relay)
  await row(page, release.id).click()
  await inspect(page).click()
  await expect(strength(page)).toHaveText('25.41%')
})

test('scheduled route task keeps checklist pairing, chart context and editable draft separate', async ({ page }) => {
  const data = await seedInspection(page)
  await openRedHorizon(page)
  await plans(page).click()
  await button(page, 'Review route checklist').click()
  await button(page, 'Select all').click()
  await field(page, 'Allow possible duplicates').check()
  await button(page, 'Add 10 tasks').click()
  await button(page, 'View Checklist').click()
  const task = (await readAttached(page, data.id)).campaign.missions[0]!.events[2]!
  await row(page, task.id).click()
  await expect(inspect(page)).toBeDisabled()
  await expect(page.locator('.detail')).toContainText(/save a start time/i)
  await button(page, 'Schedule').click()
  await field(page, 'Year').fill('1')
  await field(page, 'Day').fill('426')
  await field(page, 'Time').fill('05:50:00.5')
  await expect(inspect(page)).toHaveCount(0)
  await button(page, 'Save').click()
  await row(page, task.id).click()
  await button(page, 'Locate').click()
  await closeDetails(page).click()
  // The manual downlink has the same UT. Resolve their shared chart marker.
  await page.locator('.marker[aria-pressed=true]').press('Enter')
  await page.locator('.group-events button').filter({ hasText: task.title }).press('Enter')
  const range = () => page.locator('.gantt').evaluate(el => [el.getAttribute('data-start'), el.getAttribute('data-span')])
  const prior = await range()
  const watch = await watchInspection(page)
  await inspect(page).click()
  await expect(strength(page)).toHaveText('98.65%')
  await exitInspection(page).press('Enter')
  await expect(inspect(page)).toBeFocused()
  await expect(page.locator('.detail h2')).toHaveText(task.title)
  expect(await range()).toEqual(prior)
  expect(await watch()).toEqual({ attempts: [], observers: 0 })
  await closeDetails(page).click()
  await button(page, 'Agenda').click()
  await plans(page).click()
  await button(page, 'Review route checklist').click()
  await expect(button(page, 'Add 0 tasks')).toBeDisabled()
  await expect(page.locator('.rc-step .ap-good')).toHaveCount(10)
})

test('a saved historical event works with no intervention and no duration', async ({ page, isMobile }) => {
  const data = await seedInspection(page)
  await openRedHorizon(page)
  await button(page, 'Agenda').click()
  if (isMobile) await button(page, 'Add').click()
  await button(page, 'Add event').click()
  await field(page, 'Event title').fill('Downlink <historical>')
  await button(page, 'Schedule').click()
  await field(page, 'Year').fill('1')
  await field(page, 'Day').fill('1')
  await field(page, 'Time').fill('00:00')
  await page.locator('.editor summary').click()
  await page.getByRole('combobox', { name: 'Status', exact: true }).selectOption('cancelled')
  await button(page, 'Save').click()
  await expect(page.locator('.editor')).toHaveCount(0)
  const saved = (await readAttached(page, data.id)).campaign.missions[0]!.events.at(-1)!
  expect(saved).toMatchObject({ utS: 0, intervention: false, status: 'cancelled' })
  expect(saved).not.toHaveProperty('durationS')
  await row(page, saved.id).click()
  await inspect(page).click()
  await expect(inspection(page)).toContainText('Downlink <historical>')
  await exactTime(page, 0)
})

for (const profile of ['direct', 'relay'] as const) {
  test('ordinary Signals and event point match in 3D · ' + profile, async ({ page, browser, viewport, baseURL, isMobile }) => {
    const data = await seedInspection(page, profile)
    await openEvent(page, data)
    await inspect(page).click()
    const result = profile === 'direct' ? '98.65%' : '25.41%'
    await expect(strength(page)).toHaveText(result)
    const points = (p: Page) => p.locator('[data-chain-node]').evaluateAll(nodes => nodes.map(n => [
      n.getAttribute('data-signal-map-body'), ...['x', 'y', 'z'].map(axis => n.getAttribute('data-' + axis + '-m')),
    ]).sort())
    const expected = await points(page)
    expect(expected).toHaveLength(profile === 'direct' ? 2 : 4)
    // Use a different disposable profile and the ordinary date controls.
    const other = await browser.newPage({ baseURL, viewport, isMobile, hasTouch: isMobile })
    try {
      await seedInspection(other)
      await other.evaluate(async name => {
        const { named, storage } = window.AttachmentFixture
        const plan = (await named.listPlans()).find(p => p.record?.name === name)!.record!
        const db = await storage.openWorkingPlanDatabase(indexedDB)
        try {
          if ((await db.write(await db.read(), plan.draft)).status !== 'saved') throw Error('Cannot seed ordinary Signals')
        } finally { db.close() }
      }, profile === 'direct' ? 'Duna direct' : 'Eve chain')
      await other.goto('/signals')
      await other.getByRole('tab', { name: 'Enter date' }).click()
      await field(other, 'Universal time').fill(String(releaseUT[0]))
      await button(other, 'Apply date').click()
      await expect(other.getByTestId('signal-inspection')).toHaveAttribute('data-parameter', String(releaseUT[0]))
      expect(await points(other)).toEqual(expected)
      await showSignalsView(other, 'Results')
      await expect(other.getByTestId(profile === 'direct' ? 'signal-strength' : 'signal-simulated-route')).toHaveText(result)
    } finally { await other.close() }
  })
}

test('inspection returns to the same scrolled page without borrowing another mission’s attachment', async ({ page }) => {
  const data = await seedInspection(page, 'paged')
  await openRedHorizon(page)
  await button(page, 'Agenda').click()
  await row(page, data.missions[1]!.events[0]!.id).click()
  await expect(inspect(page)).toBeDisabled()
  await expect(page.locator('.detail')).toContainText('Attach Signals to this mission')
  await closeDetails(page).click()
  const event = data.missions[0]!.events.at(-1)!
  const target = row(page, event.id)
  await expect(target).toHaveCount(0)
  await button(page, 'Show more events').click()
  await target.click()
  const offset = () => page.locator('.queue').evaluate(list => list.scrollTop)
  const previous = await offset()
  expect(previous).toBeGreaterThan(0)
  await inspect(page).click()
  await exactTime(page, event.utS!)
  await page.goBack()
  await expect(inspect(page)).toBeFocused()
  await expect(page.locator('.detail h2')).toHaveText(event.title)
  expect(await offset()).toBe(previous)
  await closeDetails(page).click()
  await expect(target).toHaveAttribute('aria-pressed', 'true')
  await expect(target).toBeInViewport()
})
