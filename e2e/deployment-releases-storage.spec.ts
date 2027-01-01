import { test, expect, type Page } from '@playwright/test'
import { attachmentFixture, readAttached } from './fixtures/attachedPlans'
import { holdSave, interruptWrite, pendingWrite } from './fixtures/campaignTransactions'
import {
  anchorReleases, openRedHorizon, openReleaseReview, releaseGallery, releaseReceipt, releaseReview,
  releaseTitle, releaseUT, revisedDeployment, seedReleases, selectRelease,
} from './fixtures/deploymentReleases'
import { countCampaignWrites, plannerRecords } from './fixtures/routeChecklist'
import { button, field } from './fixtures/timeline'

const save = (p: Page) => button(p, 'Add 3 unscheduled releases')
const latest = (p: Page) => button(p, 'Review latest')

for (const [failure, explanation] of [
  ['quota', /space|quota/i],
  ['denied', /storage|access/i],
  ['abort', /interrupt|abort/i],
] as const) {
  test(failure + ' saves nothing, retains precise time and selection for an explicit retry', async ({ page, isMobile }) => {
    const capture = await releaseGallery(page, isMobile)
    const data = await seedReleases(page)
    const before = await readAttached(page, data.id)
    const records = await plannerRecords(page)
    const writes = await countCampaignWrites(page)
    await openReleaseReview(page)
    await anchorReleases(page)
    await selectRelease(page, 1).uncheck()
    const submit = button(page, 'Add 2 releases')
    await expect(submit).toBeEnabled()
    await interruptWrite(page, failure)
    await submit.click()
    await expect(releaseReview(page).getByRole('alert')).toContainText(explanation)
    await expect(releaseReceipt(page)).toHaveCount(0)
    await expect(selectRelease(page, 1)).not.toBeChecked()
    await expect(field(page, 'Time')).toHaveValue('05:50:00.5')
    expect(await writes()).toBe(0)
    expect(await readAttached(page, data.id)).toEqual(before)
    expect(await plannerRecords(page)).toEqual(records)
    if (failure === 'quota') await capture('recovery')
    await submit.click()
    await button(page, 'View Agenda').click()
    await expect(page.locator('[data-mode=Agenda]')).toHaveAttribute('aria-pressed', 'true')
    const mission = (await readAttached(page, data.id)).campaign.missions[0]!
    expect(mission.snapshot).toEqual(data.missions[0]!.snapshot)
    expect(mission.events.map(e => e.utS)).toEqual(releaseUT.slice(1))
    expect(mission.events.map(e => e.title)).toEqual([releaseTitle(2), releaseTitle(3)])
    expect(await writes()).toBe(1)
    expect(await plannerRecords(page)).toEqual(records)
  })
}

test('guard traversal during double activation and withhold the receipt until IndexedDB completion', async ({ page }) => {
  const data = await seedReleases(page)
  const writes = await countCampaignWrites(page)
  await openReleaseReview(page)
  const messages = await page.evaluateHandle(() => {
    const post = BroadcastChannel.prototype.postMessage
    let calls = 0
    BroadcastChannel.prototype.postMessage = function (data) {
      if (this.name === 'ksp-deltav:campaigns') calls++
      return post.call(this, data)
    }
    return () => calls
  })
  const pending = await pendingWrite(page, save(page), releaseReceipt(page))
  try {
    await page.keyboard.press('Escape')
    await page.evaluate(() => history.back())
    const index = await pending.evaluate(state => state.start)
    await expect.poll(() => pending.evaluate(state => state.indices)).toEqual([index - 1, index])
    await expect(button(page, 'Saving…')).toBeDisabled()
    expect(await pending.evaluate(state => state.puts())).toBe(1)
    expect(await writes()).toBe(0)
    expect(await messages.evaluate(count => count())).toBe(0)
  } finally { await pending.evaluate(state => state.release()) }
  await expect(releaseReceipt(page)).toBeVisible()
  expect(await messages.evaluate(count => count())).toBe(1)
  await button(page, 'Done').click()
  await expect(button(page, 'Attached plans')).toBeFocused()
  expect(await writes()).toBe(1)
  expect((await readAttached(page, data.id)).campaign.missions[0]!.events).toHaveLength(3)
})

