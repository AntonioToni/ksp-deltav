import { expect, test } from '@playwright/test'
import { attachmentFixture, readAttached } from './fixtures/attachedPlans'
import { exitInspection, inspect, inspection, openEvent, seedInspection, storedState, watchInspection } from './fixtures/eventSignals'
import { button } from './fixtures/timeline'

test('Back after a silent deletion does not revive an obsolete detail', async ({ page, context }) => {
  const data = await seedInspection(page)
  const other = await context.newPage()
  await attachmentFixture(other)
  await page.addInitScript(() => Object.defineProperty(window, 'BroadcastChannel', { value: undefined }))
  await page.bringToFront()
  await openEvent(page, data)
  const watch = await watchInspection(page)
  await inspect(page).click()
  await expect(inspection(page)).toContainText('98.65%')
  const saved = await other.evaluate(async id => {
    const { campaigns } = window.AttachmentFixture.campaign
    const base = await campaigns.load(id)
    if (base.status !== 'ok') throw Error(base.message)
    const mission = base.value.campaign.missions[0]!
    const event = mission.events[0]!
    return campaigns.update(base.value, {
      type: 'delete-event', missionId: mission.id, missionRevision: mission.revision, eventId: event.id, eventRevision: event.revision,
    })
  }, data.id)
  if (saved.status !== 'ok') throw Error(saved.message)
  await page.goBack()
  await expect(button(page, 'Load latest')).toBeVisible()
  await expect(page.locator('.detail')).toHaveCount(0)
  await expect(button(page, 'Agenda')).toBeFocused()
  expect(await readAttached(page, data.id)).toEqual(saved.value)
  expect(await watch()).toEqual({ attempts: [], observers: 0 })
})

test('rechecking after focus retains both the selected hop and camera, and blocked reads withdraw the point', async ({ page }) => {
  const data = await seedInspection(page, 'relay')
  await openEvent(page, data)
  const old = await storedState(page, data.id)
  const watch = await watchInspection(page)
  await inspect(page).click()
  const dialog = inspection(page)
  const hop = dialog.getByRole('button', { name: /^Hop 2/ })
  await hop.click()
  await button(page, 'Zoom in').click()
  const map = dialog.getByTestId('signal-orbit-map')
  const camera = await map.getAttribute('data-camera')
  // Observe both withdrawal and revalidation, even on a fast local system.
  await map.evaluate(el => new Promise<void>(resolve => {
    const container = el.closest<HTMLElement>('.inspection-scroll')!
    let hidden = false
    const observer = new MutationObserver(() => {
      if (container.style.visibility === 'hidden') hidden = true
      else if (hidden) { observer.disconnect(); resolve() }
    })
    observer.observe(container, { attributes: true, attributeFilter: ['style'] })
    window.dispatchEvent(new Event('focus'))
  }))
  await expect(map).toHaveAttribute('data-camera', camera!)
  await expect(hop).toHaveAttribute('aria-pressed', 'true')
  await page.evaluate(() => {
    const open = indexedDB.open.bind(indexedDB)
    indexedDB.open = function (id, version) {
      if (id !== 'ksp-deltav:campaigns') return open(id, version)
      const pending = {} as IDBOpenDBRequest
      queueMicrotask(() => pending.onblocked?.(new IDBVersionChangeEvent('blocked')))
      return pending
    }
    window.dispatchEvent(new PageTransitionEvent('pageshow'))
  })
  await expect(dialog.getByRole('alert')).toContainText('Close other tabs')
  await expect(map).toHaveCount(0)
  await page.evaluate(() => Reflect.deleteProperty(indexedDB, 'open'))
  await button(page, 'Retry').click()
  await expect(dialog).toContainText('25.41%')
  await exitInspection(page).click()
  await expect(inspect(page)).toBeFocused()
  expect(await watch()).toEqual({ attempts: [], observers: 0 })
  expect(await storedState(page, data.id)).toEqual(old)
})
