import { expectSystem, switchBaseSystem } from './helpers/planetarySystem'
import { openLegacyCommnet } from './helpers/about'
import { setBreakdown } from './helpers/breakdownDisclosure'
import { expect, test } from './fixtures/returningPlayer'

test('keeps concise maneuver source hints accessible with keyboard and touch', async ({ page, hasTouch }) => {
  await page.goto('./')
  await expectSystem(page, 'Stock')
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

  const breakdown = page.getByRole('region', { name: 'Maneuver itinerary panel' })
  const firstManeuver = breakdown.getByRole('listitem').first()
  await expect(firstManeuver).toContainText('3,400 m/s')
  await expect(firstManeuver).toHaveAccessibleDescription('Kerbin ascent · Reference map')
  await expect(firstManeuver).not.toHaveAttribute('title')
  await breakdown.getByRole('button', { name: 'Close breakdown' }).focus()
  await page.keyboard.press('Tab')
  await expect(breakdown.getByRole('button', { name: 'Sources & assumptions' })).toBeFocused()
  await page.keyboard.press('Tab')
  const departureInfo = breakdown.getByRole('button', { name: 'Body information for Kerbin', exact: true })
  await expect(departureInfo).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(firstManeuver).toBeFocused()
  await expect(firstManeuver).toHaveCSS('outline-style', 'solid')
  const tooltip = page.getByRole('tooltip', { name: 'Kerbin ascent · Reference map', exact: true })
  await expect(tooltip).toBeVisible()
  await expect(tooltip).toHaveText('Kerbin ascent · Reference map')
  if (hasTouch) {
    await firstManeuver.blur()
    await expect(tooltip).toBeHidden()
    const bounds = (await firstManeuver.boundingBox())!
    const session = await page.context().newCDPSession(page)
    try {
      await session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: bounds.x + bounds.width / 2, y: bounds.y + bounds.height / 2 }] })
      await expect(tooltip).toBeVisible()
      await expect(tooltip).toHaveText('Kerbin ascent · Reference map')
    } finally {
      await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
      await session.detach()
    }
  } else {
    await firstManeuver.blur()
    await expect(tooltip).toBeHidden()
    await firstManeuver.hover()
    await expect(tooltip).toBeVisible()
  }
  await expect(page.getByTestId('route-total')).toHaveText('5,120 m/s')
})

