import { activateLauncher, expectMapLauncher } from './helpers/mapActions'
import { inspectAt } from './helpers/contextBody'
import { expect, test, type Page } from './fixtures/returningPlayer'
import { test as unseeded } from '@playwright/test'
import { stockPack } from '../src/data/stock'
import { captureWorkingDraft } from '../src/planning/snapshots'
import { defaultMission } from '../src/planning/state'
import { accessWorkingRecord as working } from './fixtures/workingRecords'
import { setBreakdown } from './helpers/breakdownDisclosure'
import { expectedMission, itineraryPanel } from './helpers/itinerary'

const origin = 'stock:kerbin:surface'
const destination = 'stock:duna:surface'
const duna = 'stock:duna:orbit'
const mun = 'stock:mun:orbit'
const minmus = 'stock:minmus:orbit'
const visits = [mun, minmus, mun]
const map = (page: Page) => page.locator('svg[data-map-presentation]')
const node = (page: Page, id: string) => map(page).locator(`[data-node-id="${id}"]`)
const picker = (page: Page) => page.locator('[data-map-actions]')
const panel = (page: Page) => page.locator('[role="dialog"][data-context-panel]')
const command = (page: Page, name: string) => panel(page).getByRole('button', { name, exact: true })
const total = (page: Page) => page.getByTestId('route-total')
const budget = (ids: string[]) =>
  expectedMission(stockPack, origin, destination, 'one-way', ids).totalDeltaV.toLocaleString('en-US') + ' m/s'

// Start each visit test with an independent, validated working record. The
// actual planner owns all later reads, validation and persistence.
async function restored(page: Page, waypointIds = visits) {
  const mission = { ...defaultMission(stockPack, true), startId: origin, endId: destination, waypointIds }
  const captured = await captureWorkingDraft({ mission })
  if (captured.status !== 'valid') throw new Error('Invalid Stock test mission')
  await page.goto('/favicon.svg')
  await working(page, { version: 1, revision: 'seed', createdAt: 1, updatedAt: 1, draft: captured.value })
  await page.goto('./')
  await expect(total(page)).toHaveText(budget(waypointIds))
  await expect(node(page, destination)).toHaveAttribute('aria-pressed', 'true')
  return mission
}

async function watchWrites(page: Page) {
  const counter = await page.evaluateHandle(() => {
    let writes = 0
    const put = IDBObjectStore.prototype.put
    IDBObjectStore.prototype.put = function (...args) {
      if (this.name === 'working') writes++
      return put.apply(this, args)
    }
    return () => writes
  })
  return () => counter.evaluate(read => read())
}

async function center(page: Page, id: string) {
  return node(page, id).evaluate(marker => {
    const rect = marker.querySelector('.state-circle')!.getBoundingClientRect()
    const x = Math.round(rect.left + rect.width / 2)
    const y = Math.round(rect.top + rect.height / 2)
    if (!marker.contains(document.elementFromPoint(x, y))) throw new Error('Obscured map point')
    return { x, y }
  })
}

