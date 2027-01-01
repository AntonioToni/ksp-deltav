import { gallery } from './fixtures/routeGallery'
import { readFileSync } from 'node:fs'
import { test, expect, type Page } from '@playwright/test'
import { test as returningPlayer } from './fixtures/returningPlayer'
import { readAttached } from './fixtures/attachedPlans'
import { countCampaignWrites, openRouteReview, plannerRecords, revisedPlan, seedRouteChecklist } from './fixtures/routeChecklist'
import { button, field } from './fixtures/timeline'

const review = (p: Page) => button(p, 'Review route checklist')
const row = (p: Page, id: string) => p.locator('.queue [data-event="' + id + '"]')
const step = (p: Page, n: number) => p.locator('.rc-step[data-step="' + n + '"]')
const noChange = (p: Page) => expect(button(p, 'Add 0 tasks')).toBeDisabled()
const existing = (p: Page, n: number) => field(p, 'Existing event for task ' + n)

async function compare(p: Page, n: number) {
  await button(p, 'Compare task ' + n).click()
  await expect(existing(p, n)).toBeVisible()
}

returningPlayer('attach from Mission, cancel a partial selection and publish the exact ten Duna tasks once',
  async ({ page, isMobile }) => {
    const capture = await gallery(page, isMobile)
    const data = await seedRouteChecklist(page)
    const writes = await countCampaignWrites(page)
    const original = await plannerRecords(page)
    await page.goto('/')
    await button(page, 'Show breakdown').click()
    await button(page, 'Add to Timeline').click()
    const destination = page.getByRole('dialog', { name: 'Add to Timeline' })
    await destination.getByLabel('Campaign', { exact: true }).selectOption(data.id)
    await destination.getByLabel('Mission', { exact: true }).selectOption(data.missions[0]!.id)
    await button(page, 'Add plan').click()
    await button(page, 'View in Timeline').click()
    await expect(review(page)).toBeEnabled()
    const before = await readAttached(page, data.id)
    const owner = before.campaign.missions[0]!
    expect(owner.snapshot!.plan.sections).toEqual(['mission'])
    expect(owner.events).toEqual([])
    expect(await writes()).toBe(1)

    await expect(page.getByRole('dialog')).toContainText('Kerbin')
    await capture('entry')
    if (isMobile) await review(page).tap()
    else await review(page).press('Enter')
    const modal = page.getByRole('dialog', { name: 'Route checklist' })
    await expect(modal).toContainText('Red Horizon')
    await expect(modal).toContainText('Duna Expedition')
    const costs = [860, 280, 330, 330, 280, 860, 930, 130, 250, 360]
    await expect(page.locator('.rc-cost')).toHaveText(costs.map(n => n + ' m/s'))
    await expect(step(page, 3)).toContainText('Mun low orbit → Minmus low orbit · Visit 1')
    await expect(step(page, 4)).toContainText('Minmus low orbit → Mun low orbit · Visit 2')
    await capture('preview')
    const titles = await page.locator('.rc-title').allTextContents()
    await button(page, 'Select none').click()
    await noChange(page)
    for (const n of [3, 4]) await field(page, 'Add task ' + n).check()
    await expect(button(page, 'Add 2 tasks')).toBeEnabled()
    await capture('visits', '.rc-step[data-step="3"]')
    page.once('dialog', d => d.accept())
    await button(page, 'Cancel').click()
    await expect(review(page)).toBeFocused()
    expect(await readAttached(page, data.id)).toEqual(before)
    expect(await writes()).toBe(1)

    await review(page).click()
    const submit = button(page, 'Add 10 tasks')
    if (isMobile) await submit.tap()
    else await submit.press('Enter')
    await button(page, 'View Checklist').click()
    const saved = await readAttached(page, data.id)
    const mission = saved.campaign.missions[0]!
    expect(saved.token).not.toEqual(before.token)
    expect(mission.revision).not.toEqual(owner.revision)
    expect(mission).toEqual({ ...owner, revision: mission.revision, events: mission.events })
    expect(saved.campaign.missions.slice(1)).toEqual(data.missions.slice(1))
    expect(new Set(mission.events.map(e => e.id)).size).toBe(10)
    expect(mission.events).toEqual(titles.map((title, i) => ({
      id: expect.any(String), revision: expect.any(String), title, notes: '', status: 'planned',
      priority: 'normal', intervention: true, provenance: { kind: 'source', text: expect.stringContaining(' · ' + costs[i] + ' m/s · ') },
    })))
    await expect(page.locator('.todo .event')).toHaveCount(10)
    await button(page, 'Attached plans').click()
    await review(page).click()
    await noChange(page)
    await expect(page.locator('.rc-step .ap-good')).toHaveText(titles.map((title, i) =>
      'Keep event ' + (i + 1) + ' · ' + title + ' · Unscheduled · planned'))
    await page.keyboard.press('Escape')
    await expect(button(page, 'Attached plans')).toBeFocused()
    expect(await readAttached(page, data.id)).toEqual(saved)
    expect(await plannerRecords(page)).toEqual(original)
    expect(await writes()).toBe(2)
  })

