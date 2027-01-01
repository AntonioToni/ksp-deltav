import { expect, test } from '@playwright/test'
import { attachmentFixture, readAttached } from './fixtures/attachedPlans'
import {
  eventGallery, exitInspection, inspect, inspection, openEvent, row, seedInspection, storedState, watchInspection,
} from './fixtures/eventSignals'
import { button } from './fixtures/timeline'

for (const [change, notice] of [
  ['reschedule', 'saved event changed'], ['delete event', 'event or its mission was removed'],
  ['replace', 'attached plan changed'], ['remove', 'attached plan changed'], ['delete', 'Campaign missing or deleted'],
  ['restore', 'restored'], ['other event', 'campaign changed elsewhere'],
] as const) {
  test('withdraw the old result on an independent tab change · ' + change, async ({ page, context, isMobile }) => {
    const capture = await eventGallery(page, isMobile)
    const data = await seedInspection(page)
    const other = await context.newPage()
    await attachmentFixture(other)
    const silent = change === 'restore' || change === 'replace'
    if (silent) await page.addInitScript(() => Object.defineProperty(window, 'BroadcastChannel', { value: undefined }))
    await page.bringToFront()
    await openEvent(page, data)
    const before = await readAttached(page, data.id)
    const watch = await watchInspection(page)
    await inspect(page).click()
    const dialog = inspection(page)
    const result = dialog.locator('.inspection-result')
    await expect(result).toBeVisible()
    const updated = await other.evaluate(async ({ id, change }) => {
      const { campaign: { campaigns }, named, plans } = window.AttachmentFixture
      const base = await campaigns.load(id)
      if (base.status !== 'ok') throw Error(base.message)
      const owner = base.value.campaign.missions[0]!
      const target = { missionId: owner.id, missionRevision: owner.revision }
      const { id: eventId, revision: eventRevision, ...details } = owner.events[change === 'other event' ? 1 : 0]!
      const association = { ...target, snapshotId: owner.snapshot!.id, snapshotRevision: owner.snapshot!.revision }
      if (change === 'reschedule' || change === 'other event') return campaigns.update(base.value, {
        ...target, type: 'edit-event', eventId, eventRevision, event: { ...details, title: 'Revised time', utS: 9205923.546383055 },
      })
      if (change === 'delete event') return campaigns.update(base.value, { ...target, type: 'delete-event', eventId, eventRevision })
      if (change === 'remove') return campaigns.update(base.value, { ...association, type: 'remove-snapshot' })
      if (change === 'replace') {
        const source = (await named.listPlans()).find(p => p.record?.name === 'Eve chain')!
        const plan = await plans.capturePortablePlan(source.state!, undefined, ['signals'])
        if (plan.status !== 'valid') throw Error('Invalid alternate plan')
        return campaigns.update(base.value, { ...association, type: 'replace-snapshot', plan: plan.value })
      }
      const backup = await campaigns.export(id)
      if (backup.status !== 'ok') throw Error(backup.message)
      const removed = await campaigns.delete(base.value)
      if (removed.status !== 'ok') throw Error(removed.message)
      if (change === 'delete') return campaigns.load(id)
      const restored = await campaigns.inspect(backup.value)
      if (restored.status !== 'ok') throw Error(restored.message)
      return restored.value.commit()
    }, { id: data.id, change })
    if (silent) await page.evaluate(() => window.dispatchEvent(new Event('focus')))
    const alert = dialog.getByRole('alert')
    await expect(alert).toContainText(notice)
    await expect(result).toHaveCount(0)
    if (change === 'reschedule') await capture('stale')
    if (change === 'delete') {
      expect(updated).toMatchObject({ status: 'error', code: 'not-found' })
      await expect(readAttached(page, data.id)).rejects.toThrow('Missing campaign')
    } else {
      if (updated.status !== 'ok') throw Error(updated.message)
      expect(updated.value.token).not.toBe(before.token)
      if (change === 'restore') expect(updated.value.campaign).toEqual(before.campaign)
      await button(page, 'Retry').click()
      if (change === 'remove') await expect(alert).toContainText('add Signals')
      else if (change === 'delete event') await expect(alert).toContainText(/no longer|removed/)
      else {
        await expect(result).toContainText(change === 'reschedule' ? 'Revised time' : 'Duna downlink check')
        if (change === 'reschedule') {
          await result.locator('summary').click()
          await expect(result).toContainText('UT 9205923.546383055 s')
        } else await expect(result.locator('.inspection-strength')).toHaveText(change === 'replace' ? '25.41%' : '98.65%')
      }
      expect(await readAttached(page, data.id)).toEqual(updated.value)
    }
    await exitInspection(page).click()
    await expect(dialog).toHaveCount(0)
    if (change === 'delete' || change === 'delete event') await expect(page.locator('.detail')).toHaveCount(0)
    if (change === 'reschedule') await expect(page.locator('.detail h2')).toHaveText('Revised time')
    expect(await watch()).toEqual({ attempts: [], observers: 0 })
  })
}