unseeded('rapid Mission retargeting follows the latest point and keeps primary input outside the panel inert', async ({ page, hasTouch }) => {
  await page.setViewportSize({ width: 1280, height: 720 })
  await page.goto('./?case=context')
  await expectMapLauncher(picker(page), hasTouch)
  await page.evaluate(() => document.fonts.ready)
  const url = page.url()
  const camera = await map(page).getAttribute('viewBox')
  const first = await center(page, mun)
  const second = await center(page, duna)
  const requests = await page.evaluateHandle(() => {
    const events: MouseEvent[] = []
    document.addEventListener('contextmenu', event => events.push(event), true)
    return () => events.map(event => event.defaultPrevented)
  })
  const right = { button: 'right' } as const
  await page.mouse.click(first.x, first.y, right)
  await expect(panel(page)).toHaveAccessibleName('Mun low orbit')
  await page.mouse.click(second.x, second.y, right)
  await expect(panel(page)).toHaveAccessibleName('Duna low orbit')
  await page.mouse.click(second.x + 3, second.y, right)
  await expect(panel(page)).toHaveCount(1)
  const bounds = (await panel(page).boundingBox())!
  expect(bounds.width).toBe(288)
  expect(Math.abs(bounds.x - (second.x + 3 + 8))).toBeLessThanOrEqual(1)
  expect(Math.abs(bounds.y - (second.y + 8))).toBeLessThanOrEqual(1)
  await expect(page.locator('[data-action-target]')).toHaveAttribute('data-action-target', duna)
  await panel(page).locator('h2').click(right)
  await expect(panel(page)).toHaveAccessibleName('Duna low orbit')
  await expect(command(page, 'Set destination')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(node(page, duna)).toBeFocused()
  await expect(page.locator('[data-action-target]')).toHaveCount(0)
  await page.mouse.click(second.x, second.y, right)
  await expect(panel(page)).toBeVisible()
  await page.mouse.click(second.x, second.y)
  await expect(panel(page)).toHaveCount(0)
  await page.getByRole('button', { name: 'Fit map to view' }).click(right)
  await expect(panel(page)).toHaveCount(0)
  expect(await requests.evaluate(read => read())).toEqual([true, true, true, false, true, false])
  await expect(map(page)).toHaveAttribute('viewBox', camera!)
  await expect(page).toHaveURL(url)
  expect(await working(page)).toBeUndefined()
})

test('phone picker, Tab and keyboard invocation leave the next primary selection available', async ({ page, hasTouch }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('./')
  const activate = hasTouch ? 'tap' : 'click'
  const trigger = picker(page)
  await expectMapLauncher(trigger, hasTouch)
  await trigger.press('Enter')
  await expect(trigger).toHaveAccessibleName('Cancel picking a target')
  await expect(page.getByRole('status').filter({ hasText: 'Pick a marker' })).toBeVisible()
  await expect(trigger).toHaveAttribute('aria-pressed', 'true')
  await page.keyboard.press('Escape')
  await expect(trigger).toHaveAttribute('aria-pressed', 'false')
  await activateLauncher(trigger, hasTouch)
  await expect(trigger).toHaveAttribute('aria-pressed', 'true')
  const point = node(page, duna)
  await point[activate]()
  await expect(panel(page)).toHaveAccessibleName('Duna low orbit')
  const close = command(page, 'Close actions')
  await expect(close).toBeFocused()
  expect((await command(page, 'Set origin').boundingBox())!.height).toBeGreaterThanOrEqual(48)
  await page.keyboard.press('Tab')
  await expect(command(page, 'Set origin')).toBeFocused()
  await page.keyboard.press('Shift+Tab')
  await expect(close).toBeFocused()
  await close[activate]()
  await expect(point).toBeFocused()
  await page.keyboard.press('Shift+F10')
  await expect(panel(page)).toHaveAccessibleName('Duna low orbit')
  await page.keyboard.press('Escape')
  await expect(point).toBeFocused()
  expect(await working(page)).toBeUndefined()
  await page.keyboard.press('Space')
  await expect.poll(async () => (await working(page))?.draft.inputs.mission.startId).toBe(duna)
})

test('reviews Duna low orbit without replacing the surface destination and saves only on Apply', async ({ page }) => {
  await page.goto('./')
  await node(page, origin).press('Enter')
  await node(page, destination).press('Enter')
  await expect(total(page)).toHaveText(budget([]))
  await expect.poll(async () => (await working(page))?.draft.inputs.mission.endId).toBe(destination)
  const before = (await working(page))!
  const writes = await watchWrites(page)
  const camera = await map(page).getAttribute('viewBox')
  await node(page, duna).click({ button: 'right' })
  await expect(panel(page)).toHaveAccessibleName('Duna low orbit')
  await expect(panel(page)).toContainText('Duna surface')
  const add = command(page, 'Add stop')
  await add.click()
  await expect(panel(page)).toContainText('Duna low orbit')
  await expect(panel(page)).toContainText(budget([duna]))
  await command(page, 'Cancel').click()
  await expect(add).toBeFocused()
  expect(await working(page)).toEqual(before)
  expect(await writes()).toBe(0)
  await page.keyboard.press('Enter')
  await command(page, 'Apply').click()
  await expect(total(page)).toHaveText(budget([duna]))
  await expect(node(page, duna)).toHaveAttribute('data-waypoint-indexes', '1')
  await expect.poll(async () => (await working(page))?.draft.inputs).toEqual({
    mission: { ...before.draft.inputs.mission, waypointIds: [duna] },
  })
  expect(await writes()).toBe(1)
  await expect(map(page)).toHaveAttribute('viewBox', camera!)
})

test('cancels removing stop 3 then moves only the second Mun occurrence earlier', async ({ page }) => {
  const mission = await restored(page)
  const writes = await watchWrites(page)
  const point = node(page, mun)
  await expect(point).toHaveAttribute('data-waypoint-indexes', '1,3')
  await point.press('Shift+F10')
  await command(page, 'Manage visits').click()
  await expect(command(page, 'Stop 1 · Mun low orbit')).toBeVisible()
  await command(page, 'Stop 3 · Mun low orbit').click()
  await expect(command(page, 'Move later')).toBeDisabled()
  await command(page, 'Remove stop').click()
  await expect(command(page, 'Cancel')).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(command(page, 'Remove stop')).toBeFocused()
  expect((await working(page))?.draft.inputs).toEqual({ mission })
  expect(await writes()).toBe(0)
  await command(page, 'Move earlier').click()
  await command(page, 'Apply').click()
  const waypointIds = [mun, mun, minmus]
  await expect(point).toHaveAttribute('data-waypoint-indexes', '1,2')
  await expect(total(page)).toHaveText(budget(waypointIds))
  await expect.poll(async () => (await working(page))?.draft.inputs).toEqual({ mission: { ...mission, waypointIds } })
  expect(await writes()).toBe(1)
})

test('inserts before the second Mun occurrence and explains the fourth-stop limit', async ({ page }) => {
  const mission = await restored(page)
  const writes = await watchWrites(page)
  const point = node(page, duna)
  await point.press('Shift+F10')
  await command(page, 'Insert before…').click()
  await command(page, 'Stop 3 · Mun low orbit').click()
  await command(page, 'Apply').click()
  const waypointIds = [mun, minmus, duna, mun]
  await expect(node(page, mun)).toHaveAttribute('data-waypoint-indexes', '1,4')
  await expect(total(page)).toHaveText(budget(waypointIds))
  await expect.poll(async () => (await working(page))?.draft.inputs).toEqual({ mission: { ...mission, waypointIds } })
  await point.press('Shift+F10')
  await expect(command(page, 'Add stop')).toBeDisabled()
  await expect(command(page, 'Add stop')).toHaveAccessibleDescription(/four stops/i)
  expect(await writes()).toBe(1)
})

test('returns from Duna reference details to the same camera and repeated-visit breakdown', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  const mission = await restored(page)
  await setBreakdown(page, true)
  const breakdown = itineraryPanel(page).locator('[data-results-scroll]')
  await expect(breakdown).toBeVisible()
  const burns = await breakdown.innerText()
  await node(page, duna).press('Shift+F10')
  const camera = await map(page).getAttribute('viewBox')
  await command(page, 'View body information').click()
  const summary = page.getByRole('dialog', { name: 'Body information for Duna' })
  await expect(summary).toBeVisible()
  await expect(panel(page)).toHaveCount(0)
  await summary.getByRole('button', { name: 'View full body details' }).click()
  const reader = page.getByRole('dialog', { name: 'Body library' })
  await expect(reader.getByRole('article', { name: 'Body details' }).getByRole('heading', { name: 'Duna', exact: true })).toBeVisible()
  await reader.getByRole('button', { name: 'Return to Mission' }).click()
  await expect(node(page, duna)).toBeFocused()
  await expect(breakdown).toBeVisible()
  expect(await breakdown.innerText()).toBe(burns)
  await expect(map(page)).toHaveAttribute('viewBox', camera!)
  expect((await working(page))?.draft.inputs).toEqual({ mission })
})