async function saveEditor(p: Page) {
  await button(p, 'Save').click()
  await expect(p.locator('.editor')).toHaveCount(0)
}

const note = '🛰️ Verify fuel • Δv 280 m/s'
const title = 'Enter Mun orbit · crew A'

async function editEvents(p: Page, munId: string, cancelledId: string, duplicateTitle: string) {
  await row(p, munId).click()
  await button(p, 'Schedule').click()
  await field(p, 'Event title').fill(title)
  await field(p, 'Year').fill('1')
  await field(p, 'Day').fill('5')
  await field(p, 'Time').fill('00:00')
  await field(p, 'Duration type').selectOption('known')
  await field(p, 'Minutes').fill('1')
  await p.locator('.editor summary').click()
  await field(p, 'Notes').fill(note)
  await p.getByRole('combobox', { name: 'Status', exact: true }).selectOption('completed')
  await p.getByRole('combobox', { name: 'Priority', exact: true }).selectOption('high')
  await saveEditor(p)
  await expect(row(p, munId)).toContainText(title)
  await p.locator('[data-mode=Checklist]').click()
  await expect(row(p, munId)).toHaveCount(0)
  await row(p, cancelledId).click()
  await button(p, 'Schedule').click()
  await button(p, 'Remove start').click()
  await p.locator('.editor summary').click()
  await p.getByRole('combobox', { name: 'Status', exact: true }).selectOption('cancelled')
  await saveEditor(p)
  if (await button(p, 'Add').isVisible()) await button(p, 'Add').click()
  await button(p, 'Add event').click()
  await field(p, 'Event title').fill(duplicateTitle)
  await saveEditor(p)
}

async function update(p: Page, section: 'Signals' | 'Mission route') {
  await button(p, 'Update plan').click()
  if (section === 'Mission route') await field(p, 'Plan source').selectOption({ label: revisedPlan })
  await p.getByRole('checkbox', { name: section, exact: true }).check()
  await button(p, 'Update plan').click()
  await expect(review(p)).toBeVisible()
}

