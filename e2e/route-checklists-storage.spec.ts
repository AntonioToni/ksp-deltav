import { test, expect, type Page } from '@playwright/test'
import { attachmentFixture, readAttached } from './fixtures/attachedPlans'
import { countCampaignWrites, openRouteReview, plannerRecords, revisedPlan, seedRouteChecklist } from './fixtures/routeChecklist'
import { gallery } from './fixtures/routeGallery'
import { holdSave, interruptWrite } from './fixtures/campaignTransactions'
import { button, field } from './fixtures/timeline'

const save = (p: Page) => button(p, 'Add 10 tasks')
const receipt = (p: Page) => p.getByRole('dialog', { name: 'Checklist saved' })
const latest = (p: Page) => button(p, 'Review latest')
const review = (p: Page) => p.getByRole('dialog', { name: 'Route checklist' })

for (const [failure, explanation] of [
  ['quota', /space|quota/i],
  ['denied', /storage|access/i],
  ['abort', /interrupt|abort/i],
] as const) {
  test('no partial events after ' + failure + ', preserve selections and save only on explicit retry', async ({ page }) => {
    const data = await seedRouteChecklist(page, { attached: true })
    const before = await readAttached(page, data.id)
    const plans = await plannerRecords(page)
    const writes = await countCampaignWrites(page)
    await openRouteReview(page)
    await field(page, 'Add task 4').uncheck()
    const submit = button(page, 'Add 9 tasks')
    await expect(submit).toBeEnabled()
    await interruptWrite(page, failure)
    await submit.click()
    await expect(review(page).getByRole('alert')).toContainText(explanation)
    await expect(receipt(page)).toHaveCount(0)
    await expect(field(page, 'Add task 4')).not.toBeChecked()
    expect(await writes()).toBe(0)
    expect(await readAttached(page, data.id)).toEqual(before)
    expect(await plannerRecords(page)).toEqual(plans)
    await submit.click()
    await button(page, 'View Checklist').click()
    await expect(page.locator('.todo .event')).toHaveCount(9)
    await button(page, 'Attached plans').click()
    await button(page, 'Review route checklist').click()
    await expect(button(page, 'Add 0 tasks')).toBeDisabled()
    await expect(field(page, 'Add task 4')).not.toBeChecked()
    await page.keyboard.press('Escape')
    await expect(review(page)).toHaveCount(0)
    await page.reload()
    await page.getByRole('button', { name: /Red Horizon.*Open/ }).click()
    const saved = (await readAttached(page, data.id)).campaign.missions[0]!
    expect(saved.snapshot).toEqual(data.missions[0]!.snapshot)
    expect(saved.events).toHaveLength(9)
    expect(saved.events.map(e => e.title)).not.toContainEqual(expect.stringContaining('Outbound 3.1'))
    expect(await writes()).toBe(1)
    expect(await plannerRecords(page)).toEqual(plans)
  })
}

for (const channels of [true, false]) {
  test('two valid reviews race with BroadcastChannel ' + (channels ? 'enabled' : 'absent'),
    async ({ page, context }) => {
      const data = await seedRouteChecklist(page, { attached: true })
      const plans = await plannerRecords(page)
      if (!channels) await context.addInitScript(() => Object.defineProperty(window, 'BroadcastChannel', { value: undefined }))
      const tabs = [page, await context.newPage()]
      const counters = await Promise.all(tabs.map(countCampaignWrites))
      await Promise.all(tabs.map(openRouteReview))
      await Promise.all(tabs.map(p => expect(save(p)).toBeEnabled()))
      const gates = await Promise.all(tabs.map(p => holdSave(p, save(p))))
      await Promise.all(gates.map(release => release()))
      await expect.poll(async () => (await Promise.all(tabs.map(async p =>
        await receipt(p).isVisible() ? 'saved' : await latest(p).isVisible() ? 'conflict' : 'pending'))).sort())
        .toEqual(['conflict', 'saved'])
      const loser = await latest(page).isVisible() ? page : tabs[1]!
      const winner = loser === page ? tabs[1]! : page
      await expect(save(loser)).toBeDisabled()
      await expect(receipt(loser)).toHaveCount(0)
      await latest(loser).click()
      await expect(button(loser, 'Add 0 tasks')).toBeDisabled()
      await expect(latest(loser)).toHaveCount(0)
      await button(winner, 'View Checklist').click()
      await expect(winner.locator('.todo .event')).toHaveCount(10)
      const stored = await readAttached(loser, data.id)
      expect(stored.campaign.missions[0]!.events).toHaveLength(10)
      expect(stored.campaign.missions[0]!.snapshot).toEqual(data.missions[0]!.snapshot)
      expect(await readAttached(winner, data.id)).toEqual(stored)
      expect((await Promise.all(counters.map(count => count()))).sort()).toEqual([0, 1])
      expect(await plannerRecords(page)).toEqual(plans)
    })
}