for (const { viewport, fallbackFont } of [
  { viewport: { width: 1920, height: 980 } },
  { viewport: { width: 320, height: 568 } },
  { viewport: { width: 320, height: 568 }, fallbackFont: true },
  { viewport: { width: 375, height: 812 } },
  { viewport: { width: 390, height: 844 } },
  { viewport: { width: 667, height: 375 } },
]) {
  test(`keeps the mission dock and map stable across route changes at ${viewport.width}px${fallbackFont ? ' with fallback fonts' : ''}`, async ({ page }) => {
    await page.setViewportSize(viewport)
    if (fallbackFont) await page.route(/\.woff2?$/, route => route.abort())
    await page.goto('./')
    await page.evaluate(() => document.fonts.ready)
    const footer = page.getByRole('contentinfo')
    const map = page.locator('[data-map-viewport]')
    const height = async () => [(await footer.boundingBox())?.height, (await map.boundingBox())?.height]
    const initial = await height()
    await expect(footer).not.toContainText(/Select an origin on the map/)
    const unchanged = async () => expect(await height()).toEqual(initial)
    const stops = page.getByRole('button', { name: 'Stops (0)', exact: true })
    const clear = page.getByRole('button', { name: 'Clear route', exact: true })
    const origin = page.getByRole('button', { name: 'Choose origin', exact: true })
    const destination = page.getByRole('button', { name: 'Choose destination', exact: true })
    await expect(stops).toBeVisible()
    await expect(origin).toHaveCSS('border-top-color', 'rgb(114, 199, 240)')
    await expect(destination).toHaveCSS('border-top-color', 'rgb(41, 53, 72)')
    if (viewport.width >= 900) {
      const stopsBox = (await stops.boundingBox())!
      const clearBox = (await clear.boundingBox())!
      const reserve = (await page.getByText('Delta-V reserve', { exact: true }).boundingBox())!
      const trip = (await page.getByRole('group', { name: 'Mission mode', exact: true }).boundingBox())!
      expect(stopsBox.y).toBeCloseTo(clearBox.y)
      expect(stopsBox.height).toBeCloseTo(clearBox.height)
      expect(Math.abs(stopsBox.width - clearBox.width)).toBeLessThan(1)
      const originBox = (await origin.boundingBox())!
      expect(trip.y + trip.height).toBeLessThanOrEqual(originBox.y + 1)
      expect(trip.height).toBeGreaterThanOrEqual(38)
      expect(trip.height).toBeLessThanOrEqual(46)
      expect(clearBox.x).toBeGreaterThan(stopsBox.x)
      expect(reserve.y).toBeGreaterThan(stopsBox.y + stopsBox.height)
    }
    await page.locator('[data-node-id="stock:kerbin:surface"]').press('Enter')
    await expect(footer).not.toContainText(/Select a destination on the map/)
    await expect(destination).toHaveCSS('border-top-color', 'rgb(231, 189, 123)')
    await expect(destination).toHaveCSS('border-left-width', '1px')
    await expect(origin).toHaveCSS('border-top-color', 'rgb(41, 53, 72)')
    await unchanged()
    await page.locator('[data-node-id="stock:mun:surface"]').press('Enter')
    await expect(page.getByTestId('route-total')).toHaveText('5,120 m/s')
    await unchanged()
    await page.getByRole('slider', { name: 'Delta-V reserve' }).press('End')
    await expect(page.getByTestId('route-total')).toHaveText('10,240 m/s')
    await unchanged()
    await page.getByRole('button', { name: 'Swap origin and destination' }).click()
    await unchanged()
    await expect(page.getByRole('button', { name: 'Edit landing and capture at Kerbin' })).toHaveAccessibleDescription(/Atmospheric braking/)
    await expect(page.getByTestId('atmospheric-reference')).toBeInViewport({ ratio: 1 })
    await page.getByRole('button', { name: 'Round trip', exact: true }).click()
    await unchanged()

    const disclosure = page.getByRole('button', { name: 'Show breakdown', exact: true })
    await disclosure.press('Space')
    await expect(page.getByRole('button', { name: 'Hide breakdown', exact: true })).toHaveAttribute('aria-expanded', 'true')
    const panel = page.getByRole('region', { name: 'Maneuver itinerary panel' })
    await expect(panel).toHaveAttribute('id', 'maneuver-breakdown-panel')
    await panel.getByRole('button', { name: 'Close breakdown' }).focus()
    await page.keyboard.press('Escape')
    await expect(disclosure).toBeFocused()
    await expect(disclosure).toHaveAttribute('aria-expanded', 'false')
    await expect(panel).not.toBeVisible()
    await clear.click()
    await expect(page.getByTestId('route-total')).toHaveCount(0)
    await unchanged()
  })
}

