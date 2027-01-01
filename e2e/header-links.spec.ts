import { openAbout, aboutEntry, openLegacyCommnet } from './helpers/about'
import { expect, test } from './fixtures/returningPlayer'

for (const viewport of [
  { width: 320, height: 568 },
  { width: 390, height: 844 },
  { width: 600, height: 800 },
  { width: 667, height: 375 },
  { width: 1920, height: 1080 },
]) {
  test(`keeps the GitHub link and planner controls usable at ${viewport.width}×${viewport.height}`, async ({ page, hasTouch }) => {
    await page.setViewportSize(viewport)
    await page.goto('./')

    const header = page.getByRole('banner')
    const title = header.getByRole('heading', { name: 'KSP Mission Planner', exact: true })
    const more = header.getByRole('button', { name: 'More options' })
    const wide = viewport.width >= 1536
    const github = page.getByRole(wide ? 'link' : 'menuitem', { name: 'GitHub project (opens in a new tab)', exact: true })
    const pack = header.getByRole('button', { name: 'Planetary system, planet packs & add-ons' })
    await expect(title).toBeVisible()
    expect(await title.evaluate(element => element.scrollWidth <= element.clientWidth)).toBe(true)
    await expect(pack).toHaveText('Stock')
    await expect(header.getByRole('button', { name: 'Plans', exact: true })).toHaveText('Plans')
    await expect(header.getByText('GitHub')).toHaveCount(0)
    if (!wide) {
      await more.press('Enter')
      await expect(page.getByRole('menu', { name: 'More options' })).toBeVisible()
    } else await expect(more).toHaveCount(0)
    for (const item of [github, page.getByRole(wide ? 'button' : 'menuitem', { name: 'About', exact: true })]) {
      await expect(item).toBeInViewport()
      await expect.poll(async () => (await item.boundingBox())?.height).toBeGreaterThanOrEqual(44)
    }
    await expect(github).toHaveAttribute('href', 'https://github.com/AntonioToni/ksp-deltav')
    await expect(github).toHaveAttribute('target', '_blank')
    expect(await github.evaluate(element => ({ tag: element.tagName, rel: (element as HTMLAnchorElement).rel.split(/\s+/).sort() }))).toEqual({
      tag: 'A', rel: ['noopener', 'noreferrer'],
    })
    if (!wide) await expect(github).toHaveText('GitHub')
    await github.focus()
    await expect(github).toBeFocused()

    if (!wide) {
      await page.keyboard.press('Escape')
      await expect(more).toBeFocused()
    }
    const actions = page.getByRole('group', { name: 'Mission actions' })
    const controls = [
      aboutEntry(page), pack, header.getByRole('button', { name: 'Plans', exact: true }),
      actions.getByRole('button', { name: 'Landing & Capture', exact: true }),
    ]
    for (const control of controls) {
      const bounds = await control.boundingBox()
      expect(bounds).not.toBeNull()
      if (!bounds) throw new Error('A header control is missing')
      expect(bounds.x).toBeGreaterThanOrEqual(0)
      expect(bounds.y).toBeGreaterThanOrEqual(0)
      expect(bounds.x + bounds.width).toBeLessThanOrEqual(viewport.width)
      expect(bounds.y + bounds.height).toBeLessThanOrEqual(viewport.height)
    }

    for (const body of ['kerbin', 'mun']) {
      const node = page.locator(`[data-node-id="stock:${body}:surface"]`)
      await node.focus()
      await node.press('Enter')
    }
    await expect(page.getByTestId('route-total')).toHaveText('5,120 m/s')

    for (const { button, dialogName, closeName } of [
      { button: 'Landing & Capture', dialogName: 'Landing & Capture', closeName: 'Cancel' },
      { button: 'CommNet relay planner', dialogName: 'CommNet relay planner', closeName: 'Close relay planner' },
      { button: 'Model assumptions and data sources', dialogName: 'About these estimates', closeName: 'Close' },
    ]) {
      if (dialogName === 'About these estimates') await openAbout(page, hasTouch ? 'tap' : 'click')
      else if (dialogName === 'CommNet relay planner') await openLegacyCommnet(page, hasTouch ? 'tap' : 'click')
      else await actions.getByRole('button', { name: button, exact: true }).click()
      const dialog = page.getByRole('dialog', { name: dialogName, exact: true })
      await expect(dialog).toBeVisible()
      await dialog.getByRole('button', { name: closeName, exact: true }).click()
      await expect(dialog).toBeHidden()
      if (dialogName !== 'Landing & Capture') await expect(aboutEntry(page)).toBeFocused()
      await expect(page.getByTestId('route-total')).toHaveText('5,120 m/s')
    }

    const dimensions = await page.evaluate(() => ({
      width: document.documentElement.scrollWidth,
      height: document.documentElement.scrollHeight,
      scrollX: window.scrollX,
      scrollY: window.scrollY,
    }))
    expect(dimensions).toEqual({ width: viewport.width, height: viewport.height, scrollX: 0, scrollY: 0 })
    await expect(aboutEntry(page)).toBeVisible()
  })
}

