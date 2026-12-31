import { test, expect, type Page } from '@playwright/test'
import { readAttached } from './fixtures/attachedPlans'
import { countCampaignWrites, openRouteReview, plannerRecords, seedRouteChecklist } from './fixtures/routeChecklist'
import { button, field, manual } from './fixtures/timeline'

const position = (p: Page) => p.evaluate(() => window.navigation.currentEntry!.index)

test('decline Escape then discard on Back, preserve Timeline context and never replay on Forward', async ({ page }) => {
  const data = await seedRouteChecklist(page, { attached: true, events: 24 })
  const before = await readAttached(page, data.id)
  const writes = await countCampaignWrites(page)
  await page.goto('/timeline')
  await page.getByRole('button', { name: /Red Horizon.*Open/ }).click()
  await manual(page, '2')
  await button(page, 'Filters').click()
  await page.getByRole('combobox', { name: 'Mission', exact: true }).selectOption(data.missions[0]!.id)
  await button(page, 'Apply').click()
  await button(page, 'Timeline').click()
  await button(page, 'Zoom in').click()
  await button(page, 'Next window').click()
  const range = () => page.locator('.gantt').evaluate(el => [el.getAttribute('data-start'), el.getAttribute('data-span')])
  const priorWindow = await range()
  const checklist = page.locator('[data-mode=Checklist]')
  await checklist.click()
  const id = data.missions[0]!.events[19]!.id
  await page.locator('.queue [data-event="' + id + '"]').click()
  const trigger = page.locator('.detail').getByRole('button', { name: 'Attached plans' })
  const scroll = () => page.locator('.queue').evaluate(el => el.scrollTop)
  await expect(trigger).toBeVisible()
  const top = await scroll()
  expect(top).toBeGreaterThan(0)
  await trigger.click()
  await button(page, 'Review route checklist').click()
  await field(page, 'Add task 4').check()
  await field(page, 'Allow possible duplicates').check()
  const index = await position(page)
  const refused = page.waitForEvent('dialog').then(async d => { await d.dismiss(); return d.message() })
  await page.keyboard.press('Escape')
  expect(await refused).toContain('Discard')
  await expect.poll(() => position(page)).toBe(index)
  await expect(button(page, 'Add 1 task')).toBeEnabled()
  await expect(field(page, 'Add task 4')).toBeChecked()
  const accepted = page.waitForEvent('dialog').then(async d => { await d.accept(); return d.message() })
  await page.goBack()
  expect(await accepted).toContain('Discard')
  await expect(trigger).toBeFocused()
  await page.goForward()
  await expect(page.getByRole('dialog', { name: 'Route checklist' })).toHaveCount(0)
  await expect(page.locator('.detail h2')).toHaveText('Instrument check 20')
  expect(await scroll()).toBe(top)
  await button(page, 'Schedule').click()
  await field(page, 'Event title').fill('Still revising')
  await expect(page.locator('.attached-entry')).toHaveCount(0)
  await page.keyboard.press('Escape')
  await button(page, 'Keep editing').click()
  await expect(field(page, 'Event title')).toHaveValue('Still revising')
  await page.keyboard.press('Escape')
  await button(page, 'Discard draft').click()
  await expect(checklist).toHaveAttribute('aria-pressed', 'true')
  await button(page, 'Timeline').click()
  await expect(page.locator('.filters')).toContainText('Duna Expedition')
  await expect(page.locator('.buffer')).toHaveText('Prep 2 min')
  await expect(button(page, 'Manual reference time')).toContainText('02:50')
  expect(await range()).toEqual(priorWindow)
  expect(await readAttached(page, data.id)).toEqual(before)
  expect(await writes()).toBe(0)
})

// Queue ordinary reads behind the provisional put to control transaction
// completion independently of input delivery. No fabricated result or timer.
async function pendingWrite(page: Page) {
  const pending = await page.evaluateHandle(() => {
    const put = IDBObjectStore.prototype.put
    const indices: number[] = []
    const index = () => window.navigation.currentEntry!.index
    const start = index()
    const record = () => indices.push(index())
    window.navigation.addEventListener('currententrychange', record)
    let held = true, puts = 0
    IDBObjectStore.prototype.put = function (...args) {
      const request = put.apply(this, args)
      if (this.transaction.db.name === 'ksp-deltav:campaigns') {
        puts++
        const wait = () => { if (held) this.count().onsuccess = wait }
        wait()
      }
      return request
    }
    return {
      start, indices, puts: () => puts,
      release() {
        held = false
        IDBObjectStore.prototype.put = put
        window.navigation.removeEventListener('currententrychange', record)
      },
    }
  })
  await button(page, 'Add 10 tasks').dblclick()
  await expect.poll(() => pending.evaluate(state => state.puts())).toBe(1)
  await expect(button(page, 'Saving…')).toBeDisabled()
  await expect(button(page, 'Cancel')).toBeDisabled()
  await expect(page.getByRole('dialog', { name: 'Checklist saved' })).toHaveCount(0)
  return pending
}

test('double submit and interrupted navigation during a provisional write only yield one receipt', async ({ page }) => {
  const data = await seedRouteChecklist(page, { attached: true })
  const writes = await countCampaignWrites(page)
  await openRouteReview(page)
  const pending = await pendingWrite(page)
  try {
    await page.keyboard.press('Escape')
    await page.evaluate(() => history.back())
    const index = await pending.evaluate(state => state.start)
    await expect.poll(() => pending.evaluate(state => state.indices)).toEqual([index - 1, index])
    await expect(button(page, 'Saving…')).toBeDisabled()
    expect(await pending.evaluate(state => state.puts())).toBe(1)
    expect(await writes()).toBe(0)
  } finally { await pending.evaluate(state => state.release()) }
  await expect(page.getByRole('dialog', { name: 'Checklist saved' })).toBeVisible()
  await button(page, 'Done').click()
  await expect(button(page, 'Attached plans')).toBeFocused()
  expect(await writes()).toBe(1)
  expect((await readAttached(page, data.id)).campaign.missions[0]!.events).toHaveLength(10)
})

test('forced closure during a pending write leaves the old or the complete record, never a prefix', async ({ page, context }) => {
  const data = await seedRouteChecklist(page, { attached: true })
  const prior = await readAttached(page, data.id)
  const plans = await plannerRecords(page)
  const fresh = await context.newPage()
  await openRouteReview(page)
  await expect(page.locator('.rc-title')).toHaveCount(10)
  const titles = await page.locator('.rc-title').allTextContents()
  await pendingWrite(page)
  await page.close({ runBeforeUnload: false })
  await fresh.goto('/timeline')
  await fresh.getByRole('button', { name: /Red Horizon.*Open/ }).click()
  const reopened = await readAttached(fresh, data.id)
  if (reopened.token === prior.token) expect(reopened).toEqual(prior)
  else {
    const mission = reopened.campaign.missions[0]!
    expect(mission.snapshot).toEqual(data.missions[0]!.snapshot)
    expect(mission.events.map(e => e.title)).toEqual(titles)
  }
  expect(await plannerRecords(fresh)).toEqual(plans)
})