test('forced closure during provisional write leaves the old or the complete record, never a prefix', async ({ page, context }) => {
  const data = await seedReleases(page)
  const prior = await readAttached(page, data.id)
  const records = await plannerRecords(page)
  const fresh = await context.newPage()
  await openReleaseReview(page)
  await pendingWrite(page, save(page), releaseReceipt(page))
  await page.close({ runBeforeUnload: false })
  await openRedHorizon(fresh)
  const reopened = await readAttached(fresh, data.id)
  if (reopened.token === prior.token) expect(reopened).toEqual(prior)
  else {
    const mission = reopened.campaign.missions[0]!
    expect(mission.snapshot).toEqual(data.missions[0]!.snapshot)
    expect(mission.events.map(e => e.title)).toEqual([1, 2, 3].map(releaseTitle))
    expect(reopened.campaign.missions.slice(1)).toEqual(data.missions.slice(1))
  }
  expect(await plannerRecords(fresh)).toEqual(records)
})

for (const channels of [true, false]) {
  test('two valid release reviews race with BroadcastChannel ' + (channels ? 'enabled' : 'absent'),
    async ({ page, context }) => {
      const data = await seedReleases(page)
      const records = await plannerRecords(page)
      if (!channels) await context.addInitScript(() => Object.defineProperty(window, 'BroadcastChannel', { value: undefined }))
      const tabs = [page, await context.newPage()]
      const counters = await Promise.all(tabs.map(countCampaignWrites))
      await Promise.all(tabs.map(openReleaseReview))
      await Promise.all(tabs.map(p => expect(save(p)).toBeEnabled()))
      const gates = await Promise.all(tabs.map(p => holdSave(p, save(p))))
      await Promise.all(gates.map(release => release()))
      await expect.poll(async () => (await Promise.all(tabs.map(async p =>
        await releaseReceipt(p).isVisible() ? 'saved' : await latest(p).isVisible() ? 'conflict' : 'pending'))).sort())
        .toEqual(['conflict', 'saved'])
      const loser = await latest(page).isVisible() ? page : tabs[1]!
      const winner = loser === page ? tabs[1]! : page
      await expect(save(loser)).toBeDisabled()
      await expect(releaseReceipt(loser)).toHaveCount(0)
      await latest(loser).click()
      await expect(field(loser, 'Allow possible duplicates')).not.toBeChecked()
      await expect(save(loser)).toBeDisabled()
      await expect(latest(loser)).toHaveCount(0)
      await button(winner, 'View Checklist').click()
      const stored = await readAttached(loser, data.id)
      expect(stored.campaign.missions[0]!.events.map(e => e.title)).toEqual([1, 2, 3].map(releaseTitle))
      expect(stored.campaign.missions[0]!.snapshot).toEqual(data.missions[0]!.snapshot)
      expect(await readAttached(winner, data.id)).toEqual(stored)
      expect((await Promise.all(counters.map(count => count()))).sort()).toEqual([0, 1])
      expect(await plannerRecords(page)).toEqual(records)
    })
}

