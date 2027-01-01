import { switchBaseSystem } from './helpers/planetarySystem'
import { openLegacyCommnet } from './helpers/about'
import { expect, test, type Page } from './fixtures/returningPlayer'
import { openSignalSimulation } from './helpers/signalGeometry'

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const planner = (page: Page) => page.getByRole('dialog', { name: 'CommNet relay planner' })
const state = (page: Page, id: string) => page.locator(`[data-node-id="${id}"]`)

async function expectPageFits(page: Page) {
  expect(await page.evaluate(() => ({
    width: document.documentElement.scrollWidth,
    height: document.documentElement.scrollHeight,
    x: scrollX, y: scrollY,
  }))).toEqual({ ...page.viewportSize(), x: 0, y: 0 })
}

for (const viewport of [
  { width: 320, height: 568 }, { width: 390, height: 740 }, { width: 667, height: 375 },
]) {
  test(`keeps the mobile dock and relay navigation accessible at ${viewport.width}×${viewport.height}`, async ({ page }) => {
    await page.setViewportSize(viewport)
    await page.goto('./')
    await expectPageFits(page)
    const title = page.getByRole('heading', { name: 'KSP Mission Planner' })
    await expect(title).toBeInViewport({ ratio: 1 })
    expect(await title.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true)
    if (viewport.width < 600) {
      for (const name of ['Landing & Capture', 'Planetary system, planet packs & add-ons', 'Plans', 'More options', 'Zoom in', 'Fit map to view', 'Stops (0)', 'Clear route']) {
        const target = button(page, name)
        await expect(target).toBeInViewport({ ratio: 1 })
        const bounds = (await target.boundingBox())!
        expect(bounds.width, name).toBeGreaterThanOrEqual(44)
        const action = name === 'Stops (0)' || name === 'Clear route'
        expect(bounds.height, name).toBeGreaterThanOrEqual(44)
        if (action) expect(bounds.height, name).toBe(44)
      }
      const trip = (await page.getByRole('group', { name: 'Mission mode' }).boundingBox())!
      const origin = (await button(page, 'Choose origin').boundingBox())!
      const reserve = (await page.getByText('Delta-V reserve', { exact: true }).boundingBox())!
      const stops = (await button(page, 'Stops (0)').boundingBox())!
      expect(origin.y - trip.y - trip.height).toBeGreaterThanOrEqual(5)
      expect(reserve.y - origin.y - origin.height).toBeLessThan(19)
      expect(stops.y - reserve.y - reserve.height).toBeGreaterThanOrEqual(16)
      const breakdown = (await button(page, 'Show breakdown').boundingBox())!
      const configure = (await button(page, 'Collapse configuration').boundingBox())!
      expect(breakdown.y).toBeCloseTo(configure.y)
      expect(breakdown.y + breakdown.height).toBeLessThanOrEqual(trip.y)
    }
    await openLegacyCommnet(page)
    const dialog = planner(page)
    await expect(dialog).toBeInViewport({ ratio: 1 })
    const bounds = (await dialog.boundingBox())!
    expect(bounds.width).toBe(viewport.width)
    expect(bounds.height).toBe(viewport.height)
    const content = dialog.locator('.MuiDialogContent-root').first()
    for (const name of ['Network', 'Deployment', 'Body data', 'Signals']) {
      const tab = dialog.getByRole('tab', { name, exact: true })
      await tab.click()
      await expect(tab).toHaveAttribute('aria-selected', 'true')
      for (const mode of ['Basic', 'Advanced']) {
        await dialog.getByRole('button', { name: mode, exact: true }).click()
        await expect(dialog.getByRole('button', { name: 'Close relay planner' })).toBeInViewport({ ratio: 1 })
        const scrollWidth = await content.evaluate(el => el.scrollWidth - el.clientWidth)
        expect(scrollWidth, `${name} ${mode}`).toBeLessThanOrEqual(1)
      }
      await content.evaluate(el => el.scrollTop = el.scrollHeight)
    }
    await dialog.getByRole('tab', { name: 'Network', exact: true }).click()
    await expect.poll(() => content.evaluate(el => el.scrollTop)).toBe(0)
    await dialog.getByRole('button', { name: 'Close relay planner' }).click()
    await expectPageFits(page)
  })
}