for (const change of ['event edit', 'route replacement', 'delete and identical restore'] as const) {
  test('a concurrent ' + change + ' during confirmation requires fresh choices', async ({ page, context, isMobile }) => {
    const capture = await gallery(page, isMobile)
    const data = await seedRouteChecklist(page, { attached: true, events: 1 })
    const prior = await readAttached(page, data.id)
    const plans = await plannerRecords(page)
    const writes = await countCampaignWrites(page)
    const other = await context.newPage()
    await attachmentFixture(other)
    await page.bringToFront()
    await openRouteReview(page)
    await button(page, 'Select all').click()
    await field(page, 'Allow possible duplicates').check()
    const release = await holdSave(page, save(page))
    const changed = await other.evaluate(async ({ id, change, revisedPlan }) => {
      const { campaign: { campaigns }, named, plans } = window.AttachmentFixture
      const base = await campaigns.load(id)
      if (base.status !== 'ok') throw Error(base.message)
      const owner = base.value.campaign.missions[0]!
      const target = { missionId: owner.id, missionRevision: owner.revision }
      if (change === 'event edit') {
        const { id: eventId, revision: eventRevision, ...details } = owner.events[0]!
        return campaigns.update(base.value, { ...target, type: 'edit-event', eventId, eventRevision,
          event: { ...details, title: 'Flight director update', status: 'completed', notes: 'Δv 12.5' } })
      }
      if (change === 'route replacement') {
        const row = (await named.listPlans()).find(p => p.record?.name === revisedPlan)!
        const plan = await plans.capturePortablePlan(row.state!, undefined, ['mission'])
        if (plan.status !== 'valid') throw Error('Invalid alternate plan')
        return campaigns.update(base.value, { ...target, type: 'replace-snapshot',
          snapshotId: owner.snapshot!.id, snapshotRevision: owner.snapshot!.revision, plan: plan.value })
      }
      const backup = await campaigns.export(id)
      if (backup.status !== 'ok') throw Error(backup.message)
      const removed = await campaigns.delete(base.value)
      if (removed.status !== 'ok') throw Error(removed.message)
      const incoming = await campaigns.inspect(backup.value)
      if (incoming.status !== 'ok') throw Error(incoming.message)
      return incoming.value.commit()
    }, { id: data.id, change, revisedPlan })
    await release()
    if (changed.status !== 'ok') throw Error(changed.message)
    expect(changed.value.token).not.toEqual(prior.token)
    if (change === 'delete and identical restore') expect(changed.value.campaign).toEqual(prior.campaign)
    await expect(latest(page)).toBeEnabled()
    await expect(save(page)).toBeDisabled()
    if (change === 'event edit') await capture('conflict', '.rc-review .ap-path')
    page.once('dialog', d => d.dismiss())
    await latest(page).click()
    await expect(field(page, 'Allow possible duplicates')).toBeChecked()
    page.once('dialog', d => d.accept())
    await latest(page).click()
    await expect(page.locator('.rc-step')).toHaveCount(change === 'route replacement' ? 9 : 10)
    await expect(button(page, 'Add 0 tasks')).toBeDisabled()
    await button(page, 'Select all').click()
    await expect(field(page, 'Allow possible duplicates')).not.toBeChecked()
    expect(await readAttached(page, data.id)).toEqual(changed.value)
    expect(await writes()).toBe(0)
    expect(await plannerRecords(page)).toEqual(plans)
  })
}

test('removing a large installed pack during validation blocks a pending checklist', async ({ page }) => {
  const data = await seedRouteChecklist(page, { attached: true, variant: 'custom' })
  const before = await readAttached(page, data.id)
  const writes = await countCampaignWrites(page)
  await openRouteReview(page)
  await expect(save(page)).toBeEnabled()
  const release = await holdSave(page, save(page))
  // Same document. No storage notification to help the saving tab.
  await page.evaluate(() => localStorage.removeItem('ksp-deltav:custom-packs:v1'))
  await release()
  await expect(latest(page)).toBeEnabled()
  await expect(save(page)).toBeDisabled()
  expect(await readAttached(page, data.id)).toEqual(before)
  expect(await writes()).toBe(0)
})
