import { readFile } from 'node:fs/promises'
import { confirmPackSwitch, switchBaseSystem, managePlanetPacks } from './helpers/planetarySystem'
import { openLegacyCommnet } from './helpers/about'
import { expect, test, type Page } from './fixtures/returningPlayer'

const viewport = (page: Page) => page.locator('[data-map-viewport]')
const svg = (page: Page) => viewport(page).locator('svg[data-map-presentation]')
const node = (page: Page, id: string) => svg(page).locator(`[data-node-id="${id}"]`)
const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name, exact: true })
const zoomIn = (page: Page) => button(page, 'Zoom in')
const zoomOut = (page: Page) => button(page, 'Zoom out')
const fit = (page: Page) => button(page, 'Fit map to view')
const box = (page: Page) => svg(page).evaluate(el => el.getAttribute('viewBox')!.split(' ').map(Number))

// An approximate width assertion can pass during the final frames of a zoom.
// Wait for the expected endpoint and an unchanged viewBox across rendered frames
// before taking a snapshot that will be compared with exact equality.
async function waitForSettledZoom(page: Page, expectedWidth: number) {
  await expect.poll(() => svg(page).evaluate(async (el, width) => {
    const initial = el.getAttribute('viewBox')!
    if (Math.abs(Number(initial.split(' ')[2]) - width) > 1e-8) return false
    for (let frame = 0; frame < 3; frame++) {
      await new Promise<void>(resolve => requestAnimationFrame(() => resolve()))
      if (el.getAttribute('viewBox') !== initial) return false
    }
    return true
  }, expectedWidth)).toBe(true)
}
const screenToMap = (page: Page, p: { x: number; y: number }) => svg(page).evaluate((el, p) => {
  const projected = new DOMPoint(p.x, p.y).matrixTransform((el as SVGSVGElement).getScreenCTM()!.inverse())
  return { x: projected.x, y: projected.y }
}, p)

async function pointOnMap(page: Page, fx: number, fy: number) {
  return svg(page).evaluate((el, [fx, fy]) => {
    const canvas = el as SVGSVGElement
    const view = canvas.viewBox.baseVal
    const p = new DOMPoint(view.x + view.width * fx!, view.y + view.height * fy!).matrixTransform(canvas.getScreenCTM()!)
    return { x: p.x, y: p.y }
  }, [fx, fy])
}

async function chooseView(page: Page, name: string) {
  await page.getByRole('combobox', { name: 'Map view' }).click()
  await page.getByRole('option', { name, exact: true }).click()
}

test('wheel zoom anchors to the pointer and preserves browser zoom gestures', async ({ page }) => {
  await page.setViewportSize({ width: 3440, height: 1440 })
  await page.goto('./')
  const full = await box(page)
  const position = await pointOnMap(page, .46, .4)
  const pointer = { x: Math.round(position.x), y: Math.round(position.y) }
  const target = await screenToMap(page, pointer)
  await viewport(page).evaluate(el => el.addEventListener('wheel', event => {
    const wheel = event as WheelEvent
    el.setAttribute('data-test-wheel-delta', String(wheel.deltaY))
  }, { once: true }))
  await page.mouse.move(pointer.x, pointer.y)
  await page.mouse.wheel(0, -120)
  await expect(viewport(page)).toHaveAttribute('data-test-wheel-delta', /-/)
  // Chromium scales a physical wheel delta by device pixel ratio in the mobile project.
  const delta = Number(await viewport(page).getAttribute('data-test-wheel-delta'))
  const wheelZoom = Math.exp(-delta * .004)
  await waitForSettledZoom(page, full[2]! / wheelZoom)
  const anchored = await screenToMap(page, pointer)
  expect(anchored.x).toBeCloseTo(target.x)
  expect(anchored.y).toBeCloseTo(target.y)

  const zoomed = await box(page)
  const intercepted = await viewport(page).evaluate(el => !el.dispatchEvent(new WheelEvent('wheel', { deltaY: -120, ctrlKey: true, cancelable: true })))
  expect(intercepted).toBe(false)
  await waitForSettledZoom(page, zoomed[2]!)
  expect(await box(page)).toEqual(zoomed)
  await expect(zoomOut(page)).toBeEnabled()
  await zoomOut(page).click()
  const nextZoom = Math.max(1, wheelZoom / 1.4)
  await expect.poll(async () => (await box(page))[2]).toBeCloseTo(full[2]! / nextZoom)
  const stepsToMaximum = Math.ceil(Math.log(6 / nextZoom) / Math.log(1.4))
  for (let i = 0; i < stepsToMaximum; i++) await zoomIn(page).click()
  await expect(zoomIn(page)).toBeDisabled()
  expect((await box(page))[2]).toBeCloseTo(full[2]! / 6)
  await fit(page).press('Enter')
  await expect.poll(() => box(page)).toEqual(full)
  await expect(zoomOut(page)).toBeDisabled()
})

