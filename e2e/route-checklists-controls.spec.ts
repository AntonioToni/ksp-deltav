import { test, expect, type Page } from '@playwright/test'
import { readAttached } from './fixtures/attachedPlans'
import { countCampaignWrites, openRouteReview, seedRouteChecklist } from './fixtures/routeChecklist'
import { gallery } from './fixtures/routeGallery'
import { button, field } from './fixtures/timeline'

test('500 events allow a reviewed move but no extra addition, including the dated first row', async ({ page, isMobile }) => {
  const capture = await gallery(page, isMobile)
  const data = await seedRouteChecklist(page, { attached: true, events: 500 })
  const original = data.missions[0]!.events
  const writes = await countCampaignWrites(page)
  await openRouteReview(page)
  const modal = page.locator('.rc-review')
  await field(page, 'Add task 1').check()
  await expect(modal.getByRole('alert')).toContainText('500 events')
  await expect(button(page, 'Add 1 task')).toBeDisabled()
  await capture('capacity')
  await button(page, 'Select none').click()
  for (const [task, i] of [[1, 499], [2, 0]] as const) {
    await button(page, 'Compare task ' + task).click()
    await field(page, 'Find event for task ' + task).fill(original[i]!.title)
    await field(page, 'Existing event for task ' + task).selectOption(original[i]!.id)
  }
  await expect(modal).toContainText('00:00:00.125')
  await expect(modal).toContainText('Choose order')
  await field(page, 'Keep stored order').check()
  await expect(button(page, 'Add 0 tasks')).toBeDisabled()
  await page.keyboard.press('ArrowRight')
  await expect(field(page, 'Use route order')).toBeChecked()
  await page.locator('.rc-sequence summary').click()
  await expect(page.locator('.rc-sequence li').first()).toContainText('Instrument check 500')
  await button(page, 'Next 25').click()
  await expect(page.locator('.rc-sequence li').first()).toContainText('Instrument check 26')
  await expect(field(page, 'Use route order')).toBeChecked()
  expect(await writes()).toBe(0)
  await button(page, 'Apply 2 changes').press('Enter')
  await button(page, 'View Checklist').click()
  await expect(page.locator('.todo .event').first()).toContainText('Instrument check 500')
  const result = await readAttached(page, data.id)
  expect(result.campaign.missions[0]!.events).toEqual([original[499], ...original.slice(1, -1), original[0]])
  expect(await writes()).toBe(1)
})

async function dimensions(page: Page) {
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))))
  const layout = await page.locator('.rc-review').evaluate(panel => {
    const body = panel.querySelector('.ap-body')!
    const area = body.getBoundingClientRect()
    const targets = Array.from(panel.querySelectorAll('footer button, .rc-line label, .rc-line button, select'))
    return {
      overflow: Math.max(panel.scrollWidth - panel.clientWidth, body.scrollWidth - body.clientWidth),
      visible: area.height,
      footer: panel.querySelector('footer')!.getBoundingClientRect().bottom - window.innerHeight,
      minTarget: Math.min(...targets.map(t => t.getBoundingClientRect().height)),
    }
  })
  expect(layout.overflow).toBeLessThanOrEqual(1)
  expect(layout.footer).toBeLessThanOrEqual(1)
  expect(layout.visible).toBeGreaterThan(44)
  expect(layout.minTarget).toBeGreaterThanOrEqual(44)
}

test('long names, one searchable comparison, zoom, short sheets and visible keyboard focus', async ({ page }) => {
  const data = await seedRouteChecklist(page, { attached: true, events: 4, long: true })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await openRouteReview(page)
  const dialog = page.getByRole('dialog', { name: 'Route checklist' })
  await expect(dialog).toContainText(data.missions[0]!.title)
  await button(page, 'Compare task 1').press('Enter')
  await page.keyboard.press('Tab')
  await expect(field(page, 'Find event for task 1')).toBeFocused()
  await expect(field(page, 'Find event for task 1')).toHaveCSS('outline-style', 'solid')
  await field(page, 'Existing event for task 1').selectOption(data.missions[0]!.events[0]!.id)
  await field(page, 'Add task 2').check()
  for (const [width, height, size] of [[1280, 720, 16], [390, 844, 20], [320, 568, 16], [667, 320, 16], [390, 356, 16]] as const) {
    await page.setViewportSize({ width, height })
    await page.evaluate(px => { document.documentElement.style.fontSize = px + 'px' }, size)
    await dimensions(page)
    await button(page, 'Check duplicates').click()
    await expect(field(page, 'Allow possible duplicates')).toBeFocused()
    await expect(field(page, 'Allow possible duplicates')).toBeInViewport()
  }
  await field(page, 'Allow possible duplicates').press('Space')
  await expect(button(page, 'Add 1 task')).toBeEnabled()
  await field(page, 'Add task 3').check()
  await expect(button(page, 'Add 2 tasks')).toBeDisabled()
  await expect(field(page, 'Allow possible duplicates')).not.toBeChecked()
  page.once('dialog', d => d.accept())
  await page.keyboard.press('Escape')
  await expect(dialog).toHaveCount(0)
  expect((await readAttached(page, data.id)).campaign).toEqual(data)
})

test('zero actionable steps and an attachment without Mission preserve existing work', async ({ page }) => {
  const data = await seedRouteChecklist(page, { attached: true, events: 1 })
  const before = await page.evaluate(async id => {
    const { plans, campaign: { campaigns } } = window.AttachmentFixture
    const base = await campaigns.load(id)
    if (base.status !== 'ok') throw Error(base.message)
    const owner = base.value.campaign.missions[0]!
    const mission = owner.snapshot!.plan.inputs.mission!
    const captured = await plans.capturePortablePlan({ mission: { ...mission, endId: mission.startId, waypointIds: [] } })
    if (captured.status !== 'valid') throw Error('Invalid zero-distance fixture')
    const result = await campaigns.update(base.value, { type: 'replace-snapshot',
      missionId: owner.id, missionRevision: owner.revision, snapshotId: owner.snapshot!.id,
      snapshotRevision: owner.snapshot!.revision, plan: captured.value })
    if (result.status !== 'ok') throw Error(result.message)
    return result.value
  }, data.id)
  const writes = await countCampaignWrites(page)
  await openRouteReview(page)
  await expect(page.locator('.rc-review').getByRole('alert')).toContainText('no actionable steps')
  await expect(button(page, 'Add 0 tasks')).toBeDisabled()
  await button(page, 'Cancel').click()
  expect(await writes()).toBe(0)
  expect(await readAttached(page, data.id)).toEqual(before)
  await button(page, 'Replace entire plan').click()
  await page.getByRole('checkbox', { name: 'Signals', exact: true }).check()
  await field(page, 'Remove unselected sections').check()
  await button(page, 'Replace entire plan').click()
  await expect(page.getByRole('dialog')).toContainText('choose Update plan and include Mission route')
  await expect(button(page, 'Review route checklist')).toHaveCount(0)
  expect(await writes()).toBe(1)
  expect((await readAttached(page, data.id)).campaign.missions[0]!.events).toEqual(data.missions[0]!.events)
  await button(page, 'Done').click()
  await page.locator('[data-mode=Checklist]').click()
  await button(page, 'Filters').click()
  await page.getByRole('dialog').getByRole('combobox', { name: 'Mission' }).selectOption(data.missions[0]!.id)
  await button(page, 'Apply').click()
  await expect(page.locator('.todo')).toContainText('Review a route in Attached plans')
  await button(page, 'Attached plans').click()
  await expect(button(page, 'Update plan')).toBeEnabled()
})