test('keeps the dock, primary controls and zoomed map fixed when an Eve reference comparison appears', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('./')
  await page.evaluate(() => document.fonts.ready)
  const button = (name: string) => page.getByRole('button', { name, exact: true })
  const map = page.locator('[data-map-viewport]')
  const svg = map.locator('svg[data-map-presentation]')
  const landing = button('Landing & Capture')
  const destination = button('Choose destination')
  const landingRect = (await landing.boundingBox())!
  const destinationRect = (await destination.boundingBox())!
  expect(landingRect.x).toBe(destinationRect.x)
  expect(landingRect.y + landingRect.height).toBeLessThan(destinationRect.y)

  const observed = [
    page.locator('[data-configuration]'), map, landing, destination, button('Choose origin'),
    button('Swap origin and destination'), button('Clear route'), button('Budget assumptions'),
    page.getByRole('button', { name: /^Stops \(/ }), page.locator('#delta-v-reserve-slider'),
    page.getByRole('group', { name: 'Mission mode' }), page.getByRole('button', { name: 'Show breakdown' }),
  ]
  const geometry = async () => ({
    view: await svg.getAttribute('viewBox'),
    bounds: await Promise.all(observed.map(locator => locator.boundingBox())),
  })
  let fixed = await geometry()
  const unchanged = async () => {
    await page.evaluate(() => new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))))
    expect(await geometry()).toEqual(fixed)
  }
  await page.locator('[data-node-id="stock:kerbin:surface"]').press('Enter')
  await unchanged()
  await page.locator('[data-node-id="stock:eve:surface"]').press('Enter')
  await expect(page.getByTestId('route-total')).toHaveText('13,800 m/s')
  await expect(page.getByTestId('atmospheric-reference')).toHaveCount(0)
  await unchanged()
  const initialView = await svg.getAttribute('viewBox')
  await button('Zoom in').click()
  await expect(svg).not.toHaveAttribute('viewBox', initialView!)
  fixed = await geometry()
  await button('Return only').click()
  await expect(page.getByTestId('route-total')).toHaveText('10,400 m/s')
  const comparison = page.getByRole('group', { name: 'Landing and capture budget' })
  await expect(comparison).toContainText('13,800 m/s reference')
  await expect(comparison).toContainText('pre-reserve')
  await unchanged()
  const reserve = page.getByRole('slider', { name: 'Delta-V reserve' })
  await reserve.press('End')
  await expect(page.getByTestId('route-total')).toHaveText('20,800 m/s')
  await expect(comparison).toContainText('13,800 m/s reference')
  await unchanged()
  await button('Round trip').click()
  await unchanged()
  await button('Swap origin and destination').click()
  await unchanged()
  await button('Clear route').click()
  await expect(comparison).toHaveCount(0)
  await unchanged()
})

test('keeps the 320px fallback-font dock stable with a long RSS mission and stops', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 })
  await page.route(/\.woff2?$/, route => route.abort())
  await page.goto('./')
  await page.evaluate(() => document.fonts.ready)
  const button = (name: string) => page.getByRole('button', { name, exact: true })
  await switchBaseSystem(page, 'RSS')
  const height = async () => Promise.all([
    page.getByRole('contentinfo').evaluate(el => el.getBoundingClientRect().height),
    page.locator('[data-map-viewport]').evaluate(el => el.getBoundingClientRect().height),
  ])
  const empty = await height()
  for (const id of ['rss:earth:surface', 'rss:mercury:elliptical']) {
    await page.locator(`[data-node-id="${id}"]`).press('Enter')
  }
  const initial = await height()
  await expect(button('Choose destination')).toBeInViewport({ ratio: 1 })
  await expect(button('Choose destination')).toHaveAccessibleDescription('Mercury elliptical capture orbit')
  await button('Stops (0)').click()
  const editor = page.getByRole('dialog', { name: 'Mission stops' })
  await editor.getByRole('combobox', { name: 'Choose a stop', exact: true }).fill('Ganymede low orbit')
  await page.getByRole('option', { name: 'Ganymede low orbit', exact: true }).click()
  await editor.getByRole('button', { name: 'Add stop', exact: true }).click()
  await editor.getByRole('button', { name: 'Done', exact: true }).click()
  await expect(button('Stops (1)')).toBeVisible()
  const reserve = page.getByRole('slider', { name: 'Delta-V reserve' })
  for (const trip of ['One way', 'Round trip', 'Return only']) {
    await button(trip).click()
    for (const key of ['Home', 'End']) {
      await reserve.press(key)
      const total = page.getByTestId('route-total')
      await expect(total).toHaveText(/\d[\d,]+ m\/s/)
      expect(Number((await total.innerText()).replace(/[^\d]/g, ''))).toBeGreaterThan(20_000)
      expect(await height()).toEqual(initial)
      await expect(total).toBeInViewport({ ratio: 1 })
      await expect(reserve).toHaveAttribute('aria-valuenow', key === 'Home' ? '0' : '100')
      await expect(reserve).toBeFocused()
      await expect(page.locator('#delta-v-reserve-slider')).toBeInViewport({ ratio: 1 })
    }
  }
  await button('Swap origin and destination').click()
  expect(await height()).toEqual(initial)
  await button('Clear route').click()
  expect(await height()).toEqual(empty)
})