test('distinguishes a captured node drag, cancellation, and keyboard selection', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 768 })
  await page.goto('./')
  const start = node(page, 'stock:kerbin:orbit')
  await start.click()
  await expect(start).toHaveAttribute('aria-pressed', 'true')
  await zoomIn(page).click()
  await zoomIn(page).click()
  const previous = await box(page)
  const target = await pointOnMap(page, .55, .45)
  await page.mouse.move(target.x, target.y)
  await page.mouse.down()
  await page.mouse.move(target.x - 85, target.y + 25, { steps: 5 })
  await expect(viewport(page)).toHaveAttribute('data-map-dragging', 'true')
  await expect.poll(async () => (await box(page))[0]).toBeGreaterThan(previous[0]!)
  await viewport(page).evaluate(el => el.dispatchEvent(new PointerEvent('pointercancel', { pointerId: 1 })))
  await page.mouse.up()
  await expect(viewport(page)).not.toHaveAttribute('data-map-dragging', 'true')
  await expect(page.getByTestId('route-total')).toHaveCount(0)

  await fit(page).click()
  const destination = node(page, 'stock:mun:surface')
  const bounds = (await destination.boundingBox())!
  await page.mouse.move(bounds.x + bounds.width / 2, bounds.y + bounds.height / 2)
  await page.mouse.down()
  await page.mouse.move(bounds.x + bounds.width / 2 - 40, bounds.y + bounds.height / 2 + 16, { steps: 6 })
  await page.mouse.up()
  await expect(destination).toHaveAttribute('aria-pressed', 'false')
  await zoomIn(page).click()
  await zoomIn(page).click()
  const distant = node(page, 'stock:eeloo:orbit')
  await distant.locator('xpath=preceding-sibling::*[@data-node-id][1]').focus()
  await page.keyboard.press('Tab')
  await expect(distant).toBeFocused()
  await expect(distant.locator('.focus-ring')).toHaveCSS('opacity', '1')
  await expect(distant).toBeInViewport({ ratio: .9 })
  await distant.press('Enter')
  await expect(distant).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByTestId('route-total')).toBeVisible()
})