test('plans a mission by touch and inspects a relay path while resizing the phone', async ({ page }, testInfo) => {
  test.skip(!testInfo.project.use.hasTouch, 'Uses the touch-enabled Chromium project')
  test.setTimeout(90000)
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('./')
  await switchBaseSystem(page, 'OPM', 'tap')
  await switchBaseSystem(page, 'Stock', 'tap')
  await button(page, 'Zoom in').tap()
  await button(page, 'Fit map to view').tap()
  await expect(button(page, 'Zoom out')).toBeDisabled()
  await state(page, 'stock:kerbin:surface').tap()
  await state(page, 'stock:mun:surface').tap()
  await expect(page.getByTestId('route-total')).toHaveText('5,120 m/s')
  await button(page, 'Stops (0)').tap()
  const stops = page.getByRole('dialog', { name: 'Mission stops' })
  await stops.getByRole('combobox', { name: 'Choose a stop' }).fill('Mun low orbit')
  await page.getByRole('option', { name: 'Mun low orbit', exact: true }).tap()
  await stops.getByRole('button', { name: 'Add stop', exact: true }).tap()
  await stops.getByRole('button', { name: 'Done', exact: true }).tap()
  await button(page, 'Round trip').tap()
  await page.locator('#delta-v-reserve-slider').tap()
  const budget = await page.getByTestId('route-total').innerText()
  await button(page, 'Show breakdown').tap()
  await expect(page.getByRole('region', { name: 'Outbound', exact: true }).locator('[data-maneuver]').first()).toBeInViewport()
  await button(page, 'Close breakdown').tap()
  await button(page, 'Landing & Capture').tap()
  await expect(page.getByRole('dialog', { name: 'Landing & Capture' })).toBeInViewport()
  await page.keyboard.press('Escape')
  await openLegacyCommnet(page, 'tap')

  const dialog = planner(page)
  const tapTab = (name: string) => dialog.getByRole('tab', { name, exact: true }).tap()
  await tapTab('Network')
  await dialog.getByRole('button', { name: 'View results', exact: true }).tap()
  await expect(dialog.getByRole('region', { name: 'Network results' })).toBeFocused()
  await expect(dialog.getByTestId('relay-coverage-status')).toBeInViewport()
  await tapTab('Deployment')
  await dialog.getByRole('button', { name: 'Higher carrier', exact: true }).tap()
  await expect(dialog.getByTestId('deployment-plan')).toBeVisible()
  await tapTab('Body data')
  await expect(dialog.getByTestId('relay-body-reference')).toBeVisible()
  await tapTab('Signals')

  const select = async (label: string, value: string) => {
    await dialog.getByRole('combobox', { name: label, exact: true }).tap()
    await page.getByRole('option', { name: value, exact: true }).and(page.locator('[data-value]')).tap()
  }
  await select('Radio setup', 'Kerbalism + CommNet')
  await select('Receiver body', 'Dres')
  await select('Kerbin antenna', 'DSN level 3')
  await dialog.getByRole('button', { name: 'Add relay', exact: true }).tap()
  await dialog.getByRole('button', { name: 'Forced relay path', exact: true }).tap()
  const chart = dialog.getByTestId('signal-path-envelope-chart')
  await expect(chart).toHaveAttribute('data-path-mode', 'forced')
  await chart.tap()
  const alignment = dialog.getByRole('slider', { name: 'Explore orbital alignment' })
  await expect.poll(async () => Number(await alignment.inputValue())).toBeGreaterThan(0)
  const plot = (await chart.boundingBox())!
  expect(plot.height).toBeGreaterThan(150)
  const angle = await alignment.inputValue()
  const content = dialog.locator('.MuiDialogContent-root').first()
  const scrollTop = await content.evaluate(el => el.scrollTop)
  const touch = await page.context().newCDPSession(page)
  const x = plot.x + plot.width * .7
  const startY = plot.y + plot.height * .75
  await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y: startY }] })
  for (const distance of [30, 60, 90]) {
    await touch.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y: startY - distance }] })
  }
  await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  await touch.detach()
  await expect.poll(() => content.evaluate(el => el.scrollTop)).toBeGreaterThan(scrollTop)
  await expect(alignment).toHaveValue(angle)
  // Chromium can consume a tap to stop a still-moving touch scroll.
  await expect.poll(() => content.evaluate(async el => {
    const position = el.scrollTop
    for (let frame = 0; frame < 6; frame++) await new Promise(requestAnimationFrame)
    return el.scrollTop === position
  })).toBe(true)
  const advanced = dialog.getByRole('button', { name: 'Advanced', exact: true })
  await advanced.tap()
  await expect(advanced).toHaveAttribute('aria-pressed', 'true')
  await openSignalSimulation(page)
  await expect(dialog.getByTestId('signal-path-simulation-chart')).toBeVisible()

  await page.setViewportSize({ width: 844, height: 390 })
  await expect(dialog.getByRole('button', { name: 'Close relay planner' })).toBeInViewport({ ratio: 1 })
  await expect(dialog.getByRole('tab', { name: 'Signals', exact: true })).toHaveAttribute('aria-selected', 'true')
  await dialog.getByRole('button', { name: 'Close relay planner' }).tap()
  await expect(page.getByTestId('route-total')).toHaveText(budget)
  await expect(button(page, 'Stops (1)')).toBeInViewport()
  await expectPageFits(page)
})