test('rejects a held pick through reflow and distinguishes delayed delivery from a real resize', async ({ page, hasTouch }) => {
  await page.setViewportSize({ width: 1280, height: 720 })
  await page.goto('./')
  await activateLauncher(picker(page), hasTouch)
  await expect(picker(page)).toHaveAttribute('aria-pressed', 'true')
  const { x, y } = await center(page, duna)
  await page.mouse.move(x, y)
  await page.mouse.down()
  await page.setViewportSize({ width: 1280, height: 718 })
  await page.mouse.up()
  await expect(panel(page)).toHaveCount(0)
  await expect(node(page, duna)).toHaveAttribute('aria-pressed', 'false')
  await page.keyboard.press('Escape')
  await expect(picker(page)).toHaveAttribute('aria-pressed', 'false')

  // Hold only the new SVG observer's first delivery. Layout, camera updates
  // and the pointer dispatch all run through their normal browser paths.
  const delivery = await page.evaluateHandle(() => {
    const Native = window.ResizeObserver
    let held = true
    let deliver: (() => void) | undefined
    window.ResizeObserver = class extends Native {
      constructor(notify: ResizeObserverCallback) {
        super((entries, observer) => {
          if (held && entries.some(entry => entry.target.matches('svg[data-map-presentation]'))) {
            deliver = () => notify(entries, observer)
          } else notify(entries, observer)
        })
      }
    }
    return {
      pending: () => !!deliver,
      release() {
        held = false
        window.ResizeObserver = Native
        deliver?.()
      },
    }
  })
  await node(page, duna).click({ button: 'right' })
  await expect(panel(page)).toHaveAccessibleName('Duna low orbit')
  await expect.poll(() => delivery.evaluate(control => control.pending())).toBe(true)
  await delivery.evaluate(control => control.release())
  await command(page, 'Set origin').click()
  await expect(command(page, 'Apply')).toBeEnabled()
  await page.setViewportSize({ width: 1152, height: 720 })
  await expect(panel(page)).toHaveCount(0)
  expect(await working(page)).toBeUndefined()
})