for (const viewport of [{ width: 1920, height: 1080 }, { width: 2560, height: 1440 }]) {
  test(`highlights map node hover without moving it at ${viewport.width}×${viewport.height}`, async ({ page }) => {
    await page.setViewportSize(viewport)
    await page.goto('./')
    await page.evaluate(() => document.fonts.ready)
    const node = page.locator('[data-node-id="stock:kerbin:surface"]')
    const circle = node.locator('.state-circle')
    const ring = node.locator('.focus-ring')
    const geometry = () => node.evaluate(el => ({
      transform: el.getAttribute('transform'),
      parts: [...el.querySelectorAll('rect, circle, text')].map(part => {
        const { x, y, width, height } = part.getBoundingClientRect()
        const { fill, filter, r, strokeWidth } = getComputedStyle(part)
        return { x, y, width, height, fill: part.matches('.state-circle') ? undefined : fill, filter, r, strokeWidth }
      }),
    }))

    for (const selected of [false, true]) {
      if (selected) {
        await node.press('Enter')
        await expect(node).toHaveAttribute('aria-pressed', 'true')
        await node.blur()
        await expect(circle).toHaveCSS('stroke-width', '2.5px')
      }
      const initial = await geometry()
      const { fill, stroke } = await circle.evaluate(el => {
        const style = getComputedStyle(el)
        return { fill: style.fill, stroke: style.stroke }
      })
      for (let repeat = 0; repeat < 3; repeat++) {
        await circle.hover()
        await expect(ring).toHaveCSS('opacity', '0')
        await expect(circle).not.toHaveCSS('stroke', stroke)
        if (selected) await expect(circle).toHaveCSS('fill', fill)
        else await expect(circle).not.toHaveCSS('fill', fill)
        expect(await geometry()).toEqual(initial)
        await page.mouse.move(0, 0)
        await expect(circle).toHaveCSS('stroke', stroke)
        await expect(circle).toHaveCSS('fill', fill)
        expect(await geometry()).toEqual(initial)
      }
    }

    await node.focus()
    await expect(ring).toHaveCSS('opacity', '1')
  })
}

test('centers the relay planner and shares the body below the tabs', async ({ page }) => {
  const viewport = { width: 2560, height: 1440 }
  await page.setViewportSize(viewport)
  await page.goto('./')
  await openLegacyCommnet(page)
  const dialog = page.getByRole('dialog', { name: 'CommNet relay planner' })
  const tabs = dialog.getByRole('tablist', { name: 'Relay planner sections' })
  const relayBody = dialog.getByRole('combobox', { name: 'Relay body', exact: true })
  await dialog.getByRole('tab', { name: 'Deployment' }).click()
  const tabOffset = await tabs.evaluate(el => el.getBoundingClientRect().top - el.closest('[role="dialog"]')!.getBoundingClientRect().top)
  await relayBody.click()
  await page.getByRole('option', { name: 'Mun', exact: true }).click()
  for (const name of ['Body data', 'Signals', 'Network', 'Deployment']) {
    await dialog.getByRole('tab', { name, exact: true }).click()
    await expect.poll(() => tabs.evaluate(el => {
      const paper = el.closest('[role="dialog"]')!.getBoundingClientRect()
      return [Math.round(paper.x * 2 + paper.width), Math.round(paper.y * 2 + paper.height), Math.round(el.getBoundingClientRect().top - paper.top)]
    })).toEqual([viewport.width, viewport.height, Math.round(tabOffset)])
    const body = name === 'Body data' ? dialog.getByRole('combobox', { name: 'Celestial body', exact: true }) : relayBody
    if (name === 'Signals') {
      await expect(body).toHaveCount(0)
    } else {
      await expect(body).toHaveText('Mun')
      const navigation = (await tabs.boundingBox())!
      expect((await body.boundingBox())!.y).toBeGreaterThanOrEqual(navigation.y + navigation.height)
    }
  }
})
