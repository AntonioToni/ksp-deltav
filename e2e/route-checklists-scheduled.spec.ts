import { test, expect } from '@playwright/test'
import { readAttached } from './fixtures/attachedPlans'
import { countCampaignWrites, seedRouteChecklist } from './fixtures/routeChecklist'
import { button, field } from './fixtures/timeline'

test('a fully dated route stays in Agenda and targets only the chosen same-name mission', async ({ page }) => {
  const data = await seedRouteChecklist(page, { attached: true, events: 1 })
  const before = await page.evaluate(async id => {
    const { plans, campaign: { campaigns } } = window.AttachmentFixture
    const base = await campaigns.load(id)
    if (base.status !== 'ok') throw Error(base.message)
    const owner = base.value.campaign.missions[0]!
    const twin = base.value.campaign.missions[1]!
    const named = await campaigns.update(base.value, {
      type: 'edit-mission', missionId: twin.id, missionRevision: twin.revision, title: owner.title,
    })
    if (named.status !== 'ok') throw Error(named.message)
    const mission = owner.snapshot!.plan.inputs.mission!
    const plan = await plans.capturePortablePlan({ mission: { ...mission, endId: 'stock:mun:encounter', waypointIds: [] } })
    if (plan.status !== 'valid') throw Error('Invalid encounter fixture')
    const result = await campaigns.update(named.value, { type: 'replace-snapshot',
      missionId: owner.id, missionRevision: owner.revision, snapshotId: owner.snapshot!.id,
      snapshotRevision: owner.snapshot!.revision, plan: plan.value })
    if (result.status !== 'ok') throw Error(result.message)
    return result.value.campaign
  }, data.id)
  const writes = await countCampaignWrites(page)
  const mission = before.missions[0]!
  const original = mission.events[0]!
  await page.goto('/timeline')
  await page.getByRole('button', { name: /Red Horizon.*Open/ }).click()
  await button(page, 'Attached plans').click()
  const picker = page.getByRole('dialog').getByRole('combobox', { name: 'Mission', exact: true })
  await picker.selectOption(before.missions[1]!.id)
  await expect(button(page, 'Review route checklist')).toHaveCount(0)
  await picker.selectOption(mission.id)
  await button(page, 'Review route checklist').click()
  const dialog = page.getByRole('dialog')
  await expect(dialog).toContainText('Mission 1 of 5')
  await expect(page.locator('.rc-step')).toHaveCount(1)
  await button(page, 'Compare task 1').click()
  await field(page, 'Existing event for task 1').selectOption(original.id)
  await expect(button(page, 'Add 0 tasks')).toBeDisabled()
  await field(page, 'Update title for task 1').check()
  const title = await page.locator('.rc-title').innerText()
  await button(page, 'Apply 1 change').click()
  await expect(dialog).toContainText('Mission 1 of 5')
  await expect(dialog).toContainText('0 unscheduled in Checklist')
  await button(page, 'View Checklist').click()
  await expect(page.locator('.todo')).toContainText('No unscheduled events in this view')
  await page.locator('[data-mode=Agenda]').click()
  await expect(page.locator('.queue .event')).toHaveCount(1)
  await expect(page.locator('.queue .event')).toContainText(title)
  const after = (await readAttached(page, data.id)).campaign
  const updated = after.missions[0]!.events[0]!
  expect(updated.revision).not.toBe(original.revision)
  expect(updated).toEqual({ ...original, revision: updated.revision, title, utS: .125, durationS: 0 })
  expect(after.missions[0]!.snapshot).toEqual(mission.snapshot)
  expect(after.missions.slice(1)).toEqual(before.missions.slice(1))
  expect(await writes()).toBe(1)
})
