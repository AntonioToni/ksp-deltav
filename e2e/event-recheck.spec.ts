import { expect, test, type Page } from '@playwright/test'
import { attachmentFixture, readAttached } from './fixtures/attachedPlans'
import {
  eventGallery, exitInspection, inspect, inspection, openEvent, row, seedInspection, storedState, watchInspection,
} from './fixtures/eventSignals'
import { button } from './fixtures/timeline'
import { openRedHorizon } from './fixtures/deploymentReleases'

async function reveal(page: Page) {
  const details = inspection(page).locator('details')
  await details.locator('summary').click()
  const recheck = details.getByRole('button', { name: 'Recheck', exact: true })
  await expect(recheck).toBeVisible()
  await recheck.evaluate(element => element.scrollIntoView({ block: 'center' }))
  return recheck
}

test('Recheck keeps the selected hop, both cameras, open assumptions and reading position', async ({ page, isMobile }) => {
  const capture = await eventGallery(page, isMobile)
  const data = await seedInspection(page, 'relay')
  await openEvent(page, data)
  const before = await storedState(page, data.id)
  const watch = await watchInspection(page)
  await inspect(page).click()
  const dialog = inspection(page)
  const hop = dialog.getByRole('button', { name: /^Hop 2/ })
  await hop.click()
  const map = dialog.getByTestId('signal-orbit-map')
  await button(page, 'Zoom in').click()
  const path = await map.getAttribute('data-camera')
  await button(page, 'System').click()
  await button(page, 'Zoom out').click()
  const system = await map.getAttribute('data-camera')
  const recheck = await reveal(page)
  const position = () => dialog.locator('.inspection-scroll').evaluate(el => el.scrollTop)
  const top = await position()
  expect(top).toBeGreaterThan(0)
  if (isMobile) await recheck.tap()
  else await recheck.press('Enter')
  await expect(dialog.getByRole('status').filter({ hasText: /up to date/i })).toBeVisible()
  await expect(recheck).toBeInViewport()
  if (!isMobile) await expect(recheck).toBeFocused()
  await expect(map).toHaveAttribute('data-scope', 'system')
  await expect(map).toHaveAttribute('data-camera', system!)
  await expect(hop).toHaveAttribute('aria-pressed', 'true')
  expect(await position()).toBe(top)
  await capture('recheck')
  await button(page, 'Path').click()
  await expect(map).toHaveAttribute('data-camera', path!)
  await page.goBack()
  await expect(inspect(page)).toBeFocused()
  await expect(page.locator('.detail h2')).toHaveText('Duna downlink check')
  await capture('restored')
  expect(await watch()).toEqual({ attempts: [], observers: 0 })
  expect(await storedState(page, data.id)).toEqual(before)
})

// Let IndexedDB finish a real read, holding just its delivery to the application.
// This also lets a later transaction (including Back's return check) finish first.
async function holdRead(page: Page) {
  return page.evaluateHandle(() => {
    const database = IDBDatabase.prototype
    const transaction = database.transaction
    let finish: ((abort: boolean) => void) | undefined
    let reads = 0
    database.transaction = function (...args) {
      const tx = transaction.apply(this, args)
      if (this.name === 'ksp-deltav:campaigns' && tx.mode === 'readonly' && ++reads === 1) {
        tx.addEventListener('complete', event => {
          event.stopImmediatePropagation()
          finish = abort => {
            if (abort) tx.onabort?.(new Event('abort'))
            else tx.oncomplete?.(event)
          }
        })
      }
      return tx
    }
    return {
      held: () => Boolean(finish), reads: () => reads,
      release(abort = false) { database.transaction = transaction; finish!(abort) },
    }
  })
}

