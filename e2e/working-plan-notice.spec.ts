import { openLegacyCommnet } from './helpers/about'
import { expect, test } from './fixtures/returningPlayer'
import { accessWorkingRecord } from './fixtures/workingRecords'

for (const viewport of [
  { width: 1920, height: 1080 }, { width: 390, height: 844 },
  { width: 320, height: 568 }, { width: 667, height: 375 },
]) {
  test(`keeps the map and its camera in place during working-plan recovery at ${viewport.width}×${viewport.height}`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.setViewportSize(viewport)
    await page.goto('./')

    const map = page.getByRole('main', { name: 'Interactive Delta-V map' })
    const canvas = map.locator('[data-map-viewport]')
    const svg = canvas.locator('svg[data-map-presentation]')
    const origin = canvas.locator('[data-node-id="stock:kerbin:surface"]')
    await origin.press('Enter')
    await expect.poll(async () => (await accessWorkingRecord(page))?.draft.inputs.mission.startId).toBe('stock:kerbin:surface')
    const record = (await accessWorkingRecord(page))!
    await page.getByRole('button', { name: 'Zoom in', exact: true }).click()
    await expect(page.getByRole('button', { name: 'Zoom out', exact: true })).toBeEnabled()
    const bounds = await canvas.boundingBox()
    const frame = await svg.getAttribute('viewBox')
    const projection = await origin.boundingBox()

    await accessWorkingRecord(page, { ...record, revision: 'newer' })
    await page.evaluate(() => window.dispatchEvent(new Event('focus')))
    const message = 'The saved working plan needs your review.'
    await expect(page.getByRole('alert').filter({ hasText: message })).toBeVisible()
    expect(await canvas.boundingBox()).toEqual(bounds)
    const alert = map.getByRole('alert').filter({ hasText: message })
    expect(await svg.getAttribute('viewBox')).toBe(frame)
    expect(await origin.boundingBox()).toEqual(projection)
    const notice = (await alert.boundingBox())!
    const header = (await page.getByRole('banner').boundingBox())!
    const controls = (await page.getByRole('contentinfo').boundingBox())!
    expect(notice.y - header.y - header.height).toBeGreaterThanOrEqual(8)
    expect(notice.y + notice.height).toBeLessThan(controls.y)
    expect(notice.x).toBeGreaterThanOrEqual(0)
    expect(notice.x + notice.width).toBeLessThanOrEqual(viewport.width)

    await page.getByRole('button', { name: 'Zoom in', exact: true }).click()
    await expect(svg).not.toHaveAttribute('viewBox', frame!)
    const zoomed = await svg.getAttribute('viewBox')
    const dragY = bounds!.y + bounds!.height - 58
    await page.mouse.move(bounds!.width / 2, dragY)
    await page.mouse.down()
    await page.mouse.move(bounds!.width / 2 + 35, dragY + 10, { steps: 4 })
    await page.mouse.up()
    await expect(svg).not.toHaveAttribute('viewBox', zoomed!)

    await page.getByRole('button', { name: 'Fit map to view' }).click()
    await canvas.locator('[data-node-id="stock:mun:surface"]').press('Enter')
    await expect(page.getByTestId('route-total')).toHaveText('5,120 m/s')
    const reviewedFrame = await svg.getAttribute('viewBox')
    const reviewedBounds = await canvas.boundingBox()

    await page.getByRole('button', { name: 'Plans', exact: true }).click()
    const plans = page.getByRole('dialog', { name: 'Manage & Share plans' })
    await expect(plans).toBeVisible()
    await expect(alert).toHaveCount(0)
    await plans.getByRole('button', { name: 'Done' }).click()
    await alert.getByRole('button', { name: 'Replace saved plan with this one' }).click()
    await expect(alert).toHaveCount(0)
    expect(await canvas.boundingBox()).toEqual(reviewedBounds)
    expect(await svg.getAttribute('viewBox')).toBe(reviewedFrame)

    const saved = (await accessWorkingRecord(page))!
    await accessWorkingRecord(page, { ...saved, revision: 'newer-again' })
    await page.evaluate(() => window.dispatchEvent(new Event('focus')))
    await expect(alert).toBeVisible()
    await openLegacyCommnet(page)
    const relay = page.getByRole('dialog', { name: 'CommNet relay planner' })
    const relayAlert = relay.getByRole('alert').filter({ hasText: 'The saved working plan needs your review.' })
    await expect(relayAlert).toBeVisible()
    const relayNotice = (await relayAlert.boundingBox())!
    const title = (await relay.locator('#relay-planner-title-row').boundingBox())!
    const gap = title.y - relayNotice.y - relayNotice.height
    expect(gap).toBeGreaterThanOrEqual(0)
    expect(gap).toBeLessThanOrEqual(4)
    for (const action of await relayAlert.getByRole('button').all()) {
      await expect(action).toBeInViewport()
      if (viewport.width < 900) expect((await action.boundingBox())!.height).toBeGreaterThanOrEqual(44)
    }
    await relayAlert.getByRole('button', { name: 'Load saved plan' }).click()
    await expect(relayAlert).toHaveCount(0)
  })
}