test('preserves the camera and route geometry across mission changes and a responsive resize', async ({ page }) => {
  await page.setViewportSize({ width: 1920, height: 1080 })
  await page.goto('./')
  await node(page, 'stock:kerbin:surface').click()
  await node(page, 'stock:mun:surface').click()
  const total = page.getByTestId('route-total')
  await expect(total).toHaveText('5,120 m/s')
  const edges = () => svg(page).locator('[data-route-edge="true"]').evaluateAll(paths => paths.map(p => p.getAttribute('d')))
  const initial = await edges()
  const fitted = await box(page)
  await zoomIn(page).click()
  await waitForSettledZoom(page, fitted[2]! / 1.4)
  const camera = await box(page)
  expect(await edges()).toEqual(initial)
  await expect(total).toHaveText('5,120 m/s')
  await page.getByRole('slider', { name: 'Delta-V reserve' }).press('End')
  await expect(total).toHaveText('10,240 m/s')
  await button(page, 'Round trip').click()
  await button(page, 'Swap origin and destination').click()
  await button(page, 'Show breakdown').click()
  await button(page, 'Hide breakdown').click()
  await openLegacyCommnet(page)
  await button(page, 'Close relay planner').click()
  const stops = button(page, 'Stops (0)')
  await stops.click()
  const editor = page.getByRole('dialog', { name: 'Mission stops' })
  await editor.getByRole('combobox', { name: 'Choose a stop' }).fill('Mun low orbit')
  await page.getByRole('option', { name: 'Mun low orbit', exact: true }).click()
  await editor.getByRole('button', { name: 'Add stop' }).click()
  await editor.getByRole('button', { name: 'Done' }).click()
  await expect(node(page, 'stock:mun:orbit')).toHaveAttribute('data-waypoint-indexes', '1')
  expect(await box(page)).toEqual(camera)
  await button(page, 'Clear route').click()
  await expect(total).toHaveCount(0)
  expect(await box(page)).toEqual(camera)

  await page.setViewportSize({ width: 375, height: 812 })
  await expect(zoomOut(page)).toBeEnabled()
  await expect.poll(() => page.evaluate(() => [document.documentElement.scrollWidth, document.documentElement.scrollHeight])).toEqual([375, 812])
  const resized = await box(page)
  await fit(page).click()
  await expect(zoomOut(page)).toBeDisabled()
  expect((await box(page))[2]! / resized[2]!).toBeCloseTo(1.4)
  await zoomIn(page).click()
  await expect(zoomOut(page)).toBeEnabled()
  await switchBaseSystem(page, 'OPM')
  await expect(zoomOut(page)).toBeDisabled()
})

test('retains the zoomed map when opening a saved or imported mission on the same pack', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('./')
  await node(page, 'stock:kerbin:surface').click()
  await node(page, 'stock:eve:surface').click()
  const total = page.getByTestId('route-total')
  await expect(total).toHaveText('13,800 m/s')
  const fitted = await box(page)
  await zoomIn(page).click()
  await waitForSettledZoom(page, fitted[2]! / 1.4)
  const zoomed = await box(page)
  const click = (name: string) => button(page, name).click()
  await click('Plans')
  await click('Save as')
  await page.getByLabel('Plan name').fill('Eve check')
  await click('Save')
  await expect(page.getByText('Named plan up to date')).toBeVisible()
  await click('Share / Export')
  const [file] = await Promise.all([page.waitForEvent('download'), click('Export JSON')])
  const contents = await readFile(await file.path())
  await click('Close')
  await click('Done')

  await click('Return only')
  await expect(total).toHaveText('10,400 m/s')
  await click('Plans')
  await click('Open Eve check')
  await click('Continue without saving')
  await expect(total).toHaveText('13,800 m/s')
  await expect(zoomOut(page)).toBeEnabled()
  expect(await box(page)).toEqual(zoomed)

  await click('Return only')
  await expect(total).toHaveText('10,400 m/s')
  await click('Plans')
  await page.getByLabel('Import plan file').setInputFiles({ name: 'eve.json', mimeType: 'application/json', buffer: contents })
  await click('Load plan')
  await click('Continue without saving')
  await expect(total).toHaveText('13,800 m/s')
  await expect(zoomOut(page)).toBeEnabled()
  expect(await box(page)).toEqual(zoomed)
})