test('one pending Recheck survives a duplicate press and a failed read requires Retry', async ({ page }) => {
  const data = await seedInspection(page)
  await openEvent(page, data)
  const before = await storedState(page, data.id)
  const watch = await watchInspection(page)
  await inspect(page).click()
  const dialog = inspection(page)
  const recheck = await reveal(page)
  const gate = await holdRead(page)
  await recheck.evaluate((element: HTMLButtonElement) => { element.click(); element.click() })
  await expect.poll(() => gate.evaluate(value => value.held())).toBe(true)
  await expect(dialog.getByRole('status').filter({ hasText: /checking/i })).toBeVisible()
  await expect(recheck).toBeDisabled()
  expect(await gate.evaluate(value => value.reads())).toBe(1)
  await gate.evaluate(value => value.release(true))
  await expect(dialog.getByRole('alert')).toContainText('interrupted')
  await expect(dialog.locator('.inspection-result')).toHaveCount(0)
  await button(page, 'Retry').click()
  await expect(dialog.locator('.inspection-strength')).toHaveText('98.65%')
  await exitInspection(page).click()
  await expect(inspect(page)).toBeFocused()
  expect(await watch()).toEqual({ attempts: [], observers: 0 })
  expect(await storedState(page, data.id)).toEqual(before)
})

test('Back during Recheck expires a late failure even after opening another event and returning', async ({ page }) => {
  const data = await seedInspection(page)
  await openEvent(page, data)
  const watch = await watchInspection(page)
  await inspect(page).click()
  const recheck = await reveal(page)
  const gate = await holdRead(page)
  await recheck.click()
  await expect.poll(() => gate.evaluate(value => value.held())).toBe(true)
  for (const index of [1, 0]) {
    const event = data.missions[0]!.events[index]!
    await page.goBack()
    await expect(inspect(page)).toBeFocused()
    await button(page, 'Close event details').click()
    await row(page, event.id).click()
    await inspect(page).click()
    await expect(inspection(page)).toContainText(event.title)
  }
  await gate.evaluate(value => value.release(true))
  await (await reveal(page)).click()
  await expect(inspection(page).getByRole('status').filter({ hasText: /up to date/i })).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(inspect(page)).toBeFocused()
  expect(await watch()).toEqual({ attempts: [], observers: 0 })
})

for (const [change, reason] of [
  ['reschedule', 'saved event changed'], ['remove', 'attached plan changed'],
  ['delete', 'event or its mission was removed'], ['restore', 'restored'],
] as const) {
  test('Recheck detects a silent second tab change · ' + change, async ({ page, context, isMobile }) => {
    const capture = await eventGallery(page, isMobile)
    const data = await seedInspection(page)
    const other = await context.newPage()
    await attachmentFixture(other)
    await page.addInitScript(() => Object.defineProperty(window, 'BroadcastChannel', { value: undefined }))
    await page.bringToFront()
    await openEvent(page, data)
    const base = await readAttached(page, data.id)
    const watch = await watchInspection(page)
    await inspect(page).click()
    const dialog = inspection(page)
    const recheck = await reveal(page)
    const update = await other.evaluate(async ({ base, change }) => {
      const { campaigns } = window.AttachmentFixture.campaign
      const mission = base.campaign.missions[0]!
      const owner = { missionId: mission.id, missionRevision: mission.revision }
      const { id: eventId, revision: eventRevision, ...details } = mission.events[0]!
      if (change === 'reschedule') return campaigns.update(base, {
        ...owner, type: 'edit-event', eventId, eventRevision, event: { ...details, utS: 9205923.546383055 },
      })
      if (change === 'delete') return campaigns.update(base, { ...owner, type: 'delete-event', eventId, eventRevision })
      if (change === 'remove') return campaigns.update(base, {
        ...owner, type: 'remove-snapshot', snapshotId: mission.snapshot!.id, snapshotRevision: mission.snapshot!.revision,
      })
      const backup = await campaigns.export(base.campaign.id)
      if (backup.status !== 'ok') throw Error(backup.message)
      const removed = await campaigns.delete(base)
      if (removed.status !== 'ok') throw Error(removed.message)
      const restored = await campaigns.inspect(backup.value)
      if (restored.status !== 'ok') throw Error(restored.message)
      return restored.value.commit()
    }, { base, change })
    if (update.status !== 'ok') throw Error(update.message)
    expect(update.value.token).not.toBe(base.token)
    if (change === 'restore') expect(update.value.campaign).toEqual(base.campaign)
    await expect(dialog.locator('.inspection-strength')).toHaveText('98.65%')
    await recheck.click()
    await expect(dialog.getByRole('alert')).toContainText(reason)
    await expect(dialog.locator('.inspection-result')).toHaveCount(0)
    if (change === 'reschedule') {
      await capture('stale-recheck')
      await button(page, 'Retry').click()
      await reveal(page)
      await expect(dialog).toContainText('UT 9205923.546383055 s')
      await expect(dialog.locator('.inspection-strength')).toHaveText('98.64%')
    }
    await exitInspection(page).click()
    await expect(dialog).toHaveCount(0)
    if (change === 'delete' || change === 'restore') await expect(page.locator('.detail')).toHaveCount(0)
    expect(await readAttached(page, data.id)).toEqual(update.value)
    expect(await watch()).toEqual({ attempts: [], observers: 0 })
  })
}