test('removing and changing an installed custom pack withdraws geometry until a matching installation returns',
  async ({ page, context }) => {
    const data = await seedInspection(page, 'custom')
    const other = await context.newPage()
    await attachmentFixture(other)
    await page.bringToFront()
    await openEvent(page, data)
    const saved = await storedState(page, data.id)
    const watch = await watchInspection(page)
    await inspect(page).click()
    const dialog = inspection(page)
    const result = dialog.locator('.inspection-result')
    await expect(result).toBeVisible()
    const key = 'ksp-deltav:custom-packs:v1'
    const original = await other.evaluate(key => {
      const value = localStorage.getItem(key)!
      localStorage.removeItem(key)
      return value
    }, key)
    await expect(dialog.getByRole('alert')).toContainText(/missing|install|restore/i)
    await expect(result).toHaveCount(0)
    await other.evaluate(({ key, original }) => {
      const installed = JSON.parse(original)
      installed.packs[0].maneuvers[0].deltaV += 1
      localStorage.setItem(key, JSON.stringify(installed))
    }, { key, original })
    await expect(dialog.getByRole('alert')).toContainText('original system configuration and calendar')
    await expect(result).toHaveCount(0)
    await other.evaluate(({ key, original }) => localStorage.setItem(key, original), { key, original })
    await expect(dialog.getByRole('alert')).toContainText('available again')
    await expect(result).toHaveCount(0)
    await button(page, 'Retry').click()
    await expect(result).toBeVisible()
    await exitInspection(page).click()
    await expect(inspect(page)).toBeFocused()
    expect(await watch()).toEqual({ attempts: [], observers: 0 })
    expect(await storedState(page, data.id)).toEqual(saved)
  })

test('storage access denied and interrupted campaign reads do not display a prior successful point', async ({ page }) => {
  const data = await seedInspection(page)
  await openEvent(page, data)
  const saved = await storedState(page, data.id)
  const watch = await watchInspection(page)
  await inspect(page).click()
  const dialog = inspection(page)
  const result = dialog.locator('.inspection-result')
  await expect(result).toBeVisible()
  for (const name of ['SecurityError', 'AbortError']) {
    await page.evaluate(name => {
      const open = indexedDB.open.bind(indexedDB)
      indexedDB.open = function (id, version) {
        if (id !== 'ksp-deltav:campaigns') return open(id, version)
        throw new DOMException('Simulated read failure', name)
      }
      window.dispatchEvent(new Event('focus'))
    }, name)
    await expect(dialog.getByRole('alert')).toContainText(name === 'SecurityError' ? 'browser storage' : 'interrupted')
    await expect(result).toHaveCount(0)
    await page.evaluate(() => Reflect.deleteProperty(indexedDB, 'open'))
    await button(page, 'Retry').click()
    await expect(result).toBeVisible()
  }
  await exitInspection(page).click()
  await expect(inspect(page)).toBeFocused()
  expect(await watch()).toEqual({ attempts: [], observers: 0 })
  expect(await storedState(page, data.id)).toEqual(saved)
})

test('late verification of event A cannot repaint event B or take focus after cancellation', async ({ page }) => {
  const data = await seedInspection(page, 'custom')
  await openEvent(page, data)
  const saved = await storedState(page, data.id)
  const watch = await watchInspection(page)
  const gate = await page.evaluateHandle(() => {
    let release!: () => void
    let held = false
    const hold = new Promise<void>(resolve => { release = resolve })
    const digest = crypto.subtle.digest.bind(crypto.subtle)
    crypto.subtle.digest = async (...args) => {
      const value = await digest(...args)
      if (document.querySelector('.event-inspection')) {
        held = true
        await hold
      }
      return value
    }
    return { release, held: () => held, disarm: () => { crypto.subtle.digest = digest } }
  })
  await inspect(page).click()
  await expect.poll(() => gate.evaluate(value => value.held())).toBe(true)
  try {
    await expect(inspection(page).getByRole('status')).toContainText('Verifying')
    await page.keyboard.press('Escape')
    await expect(inspect(page)).toBeFocused()
    await gate.evaluate(value => value.disarm())
    await button(page, 'Close event details').click()
    await row(page, data.missions[0]!.events[1]!.id).click()
    await inspect(page).click()
    await expect(inspection(page)).toContainText('Post-burn survey')
  } finally { await gate.evaluate(value => value.release()) }
  await expect(exitInspection(page)).toBeFocused()
  await inspection(page).locator('summary').click()
  await expect(inspection(page)).toContainText('UT 0 s')
  await expect(inspection(page)).not.toContainText('Duna downlink check')
  await page.goBack()
  await expect(inspect(page)).toBeFocused()
  expect(await watch()).toEqual({ attempts: [], observers: 0 })
  expect(await storedState(page, data.id)).toEqual(saved)
})

test('combined OPM and Kcalbeloh attachment remains independent of the active Stock planner', async ({ page }) => {
  const data = await seedInspection(page, 'modded')
  await openEvent(page, data)
  const saved = await storedState(page, data.id)
  const watch = await watchInspection(page)
  await inspect(page).click()
  const dialog = inspection(page)
  await expect(dialog.locator('.inspection-direction')).toContainText('Kcalbeloh')
  await expect(dialog.locator('.inspection-strength')).toHaveText('98.65%')
  await button(page, 'System').click()
  await expect(dialog.getByTestId('signal-orbit-map')).toHaveAttribute('data-scope', 'system')
  await exitInspection(page).click()
  await expect(inspect(page)).toBeFocused()
  expect(await watch()).toEqual({ attempts: [], observers: 0 })
  expect(await storedState(page, data.id)).toEqual(saved)
})