test('withdraws a pending review when another tab replaces the working plan', async ({ page }) => {
  const mission = await restored(page, [])
  await node(page, duna).press('Shift+F10')
  await command(page, 'Add stop').click()
  await expect(command(page, 'Apply')).toBeEnabled()
  const saved = (await working(page))!
  const other = await captureWorkingDraft({ mission: { ...mission, waypointIds: [mun] } })
  if (other.status !== 'valid') throw new Error('Invalid replacement')
  const newer = { ...saved, revision: 'newer', draft: other.value }
  await working(page, newer)
  await page.evaluate(() => window.dispatchEvent(new Event('focus')))
  const notice = page.getByRole('alert').filter({ hasText: 'The saved working plan needs your review.' })
  await expect(notice).toBeVisible()
  await expect(panel(page)).toHaveCount(0)
  await notice.getByRole('button', { name: 'Load saved plan' }).click()
  await expect(node(page, mun)).toHaveAttribute('data-waypoint-indexes', '1')
  await expect(node(page, duna)).toHaveAttribute('aria-pressed', 'false')
  expect(await working(page)).toEqual(newer)
})

test('a newer keyboard focus owner wins when dismissal coincides with leaving the dialog', async ({ page }) => {
  await page.goto('./')
  const point = node(page, mun)
  await point.press('Shift+F10')
  await expect(panel(page)).toBeVisible()
  const zoom = page.getByRole('button', { name: 'Zoom in', exact: true })
  // Focus the next control at the first opportunity after the background
  // is restored, before any deferred focus callback could run.
  await page.evaluate(() => {
    const observer = new MutationObserver(() => {
      const button = document.querySelector<HTMLElement>('button[aria-label="Zoom in"]')
      if (!button || document.querySelector('[data-context-panel]') || button.closest('[aria-hidden=true]')) return
      observer.disconnect()
      button.focus()
    })
    observer.observe(document.body, { childList: true, subtree: true, attributeFilter: ['aria-hidden'] })
  })
  await page.keyboard.press('Escape')
  await expect(zoom).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(page.getByRole('button', { name: 'Fit map to view' })).toBeFocused()
  expect(await working(page)).toBeUndefined()
})