test('a newer attachment notification supersedes a successful old Recheck read', async ({ page, context }) => {
  const data = await seedInspection(page)
  const other = await context.newPage()
  await attachmentFixture(other)
  await page.bringToFront()
  await openEvent(page, data)
  const base = await readAttached(page, data.id)
  const watch = await watchInspection(page)
  await inspect(page).click()
  const dialog = inspection(page)
  const recheck = await reveal(page)
  const gate = await holdRead(page)
  await recheck.click()
  await expect.poll(() => gate.evaluate(value => value.held())).toBe(true)
  const replacement = await other.evaluate(async base => {
    const { campaign: { campaigns }, named, plans } = window.AttachmentFixture
    const source = (await named.listPlans()).find(p => p.record?.name === 'Eve chain')!
    const plan = await plans.capturePortablePlan(source.state!, undefined, ['signals'])
    if (plan.status !== 'valid') throw Error('Invalid alternate plan')
    const mission = base.campaign.missions[0]!
    return campaigns.update(base, {
      type: 'replace-snapshot', missionId: mission.id, missionRevision: mission.revision, plan: plan.value,
      snapshotId: mission.snapshot!.id, snapshotRevision: mission.snapshot!.revision,
    })
  }, base)
  if (replacement.status !== 'ok') throw Error(replacement.message)
  await expect(dialog.getByRole('alert')).toContainText('attached plan changed')
  await expect(dialog.locator('.inspection-result')).toHaveCount(0)
  await button(page, 'Retry').click()
  const strength = dialog.locator('.inspection-strength')
  await expect(strength).toHaveText('25.41%')
  await gate.evaluate(value => value.release())
  await (await reveal(page)).click()
  await expect(dialog.getByRole('status').filter({ hasText: /up to date/i })).toBeVisible()
  await expect(strength).toHaveText('25.41%')
  await exitInspection(page).click()
  await expect(inspect(page)).toBeFocused()
  expect(await readAttached(page, data.id)).toEqual(replacement.value)
  expect(await watch()).toEqual({ attempts: [], observers: 0 })
})

for (const plans of [false, true]) {
  test('return respects a newer focus choice after ' + (plans ? 'plan review' : 'inspection'), async ({ page }) => {
    const data = await seedInspection(page)
    if (plans) {
      await openRedHorizon(page)
      await button(page, 'Agenda').click()
      await button(page, 'Attached plans').click()
      await expect(button(page, 'Done')).toBeVisible()
    } else {
      await openEvent(page, data)
      await inspect(page).click()
      await expect(inspection(page).locator('.inspection-strength')).toBeVisible()
    }
    const choice = plans ? '[data-mode="Checklist"]' : '[aria-label="Close event details"]'
    // Move focus just after the trap is removed, before the queued restoration frame.
    const settled = await page.evaluateHandle(({ modal, choice }) => {
      let done = false
      const observer = new MutationObserver(() => {
        if (document.querySelector(modal)) return
        observer.disconnect()
        document.querySelector<HTMLElement>(choice)!.focus()
        requestAnimationFrame(() => { done = true })
      })
      observer.observe(document.body, { childList: true })
      return () => done
    }, { modal: plans ? '.ap-review' : '.event-inspection', choice })
    await (plans ? button(page, 'Done') : exitInspection(page)).click()
    await expect.poll(() => settled.evaluate(done => done())).toBe(true)
    await expect(page.locator(choice)).toBeFocused()
  })
}