test('preserve edited Mun and ambiguous work across two plan updates, explicit regeneration and v1 restore',
  async ({ page, browser, baseURL, isMobile, viewport }) => {
    const capture = await gallery(page, isMobile)
    const data = await seedRouteChecklist(page, { attached: true })
    const original = await plannerRecords(page)
    const writes = await countCampaignWrites(page)
    const load = () => readAttached(page, data.id)
    const receiver = async () => (await load()).campaign.missions[0]!
    await openRouteReview(page)
    await button(page, 'Add 10 tasks').click()
    await button(page, 'View Checklist').click()
    const generated = (await receiver()).events
    await editEvents(page, generated[1]!.id, generated[3]!.id, generated[0]!.title)
    const before = await receiver()
    const prior = before.events
    expect(prior).toHaveLength(11)
    expect(prior[1]).toEqual({ ...generated[1], revision: expect.any(String), title, notes: note, utS: 86400,
      durationS: 60, status: 'completed', priority: 'high' })
    expect(prior[3]).toEqual({ ...generated[3], revision: expect.any(String), status: 'cancelled' })
    expect(prior[10]).toMatchObject({ title: prior[0]!.title, provenance: { kind: 'manual' } })

    await button(page, 'Attached plans').click()
    await update(page, 'Signals')
    const signals = await receiver()
    expect(signals.events).toEqual(prior)
    expect(signals.snapshot!.revision).not.toBe(before.snapshot!.revision)
    expect(signals.snapshot!.plan.inputs.mission).toEqual(before.snapshot!.plan.inputs.mission)
    expect(signals.snapshot!.plan.sections).toEqual(['mission', 'signals'])
    await review(page).click()
    await noChange(page)
    await expect(step(page, 2)).toContainText('Keep event 2 · ' + title)
    await button(page, 'Cancel').click()

    await update(page, 'Mission route')
    const revised = await receiver()
    expect(revised.events).toEqual(prior)
    expect(revised.snapshot!.plan.inputs.mission!.waypointIds).toEqual(['stock:mun:orbit', 'stock:minmus:orbit'])
    expect(revised.snapshot!.plan.inputs.signals).toEqual(signals.snapshot!.plan.inputs.signals)
    const updated = await load()
    await review(page).click()
    await noChange(page)
    await expect(page.locator('.rc-step')).toHaveCount(9)
    await expect(step(page, 8)).toContainText(/0 m\/s.*250 m\/s/)
    await expect(step(page, 9)).toContainText(/0 m\/s.*360 m\/s/)
    await compare(page, 1)
    await expect(existing(page, 1).locator('optgroup').first().locator('option')).toHaveCount(2)
    await capture('ambiguous', '.rc-compare')
    await existing(page, 1).selectOption(prior[10]!.id)
    await field(page, 'Update source for task 1').check()
    page.once('dialog', d => d.accept())
    await button(page, 'Cancel').click()
    await expect(review(page)).toBeVisible()
    expect(await load()).toEqual(updated)
    expect(await writes()).toBe(6)

    await review(page).click()
    await noChange(page)
    // Keep the first Mun visit. Do not silently link the two new departures
    // to the old Mun visit or overwrite an off-route cancelled transfer.
    const reuse = [0, 1, 2, null, null, 6, 7, 8, 9]
    for (const [i, old] of reuse.entries()) {
      if (old === null) await field(page, 'Add task ' + (i + 1)).check()
      else {
        const n = i + 1
        await compare(page, n)
        await expect(existing(page, n)).toHaveValue('')
        if (n === 2) {
          await expect(existing(page, n).locator('option[value="' + prior[0]!.id + '"]')).toBeDisabled()
          await field(page, 'Find event for task 2').fill('Verify fuel')
        }
        await existing(page, n).selectOption(prior[old]!.id)
        if (n === 2) {
          await expect(step(page, n)).toContainText(note)
          await capture('edits', '.rc-compare .rc-columns:nth-of-type(2)')
          await expect(field(page, 'Update title for task 2')).not.toBeChecked()
        }
      }
      if (i === 7) {
        await field(page, 'Update source for task 8').check()
        await capture('compare', '.rc-compare .rc-columns:nth-of-type(2)')
      }
    }
    const apply = button(page, 'Apply 3 changes')
    await expect(apply).toBeDisabled()
    await field(page, 'Allow possible duplicates').check()
    await page.locator('.rc-sequence summary').click()
    const preview = await page.locator('.rc-sequence li p').allTextContents()
    await apply.click()
    await button(page, 'View Checklist').click()
    await expect(page.locator('.todo .event')).toHaveCount(12)
    await capture('result')
    const saved = await load()
    const next = saved.campaign.missions[0]!
    expect(next.snapshot).toEqual(revised.snapshot)
    expect(saved.campaign.missions.slice(1)).toEqual(data.missions.slice(1))
    expect(next.events.map(e => e.title)).toEqual(preview)
    expect(new Set(next.events.map(e => e.id)).size).toBe(13)
    const changed = next.events[10]!
    expect(changed.revision).not.toBe(prior[8]!.revision)
    expect(changed.provenance).toEqual({ kind: 'source', text: expect.stringContaining('0 m/s · Ideal') })
    expect(changed.provenance).toMatchObject({ text: expect.stringContaining('Reference 250 m/s') })
    expect(next.events).toEqual([...prior.slice(0, 6), ...next.events.slice(6, 8), ...prior.slice(6, 8),
      { ...prior[8], revision: changed.revision, provenance: changed.provenance }, ...prior.slice(9)])
    await button(page, 'Attached plans').click()
    await review(page).click()
    await noChange(page)
    await expect(step(page, 2)).toContainText('Keep event 2 · ' + title)
    await page.keyboard.press('Escape')
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await page.reload()
    await page.getByRole('button', { name: /Red Horizon.*Open/ }).click()
    await page.locator('.tl .campaign').click()
    page.once('dialog', d => d.accept())
    const download = page.waitForEvent('download')
    await button(page, 'Export backup').click()
    const buffer = readFileSync(await (await download).path())
    expect(JSON.parse(buffer.toString())).toEqual({ kind: 'ksp-deltav-campaign', version: 1, campaign: saved.campaign })
    expect(await load()).toEqual(saved)
    expect(await writes()).toBe(7)
    expect(await plannerRecords(page)).toEqual(original)

    const fresh = await browser.newPage({ baseURL, isMobile, hasTouch: isMobile, viewport })
    try {
      const imports = await countCampaignWrites(fresh)
      await fresh.goto('/timeline')
      await button(fresh, 'Restore backup').click()
      await fresh.locator('input[type=file]').setInputFiles({ name: 'Duna.json', mimeType: 'application/json', buffer })
      await button(fresh, 'Confirm restore').click()
      await button(fresh, 'Attached plans').click()
      await review(fresh).click()
      await noChange(fresh)
      const imported = await readAttached(fresh, data.id)
      expect(imported.campaign).toEqual(saved.campaign)
      expect(imported.token).not.toEqual(saved.token)
      // No automatic re-identification, even when every ID and revision is present.
      for (const [i, position] of [0, 1, 2, 6, 7, 8, 9, 10, 11].entries()) {
        await compare(fresh, i + 1)
        await expect(existing(fresh, i + 1)).toHaveValue('')
        await existing(fresh, i + 1).selectOption(next.events[position]!.id)
      }
      await noChange(fresh)
      fresh.once('dialog', d => d.accept())
      await button(fresh, 'Cancel').click()
      await expect(review(fresh)).toBeVisible()
      expect(await readAttached(fresh, data.id)).toEqual(imported)
      expect(await imports()).toBe(1)
    } finally { await fresh.close() }
  })