test('applies an explicit destination without consuming the primary origin pick', async ({ page }) => {
  await page.goto('./')
  await node(page, destination).press('Shift+F10')
  await command(page, 'Set destination').click()
  await command(page, 'Apply').click()
  await expect.poll(async () => (await working(page))?.draft.inputs.mission).toMatchObject({
    startId: null, endId: destination,
  })
  await node(page, origin).press('Enter')
  await expect(total(page)).toHaveText(budget([]))
  await node(page, duna).press('Shift+F10')
  await command(page, 'Set origin').click()
  await command(page, 'Apply').click()
  await expect.poll(async () => (await working(page))?.draft.inputs.mission).toMatchObject({
    startId: duna, endId: destination,
  })
})

test('keeps short landscape controls reachable, scrolls the sheet locally and cancels a returning drag', async ({ page, hasTouch }) => {
  await page.setViewportSize({ width: 667, height: 375 })
  await page.goto('./')
  const trigger = picker(page)
  await expectMapLauncher(trigger, hasTouch)
  if (!hasTouch) {
    await page.getByRole('button', { name: 'Fit map to view' }).focus()
    await page.keyboard.press('Tab')
    await expect(trigger).toBeFocused()
  }
  await expect(trigger).toBeInViewport({ ratio: 1 })
  const triggerBox = (await trigger.boundingBox())!
  const viewport = (await map(page).boundingBox())!
  expect(triggerBox.y + triggerBox.height).toBeLessThanOrEqual(viewport.y + viewport.height)
  await activateLauncher(trigger, hasTouch)
  const { x, y } = await center(page, duna)
  await page.mouse.move(x, y)
  await page.mouse.down()
  await page.mouse.move(x + 16, y + 6)
  await page.mouse.move(x, y)
  await page.mouse.up()
  await expect(trigger).toHaveAttribute('aria-pressed', 'false')
  await expect(panel(page)).toHaveCount(0)
  await node(page, duna).press('Shift+F10')
  await expect(panel(page)).toHaveAccessibleName('Duna low orbit')
  const close = command(page, 'Close actions')
  await expect(close).toBeFocused()
  await page.keyboard.press('Shift+Tab')
  await expect(command(page, 'View body information')).toBeFocused()
  await expect.poll(() => panel(page).evaluate(item => item.scrollTop)).toBeGreaterThan(0)
  await page.keyboard.press('Tab')
  await expect(close).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(node(page, duna)).toBeFocused()
  expect(await working(page)).toBeUndefined()
})

unseeded('Back leaves an uncommitted review without inserting a history step or replaying it on Forward', async ({ page, hasTouch }) => {
  await page.goto('/bodies')
  const library = page.getByRole('region', { name: 'Body library' })
  await expect(library).toBeVisible()
  await page.getByRole('navigation', { name: 'Workspaces' }).getByRole('link', { name: 'Mission', exact: true }).click()
  await expectMapLauncher(picker(page), hasTouch)
  const url = page.url()
  const count = await page.evaluate(() => history.length)
  await node(page, mun).press('Shift+F10')
  await command(page, 'Set origin').click()
  await expect(command(page, 'Apply')).toBeEnabled()
  expect(await page.evaluate(() => history.length)).toBe(count)
  await page.goBack()
  await expect(library).toBeVisible()
  await expect(panel(page)).toHaveCount(0)
  await page.goForward()
  await expect(page).toHaveURL(url)
  await expectMapLauncher(picker(page), hasTouch)
  await expect(panel(page)).toHaveCount(0)
  expect(await working(page)).toBeUndefined()
})