test('resets for an explicit region change and reveals a stop from outside the current region', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 })
  await page.goto('./')
  await managePlanetPacks(page)
  const packs = page.getByRole('dialog', { name: 'Planet packs' })
  await packs.getByRole('tab', { name: 'Add-ons' }).click()
  await packs.getByRole('button', { name: 'Use Stock + Kcalbeloh', exact: true }).click()
  await confirmPackSwitch(page)
  await chooseView(page, 'All systems')
  await zoomIn(page).click()
  await expect(zoomOut(page)).toBeEnabled()
  await chooseView(page, 'Sunorc')
  await expect(zoomOut(page)).toBeDisabled()
  await expect(node(page, 'kcalbeloh:suluco:surface')).toBeVisible()
  await zoomIn(page).click()
  await button(page, 'System overview').click()
  await expect(zoomOut(page)).toBeDisabled()
  await zoomIn(page).click()
  await button(page, 'Stops (0)').click()
  const editor = page.getByRole('dialog', { name: 'Mission stops' })
  await editor.getByRole('combobox', { name: 'Choose a stop' }).fill('Kerbin low orbit')
  await page.getByRole('option', { name: 'Kerbin low orbit', exact: true }).click()
  await editor.getByRole('button', { name: 'Add stop' }).click()
  await editor.getByRole('button', { name: 'Done' }).click()
  await expect(page.locator('[data-map-region]')).toHaveAttribute('data-map-region', 'kerbol')
  await expect(zoomOut(page)).toBeDisabled()
})

test('supports a touch pinch, interrupted pan, and node tap', async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 375, height: 812 }, hasTouch: true, isMobile: true })
  try {
    const page = await context.newPage()
    await page.goto('./')
    const cdp = await context.newCDPSession(page)
    const full = await box(page)
    const p = await pointOnMap(page, .5, .5)
    const touch = (id: number, x: number, y: number) => ({ id, x, y })
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [touch(1, p.x - 24, p.y), touch(2, p.x + 24, p.y)] })
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [touch(1, p.x - 65, p.y), touch(2, p.x + 65, p.y)] })
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
    await expect.poll(async () => (await box(page))[2]).toBeLessThan(full[2]!)
    await expect(svg(page).locator('[aria-pressed="true"]')).toHaveCount(0)
    const before = await box(page)
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [touch(1, p.x, p.y)] })
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [touch(1, p.x + 45, p.y + 20)] })
    await expect(viewport(page)).toHaveAttribute('data-map-dragging', 'true')
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchCancel', touchPoints: [] })
    await expect(viewport(page)).not.toHaveAttribute('data-map-dragging', 'true')
    await expect.poll(() => box(page)).not.toEqual(before)
    await fit(page).tap()
    await expect.poll(() => box(page)).toEqual(full)
    const target = node(page, 'stock:kerbin:surface')
    await target.tap()
    await expect(target).toHaveAttribute('aria-pressed', 'true')
    await expect(page.getByTestId('route-total')).toHaveCount(0)
    await expect.poll(() => page.evaluate(() => [document.documentElement.scrollWidth, document.documentElement.scrollHeight])).toEqual([375, 812])
  } finally {
    await context.close()
  }
})

async function pauseCameraClock(page: Page) {
  const start = Date.now()
  await page.clock.install({ time: start })
  await page.clock.pauseAt(start + 1000)
}

async function wheelAt(page: Page, p: { x: number; y: number }, count = 1) {
  await viewport(page).evaluate((el, { p, count }) => {
    for (let i = 0; i < count; i++) {
      el.dispatchEvent(new WheelEvent('wheel', { clientX: p.x, clientY: p.y, deltaY: -120, cancelable: true }))
    }
  }, { p, count })
}