test('opens About from the current header action after crossing the overflow breakpoint', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('./')
  const header = page.getByRole('banner')
  const dialog = page.getByRole('dialog', { name: 'About these estimates', exact: true })
  const more = header.getByRole('button', { name: 'More options', exact: true })
  const direct = header.getByRole('button', { name: 'About', exact: true })
  const url = page.url()
  await expect(more).toBeVisible()
  for (const body of ['kerbin', 'mun']) {
    await page.locator(`[data-node-id="stock:${body}:surface"]`).press('Enter')
  }
  await expect(page.getByTestId('route-total')).toHaveText('5,120 m/s')
  await more.focus()

  await page.setViewportSize({ width: 1920, height: 1080 })
  await expect(direct).toBeVisible()
  await expect(direct).toBeFocused()
  await openAbout(page)
  await expect(dialog).toHaveCount(1)
  await page.keyboard.press('Escape')
  await expect(dialog).toBeHidden()
  await expect(direct).toBeFocused()

  await page.setViewportSize({ width: 1440, height: 900 })
  await expect(more).toBeVisible()
  await expect(more).toBeFocused()
  await openAbout(page, 'keyboard')
  await expect(dialog).toHaveCount(1)
  await page.keyboard.press('Escape')
  await expect(dialog).toBeHidden()
  await expect(more).toBeFocused()
  await expect(page).toHaveURL(url)
  await expect(page.getByTestId('route-total')).toHaveText('5,120 m/s')
})

for (const target of ['Zoom in', 'Mun']) {
  test(`keeps keyboard focus on ${target} when About finishes exiting`, async ({ page }) => {
    await page.clock.install()
    await page.goto('./')
    await openAbout(page, 'keyboard')

    // Finish entry, then hold the exit timer across the next keyboard action.
    await page.clock.pauseAt(new Date(await page.evaluate(() => Date.now() + 60_000)))
    await page.keyboard.press('Escape')
    await expect(page.locator('button[aria-label="More options"]')).toBeFocused()

    const next = target === 'Zoom in'
      ? page.locator('button[aria-label="Zoom in"]')
      : page.locator('[data-node-id="stock:mun:surface"]')
    if (target === 'Zoom in') {
      await page.keyboard.press('Tab')
    } else {
      await page.locator('[data-node-id="stock:kerbin:surface"]').press('Enter')
      await next.focus()
    }
    await expect(next).toBeFocused()
    const heading = page.getByText('About these estimates', { exact: true })
    await expect(heading).toBeAttached()
    await page.clock.resume()
    await expect(heading).not.toBeAttached()
    await expect(next).toBeFocused()

    if (target === 'Mun') {
      await page.keyboard.press('Enter')
      await expect(page.getByTestId('route-total')).toHaveText('5,120 m/s')
      await expect(page.getByRole('menu', { name: 'More options' })).toHaveCount(0)
    }
  })
}