for (const interruption of ['Escape', 'Shift']) {
  test('held Mission picker consumes the click after ' + interruption, async ({ page, hasTouch }) => {
    await page.setViewportSize({ width: 1280, height: 720 })
    await page.goto('./')
    const trigger = picker(page)
    await activateLauncher(trigger, hasTouch)
    await expect(trigger).toHaveAttribute('aria-pressed', 'true')
    expect(await working(page)).toBeUndefined()
    const writes = await watchWrites(page)
    const camera = await map(page).getAttribute('viewBox')
    const { x, y } = await center(page, mun)
    await page.mouse.move(x, y)
    await page.mouse.down()
    if (interruption === 'Escape') {
      await page.keyboard.press('Escape')
      await expect(trigger).toHaveAttribute('aria-pressed', 'false')
    } else await page.keyboard.down('Shift')
    await page.mouse.up()
    if (interruption === 'Shift') await page.keyboard.up('Shift')

    await expect(map(page).locator('[data-node-id][aria-pressed="true"]')).toHaveCount(0)
    await expect(panel(page)).toHaveCount(0)
    await expect(trigger).toHaveAttribute('aria-pressed', 'false')
    await expect(trigger).toBeFocused()
    await expect(map(page)).toHaveAttribute('viewBox', camera!)
    expect(await working(page)).toBeUndefined()
    expect(await writes()).toBe(0)

    // Same mouse, same coordinates. A new press must work immediately.
    await page.mouse.click(x, y)
    await expect(node(page, mun)).toHaveAttribute('aria-pressed', 'true')
    await expect.poll(async () => (await working(page))?.draft.inputs.mission).toMatchObject({
      startId: mun, endId: null, waypointIds: [],
    })
    expect(await writes()).toBe(1)
  })
}

test('held Mission picker leaves authored visits intact and can pick immediately after a drag', async ({ page, hasTouch }) => {
  await page.setViewportSize({ width: 1280, height: 720 })
  await restored(page)
  const before = await working(page)
  const writes = await watchWrites(page)
  const { x, y } = await center(page, mun)
  await activateLauncher(picker(page), hasTouch)
  await page.mouse.move(x, y)
  await page.mouse.down()
  await page.keyboard.press('Escape')
  await expect(picker(page)).toBeFocused()
  await page.mouse.up()
  await expect(node(page, mun)).toHaveAttribute('data-waypoint-indexes', '1,3')
  await expect(total(page)).toHaveText(budget(visits))
  expect(await working(page)).toEqual(before)

  await page.mouse.down()
  await page.mouse.move(x + 24, y + 12, { steps: 4 })
  await expect(page.locator('[data-map-viewport]')).toHaveAttribute('data-map-dragging', 'true')
  await page.mouse.up()
  await activateLauncher(picker(page), hasTouch)
  await expect(picker(page)).toHaveAttribute('aria-pressed', 'true')
  await node(page, mun).click()
  await expect(panel(page)).toHaveAccessibleName('Mun low orbit')
  await command(page, 'Manage visits').click()
  await expect(command(page, 'Stop 3 · Mun low orbit')).toBeVisible()
  await page.keyboard.press('Escape')
  expect(await working(page)).toEqual(before)
  expect(await writes()).toBe(0)
})

test('interrupted map contact cancels picking and leaves the next tap or click usable', async ({ page, hasTouch }) => {
  await page.goto('./')
  const trigger = picker(page)
  await expectMapLauncher(trigger, hasTouch)
  const writes = await watchWrites(page)
  const { x, y } = await center(page, mun)
  if (hasTouch) {
    const cdp = await page.context().newCDPSession(page)
    const first = { id: 1, x, y }
    const second = { id: 2, ...await center(page, duna) }
    await trigger.tap()
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [first] })
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchCancel', touchPoints: [] })
    await expect(trigger).toHaveAttribute('aria-pressed', 'false')
    await trigger.tap()
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [first] })
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [first, second] })
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
    await cdp.detach()
  } else {
    await activateLauncher(trigger, hasTouch)
    // Lose real capture while the button is still down, within the drag threshold.
    await map(page).evaluate(svg => svg.addEventListener('gotpointercapture', event => {
      svg.releasePointerCapture((event as PointerEvent).pointerId)
    }, { once: true }))
    await page.mouse.move(x, y)
    await page.mouse.down()
    await page.mouse.move(x + 1, y)
    await page.mouse.move(x, y)
    await expect(trigger).toHaveAttribute('aria-pressed', 'false')
    await page.mouse.up()
  }
  await expect(trigger).toHaveAttribute('aria-pressed', 'false')
  await expect(panel(page)).toHaveCount(0)
  await expect(map(page).locator('[data-node-id][aria-pressed="true"]')).toHaveCount(0)
  expect(await working(page)).toBeUndefined()
  expect(await writes()).toBe(0)
  if (hasTouch) await page.touchscreen.tap(x, y)
  else await page.mouse.click(x, y)
  await expect.poll(async () => (await working(page))?.draft.inputs.mission.startId).toBe(mun)
  expect(await writes()).toBe(1)
})