test('uses the full map surface while retaining the original centered fit and clipping at its edges', async ({ page }) => {
  await page.setViewportSize({ width: 3440, height: 1440 })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('./')
  const physical = await viewport(page).boundingBox()
  const toolbar = page.getByRole('group', { name: 'Map navigation' })
  const toolbarBounds = await toolbar.boundingBox()
  expect(await svg(page).boundingBox()).toEqual(physical)
  expect(await toolbar.boundingBox()).toEqual(toolbarBounds)
  const original = await box(page)
  const frame = await svg(page).evaluate(el => {
    const svg = el as SVGSVGElement
    const bounds = svg.getBoundingClientRect()
    const radius = svg.querySelector<SVGCircleElement>('[data-node-id="stock:mun:orbit"] .state-circle')!.r.baseVal.value
    const width = Math.min(bounds.width, Number(svg.dataset.mapLayoutWidth) * 60 / (2 * radius))
    const height = Math.min(bounds.height, Number(svg.dataset.mapLayoutHeight) * 60 / (2 * radius))
    return { left: bounds.x + (bounds.width - width) / 2, right: bounds.x + (bounds.width + width) / 2,
      top: bounds.y + (bounds.height - height) / 2, bottom: bounds.y + (bounds.height + height) / 2 }
  })
  expect(await node(page, 'stock:mun:orbit').locator('.state-circle').evaluate(el => el.getBoundingClientRect().width)).toBeCloseTo(60)
  for (let i = 0; i < 3; i++) await zoomIn(page).click()
  await expect.poll(async () => (await box(page))[2]).toBeCloseTo(original[2]! / 1.4 ** 3)
  expect(await svg(page).boundingBox()).toEqual(physical)
  const rendered = await svg(page).evaluate((el, fitted) => {
    const bounds = el.getBoundingClientRect()
    let outsideOldFit = 0
    let clippedAtBoundary = 0
    for (const target of el.querySelectorAll('[data-node-id] .state-circle')) {
      const rect = target.getBoundingClientRect()
      const x = rect.x + rect.width / 2
      const y = rect.y + rect.height / 2
      const hit = document.elementFromPoint(x, y)
      const inside = x >= bounds.left && x < bounds.right && y >= bounds.top && y < bounds.bottom
      const sameNode = hit?.closest('[data-node-id]') === target.parentElement
      if (inside && sameNode && (x < fitted.left || x >= fitted.right || y < fitted.top || y >= fitted.bottom)) outsideOldFit++
      if (!inside && !sameNode) clippedAtBoundary++
    }
    return { outsideOldFit, clippedAtBoundary }
  }, frame)
  expect(rendered.outsideOldFit).toBeGreaterThan(0)
  expect(rendered.clippedAtBoundary).toBeGreaterThan(0)
  await fit(page).click()
  await expect.poll(() => box(page)).toEqual(original)
})

test('keeps RSS centered across the ultrawide height transition and fits back after zooming', async ({ page }) => {
  await page.setViewportSize({ width: 3440, height: 1440 })
  await page.goto('./')
  await switchBaseSystem(page, 'RSS')
  await page.evaluate(() => document.fonts.ready)
  const measure = () => svg(page).evaluate(el => {
    const map = el as SVGSVGElement
    const frame = map.getBoundingClientRect()
    const worldWidth = Number(map.dataset.mapLayoutWidth)
    const worldHeight = Number(map.dataset.mapLayoutHeight)
    const transform = map.getScreenCTM()!
    const center = new DOMPoint(worldWidth / 2, worldHeight / 2).matrixTransform(transform)
    return {
      width: worldWidth * transform.a,
      availableHeight: frame.height,
      centerX: center.x - (frame.left + frame.width / 2),
      centerY: center.y - (frame.top + frame.height / 2),
    }
  })
  const fittedWidthAtTransition = 2321.54
  for (const width of [3440, 5120, 11520]) {
    await page.setViewportSize({ width, height: 1440 })
    // Measure the space used by the planner controls, which varies by browser.
    // The RSS transition is around an available map height of 1064px.
    const transition = Math.ceil(1440 - (await measure()).availableHeight + 1064.04)
    let previousWidth = Infinity
    for (const offset of [1440 - transition, 12, 4, 1, -1, -4, -12]) {
      await page.setViewportSize({ width, height: transition + offset })
      await expect(svg(page)).toHaveAttribute('data-map-layout-height', offset > 0 ? '1320' : '800')
      await expect.poll(async () => {
        const { width, availableHeight } = await measure()
        const expectedWidth = offset > 0 ? availableHeight * 2880 / 1320 : fittedWidthAtTransition
        return Math.abs(width - expectedWidth)
      }).toBeLessThan(.1)
      const fitted = await measure()
      expect(fitted.width).toBeLessThanOrEqual(previousWidth + .25)
      expect(fitted.centerX).toBeCloseTo(0)
      expect(fitted.centerY).toBeCloseTo(0)
      if (offset === -1) expect(previousWidth - fitted.width).toBeLessThan(5)
      previousWidth = fitted.width
      expect(await svg(page).boundingBox()).toEqual(await viewport(page).boundingBox())
    }
  }
  const fitted = await box(page)
  const savedWidth = (await measure()).width
  await zoomIn(page).click()
  await expect.poll(async () => (await measure()).width).toBeCloseTo(savedWidth * 1.4)
  await fit(page).click()
  await expect.poll(() => box(page)).toEqual(fitted)
})