for (const change of ['event edit', 'section update', 'deletion', 'delete and identical restore'] as const) {
  test('a concurrent ' + change + ' during release confirmation prevents stale publication', async ({ page, context }) => {
    const data = await seedReleases(page, { events: 1 })
    const prior = await readAttached(page, data.id)
    const records = await plannerRecords(page)
    const writes = await countCampaignWrites(page)
    const other = await context.newPage()
    await attachmentFixture(other)
    await page.bringToFront()
    await openReleaseReview(page)
    await anchorReleases(page)
    const submit = button(page, 'Add 3 releases')
    const release = await holdSave(page, submit)
    const changed = await other.evaluate(async ({ id, change, revisedDeployment }) => {
      const { campaign: { campaigns }, named, plans } = window.AttachmentFixture
      const base = await campaigns.load(id)
      if (base.status !== 'ok') throw Error(base.message)
      const owner = base.value.campaign.missions[0]!
      const target = { missionId: owner.id, missionRevision: owner.revision }
      if (change === 'event edit') {
        const { id: eventId, revision: eventRevision, ...details } = owner.events[0]!
        return campaigns.update(base.value, { ...target, type: 'edit-event', eventId, eventRevision,
          event: { ...details, title: 'Flight director update', status: 'planned', intervention: true, utS: 9201000.5 } })
      }
      if (change === 'section update') {
        const row = (await named.listPlans()).find(p => p.record?.name === revisedDeployment)!
        const plan = await plans.capturePortablePlan(row.state!, undefined, ['relay'])
        if (plan.status !== 'valid') throw Error('Invalid alternate plan')
        return campaigns.update(base.value, { ...target, type: 'replace-snapshot',
          snapshotId: owner.snapshot!.id, snapshotRevision: owner.snapshot!.revision, plan: plan.value })
      }
      const backup = await campaigns.export(id)
      if (backup.status !== 'ok') throw Error(backup.message)
      const removed = await campaigns.delete(base.value)
      if (removed.status !== 'ok') throw Error(removed.message)
      if (change === 'deletion') return campaigns.load(id)
      const incoming = await campaigns.inspect(backup.value)
      if (incoming.status !== 'ok') throw Error(incoming.message)
      return incoming.value.commit()
    }, { id: data.id, change, revisedDeployment })
    await release()
    await expect(latest(page)).toBeEnabled()
    await expect(submit).toBeDisabled()
    page.once('dialog', d => d.dismiss())
    await latest(page).click()
    await expect(field(page, 'Time')).toHaveValue('05:50:00.5')
    page.once('dialog', d => d.accept())
    await latest(page).click()
    if (change === 'deletion') {
      expect(changed).toMatchObject({ status: 'error', code: 'not-found' })
      await expect(releaseReview(page)).toContainText(/missing|deleted/i)
      await expect(readAttached(page, data.id)).rejects.toThrow('Missing campaign')
    } else {
      if (changed.status !== 'ok') throw Error(changed.message)
      expect(changed.value.token).not.toEqual(prior.token)
      if (change === 'delete and identical restore') expect(changed.value.campaign).toEqual(prior.campaign)
      await expect(save(page)).toBeEnabled()
      if (change === 'section update') await expect(releaseReview(page)).toContainText(/Higher/i)
      if (change === 'event edit') {
        await anchorReleases(page)
        await expect(releaseReview(page)).toContainText('Direct overlap')
        await expect(releaseReview(page)).toContainText('Flight director update')
      }
      expect(await readAttached(page, data.id)).toEqual(changed.value)
    }
    expect(await writes()).toBe(0)
    expect(await plannerRecords(page)).toEqual(records)
  })
}

test('a same-name custom pack changed during validation cannot publish a stale deployment', async ({ page }) => {
  const data = await seedReleases(page, { variant: 'custom' })
  const prior = await readAttached(page, data.id)
  const writes = await countCampaignWrites(page)
  await openReleaseReview(page)
  await expect(save(page)).toBeEnabled()
  const release = await holdSave(page, save(page))
  await page.evaluate(() => {
    const key = 'ksp-deltav:custom-packs:v1'
    const installed = JSON.parse(localStorage.getItem(key)!)
    installed.packs[0].maneuvers[0].deltaV += 1
    localStorage.setItem(key, JSON.stringify(installed))
  })
  await release()
  await expect(latest(page)).toBeEnabled()
  await expect(save(page)).toBeDisabled()
  expect(await readAttached(page, data.id)).toEqual(prior)
  expect(await writes()).toBe(0)
})