test('anchors body inspection to the last Mission point and restores it through history', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('./')
  const target = node(page, origin)
  await expect(target).toBeVisible()
  const camera = await map(page).getAttribute('viewBox')
  const writes = await watchWrites(page)
  const url = page.url()
  const point = await center(page, origin)
  await node(page, duna).click({ button: 'right' })
  await expect(panel(page)).toHaveAccessibleName('Duna low orbit')
  await page.mouse.click(point.x, point.y, { button: 'right' })
  await expect(panel(page)).toHaveAccessibleName('Kerbin surface')
  const card = await inspectAt(page, 'Kerbin', point)
  await page.goBack()
  await expect(target).toBeFocused()
  await page.goForward()
  await expect(card).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(target).toBeFocused()
  await expect(map(page)).toHaveAttribute('viewBox', camera!)
  await expect(target).toHaveAttribute('aria-pressed', 'false')
  expect(page.url()).toBe(url)
  expect(await working(page)).toBeUndefined()
  expect(await writes()).toBe(0)
})

test('keeps the flipped body card near the edge through resize and restores the map if its marker disappears', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 })
  await page.goto('./')
  const id = 'stock:eeloo:surface'
  await expect(node(page, id)).toBeVisible()
  const point = await center(page, id)
  expect(point.x).toBeGreaterThan(960)
  await page.mouse.click(point.x, point.y, { button: 'right' })
  const card = await inspectAt(page, 'Eeloo', point)
  await page.setViewportSize({ width: 568, height: 320 })
  await expect(card).toBeInViewport({ ratio: 1 })
  await expect(card.getByRole('button', { name: 'Close', exact: true })).toBeInViewport()
  // Simulate the original marker disappearing while the summary is open.
  await node(page, id).evaluate(marker => marker.remove())
  await page.keyboard.press('Escape')
  await expect(map(page)).toBeFocused()
  expect(await working(page)).toBeUndefined()
})

test('keeps capability-based controls and a stable camera across picker use and rotation', async ({ page, hasTouch }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('./')
  const launcher = picker(page)
  const controls = page.locator('[data-map-controls]')
  for (const [width, height] of [[1440, 900], [360, 640], [568, 320], [412, 839], [844, 390]] as const) {
    await page.setViewportSize({ width, height })
    await expectMapLauncher(launcher, hasTouch)
    await expect(controls.locator('button')).toHaveCount(hasTouch ? 4 : 3)
    await expect(controls).toBeInViewport({ ratio: 1 })
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))))
    const before = await map(page).getAttribute('viewBox')
    await activateLauncher(launcher, hasTouch)
    await expect(launcher).toHaveAttribute('aria-pressed', 'true')
    await expect(map(page)).toHaveAttribute('viewBox', before!)
    await activateLauncher(launcher, hasTouch)
    await expect(launcher).toHaveAttribute('aria-pressed', 'false')
    await expect(map(page)).toHaveAttribute('viewBox', before!)
    // Move keyboard focus off the revealed control without selecting a point.
    await page.getByRole('button', { name: 'Fit map to view' }).focus()
  }
  expect(await working(page)).toBeUndefined()
})