test('animates rapid wheel inputs around one anchor and interpolates back to fit', async ({ page }) => {
  await page.setViewportSize({ width: 1920, height: 1080 })
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.goto('./')
  await pauseCameraClock(page)
  const fitted = await box(page)
  const position = await pointOnMap(page, .46, .43)
  const p = { x: Math.round(position.x), y: Math.round(position.y) }
  const anchor = await screenToMap(page, p)
  const anchored = async () => {
    const current = await screenToMap(page, p)
    expect(current.x).toBeCloseTo(anchor.x)
    expect(current.y).toBeCloseTo(anchor.y)
  }
  await wheelAt(page, p)
  await page.clock.runFor(48)
  const first = (await box(page))[2]!
  expect(first).toBeLessThan(fitted[2]!)
  expect(first).toBeGreaterThan(fitted[2]! / Math.exp(.48))
  await anchored()

  await wheelAt(page, p, 2)
  await page.clock.runFor(48)
  const middle = (await box(page))[2]!
  const target = fitted[2]! / Math.exp(3 * .48)
  expect(middle).toBeLessThan(first)
  expect(middle).toBeGreaterThan(target)
  await anchored()
  await page.clock.runFor(200)
  expect((await box(page))[2]).toBeCloseTo(target)
  await anchored()

  await fit(page).evaluate(el => el.click())
  await page.clock.runFor(48)
  const returning = (await box(page))[2]!
  expect(returning).toBeGreaterThan(target)
  expect(returning).toBeLessThan(fitted[2]!)
  await page.clock.runFor(200)
  expect(await box(page)).toEqual(fitted)
})

test('drag interrupts an animated button zoom and reduced motion applies controls immediately', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 768 })
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.goto('./')
  await pauseCameraClock(page)
  const fitted = await box(page)
  await zoomIn(page).evaluate(el => el.click())
  await page.clock.runFor(64)
  const partial = await box(page)
  expect(partial[2]).toBeLessThan(fitted[2]!)
  expect(partial[2]).toBeGreaterThan(fitted[2]! / 1.4)

  const p = await pointOnMap(page, .55, .45)
  await viewport(page).evaluate((el, { x, y }) => {
    const pointer = { pointerId: 41, pointerType: 'mouse', button: 0, clientY: y }
    el.dispatchEvent(new PointerEvent('pointerdown', { ...pointer, clientX: x }))
    el.dispatchEvent(new PointerEvent('pointermove', { ...pointer, clientX: x - 32 }))
    el.dispatchEvent(new PointerEvent('pointerup', { ...pointer, clientX: x - 32 }))
  }, p)
  await page.clock.runFor(250)
  const interrupted = await box(page)
  expect(interrupted[0]).toBeGreaterThan(partial[0]!)
  expect(interrupted[2]).toBeCloseTo(partial[2]!)

  await page.emulateMedia({ reducedMotion: 'reduce' })
  await fit(page).evaluate(el => el.click())
  await page.clock.runFor(17)
  expect(await box(page)).toEqual(fitted)
  await zoomIn(page).evaluate(el => el.click())
  await page.clock.runFor(17)
  expect((await box(page))[2]).toBeCloseTo(fitted[2]! / 1.4)
})
