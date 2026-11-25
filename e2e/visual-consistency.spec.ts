import { setBreakdown } from './helpers/breakdownDisclosure'
import { expect, test } from '@playwright/test'

test('keeps precise maneuver details accessible with a keyboard tooltip', async ({ page }) => {
  await page.goto('./')
  const system = page.getByRole('group', { name: 'Planet pack' })
  await expect(system.getByRole('button', { name: 'Stock', exact: true })).toHaveAttribute('aria-pressed', 'true')
  const map = page.getByRole('main', { name: 'Interactive Delta-V map' })
  const origin = map.locator('[data-node-id="stock:kerbin:surface"]')
  const destination = map.locator('[data-node-id="stock:mun:surface"]')
  await expect(map.locator('svg title')).toHaveCount(0)
  await origin.press('Enter')
  await destination.press('Enter')
  await expect(origin).toHaveAttribute('aria-pressed', 'true')
  await expect(destination).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByTestId('route-total')).toHaveText('5,120 m/s')
  await setBreakdown(page, true)

  const breakdown = page.getByRole('region', { name: 'Maneuver breakdown panel' })
  const firstManeuver = breakdown.getByRole('listitem').first()
  await expect(firstManeuver).toHaveAccessibleDescription(/3,400 m\/s/)
  await expect(firstManeuver).not.toHaveAttribute('title')
  await breakdown.getByRole('button', { name: 'Close breakdown' }).focus()
  await page.keyboard.press('Tab')
  await expect(firstManeuver).toBeFocused()
  await expect(firstManeuver).toHaveCSS('outline-style', 'solid')
  await expect(page.getByRole('tooltip', { name: /Kerbin ascent: 3,400 m\/s/ })).toBeVisible()
})

for (const viewport of [{ width: 1920, height: 980 }, { width: 320, height: 568 }, { width: 667, height: 375 }]) {
  test(`keeps the mission dock and map stable across route changes at ${viewport.width}px`, async ({ page }) => {
    await page.setViewportSize(viewport)
    await page.goto('./')
    await page.evaluate(() => document.fonts.ready)
    const footer = page.getByRole('contentinfo')
    const map = page.locator('[data-map-viewport]')
    const height = async () => [(await footer.boundingBox())?.height, (await map.boundingBox())?.height]
    const initial = await height()
    const unchanged = async () => expect(await height()).toEqual(initial)
    await expect(page.getByRole('button', { name: 'Stops (0)', exact: true })).toBeVisible()
    await page.locator('[data-node-id="stock:kerbin:surface"]').press('Enter')
    await unchanged()
    await page.locator('[data-node-id="stock:mun:surface"]').press('Enter')
    await expect(page.getByTestId('route-total')).toHaveText('5,120 m/s')
    await unchanged()
    await page.getByRole('slider', { name: 'Delta-V reserve' }).press('End')
    await expect(page.getByTestId('route-total')).toHaveText('10,240 m/s')
    await unchanged()
    await page.getByRole('button', { name: 'Swap origin and destination' }).click()
    await unchanged()
    await page.getByRole('button', { name: 'Round trip', exact: true }).click()
    await unchanged()

    const disclosure = page.getByRole('button', { name: 'Show breakdown', exact: true })
    await disclosure.press('Space')
    await expect(page.getByRole('button', { name: 'Hide breakdown', exact: true })).toHaveAttribute('aria-expanded', 'true')
    const panel = page.getByRole('region', { name: 'Maneuver breakdown panel' })
    await expect(panel).toHaveAttribute('id', 'maneuver-breakdown-panel')
    await panel.getByRole('button', { name: 'Close breakdown' }).focus()
    await page.keyboard.press('Escape')
    await expect(disclosure).toBeFocused()
    await expect(disclosure).toHaveAttribute('aria-expanded', 'false')
    await expect(panel).not.toBeVisible()
    await page.getByRole('button', { name: 'Clear route', exact: true }).click()
    await expect(page.getByTestId('route-total')).toHaveCount(0)
    await unchanged()
  })
}

test('gives pointer hover and keyboard focus distinct map highlights', async ({ page }) => {
  await page.goto('./')
  const node = page.locator('[data-node-id="stock:kerbin:surface"]')
  const ring = node.locator('.focus-ring')
  await node.hover()
  await expect(ring).toHaveCSS('opacity', '0')
  await expect(node.locator('.state-circle')).toHaveCSS('filter', 'brightness(1.17)')
  await page.mouse.move(0, 0)
  await node.focus()
  await expect(ring).toHaveCSS('opacity', '1')
})

test('keeps relay navigation stationary and shares the body below the tabs', async ({ page }) => {
  await page.setViewportSize({ width: 1920, height: 980 })
  await page.goto('./')
  await page.getByRole('button', { name: 'CommNet relay planner', exact: true }).click()
  const dialog = page.getByRole('dialog', { name: 'CommNet relay planner' })
  const tabs = dialog.getByRole('tablist', { name: 'Relay planner sections' })
  const body = dialog.getByRole('combobox', { name: 'Relay body' })
  await dialog.getByRole('tab', { name: 'Deployment' }).click()
  const initial = await tabs.boundingBox()
  await body.click()
  await page.getByRole('option', { name: 'Mun', exact: true }).click()
  for (const name of ['Body data', 'Signals', 'Network', 'Deployment']) {
    await dialog.getByRole('tab', { name, exact: true }).click()
    await expect.poll(async () => (await tabs.boundingBox())?.y).toBeCloseTo(initial!.y)
    if (name === 'Signals') {
      await expect(body).toHaveCount(0)
    } else {
      await expect(body).toHaveText('Mun')
      expect((await body.boundingBox())!.y).toBeGreaterThanOrEqual(initial!.y + initial!.height)
    }
  }
})
