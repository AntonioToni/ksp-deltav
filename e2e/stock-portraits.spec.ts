import { switchBaseSystem } from './helpers/planetarySystem'
import { openAbout } from './helpers/about'
import { expect, test, type Locator, type Page } from './fixtures/returningPlayer'
import { atmosphereDialog, openAtmosphere } from './helpers/atmosphere'

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const node = (page: Page, id: string) => page.locator(`[data-node-id="${id}"]`)

async function expectPortrait(container: Locator, body: string, size: number) {
  const portrait = container.locator('img')
  await expect(portrait).toHaveAttribute('src', new RegExp(`/${body}(?:-[\\w-]+)?\\.png(?:\\?.*)?$`))
  await expect(portrait).toHaveAttribute('alt', '')
  await expect(portrait).toHaveAttribute('width', String(size))
  await expect(portrait).toHaveAttribute('height', String(size))
  await expect.poll(() => portrait.evaluate((image: HTMLImageElement) => image.naturalWidth)).toBeGreaterThan(0)
  await expect(portrait).toBeInViewport({ ratio: 1 })
}

test('keeps Stock portraits decorative and within the existing controls on a narrow phone', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 700 })
  await page.goto('./')
  const origin = button(page, 'Choose origin')
  const destination = button(page, 'Choose destination')
  await expect(origin.locator('img')).toHaveCount(0)
  await expect(destination.locator('img')).toHaveCount(0)
  const unselectedHeight = (await origin.boundingBox())!.height

  await node(page, 'stock:kerbin:surface').click()
  await node(page, 'stock:mun:surface').click()
  await expect(page.getByTestId('route-total')).toHaveText('5,120 m/s')
  await expect(origin).toHaveAccessibleDescription('Kerbin surface')
  await expect(destination).toHaveAccessibleDescription('Mun surface')
  expect((await origin.boundingBox())!.height).toBe(unselectedHeight)
  await expectPortrait(origin, 'kerbin', 24)
  await expectPortrait(destination, 'mun', 24)
  expect(await destination.getByText('B · Destination', { exact: true })
    .evaluate(heading => heading.scrollWidth <= heading.clientWidth)).toBe(true)
  await expect(page.getByRole('group', { name: /Delta-V state map/ }).locator('image')).toHaveCount(0)

  await button(page, 'Stops (0)').click()
  const stops = page.getByRole('dialog', { name: 'Mission stops' })
  const stop = stops.getByRole('combobox', { name: 'Choose a stop' })
  await stop.fill('Minmus low orbit')
  await expectPortrait(page.getByRole('option', { name: 'Minmus low orbit', exact: true }), 'minmus', 24)
  await stop.press('ArrowDown')
  await stop.press('Enter')
  await expect(stop).toHaveValue('Minmus low orbit')
  await expectPortrait(stops.locator('.MuiAutocomplete-root'), 'minmus', 24)
  await button(page, 'Add stop').click()
  await expectPortrait(stops.getByRole('listitem', { name: 'Stop 1: Minmus low orbit' }), 'minmus', 24)
  await button(page, 'Done').click()
  await expect(button(page, 'Stops (1)')).toBeVisible()

  await openAtmosphere(page)
  const picker = atmosphereDialog(page).getByRole('combobox', { name: 'Celestial body', exact: true })
  await expectPortrait(picker, 'kerbin', 24)
  expect((await picker.locator('..').boundingBox())!.height).toBe(44)
  await picker.click()
  const eve = page.getByRole('option', { name: 'Eve', exact: true })
  await expectPortrait(eve, 'eve', 28)
  await eve.click()
  await expectPortrait(picker, 'eve', 24)
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320)
})

test('fits both narrow Stock endpoint headings and portraits with fallback fonts', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 700 })
  await page.route(/\.woff2?$/, route => route.abort())
  await page.goto('./')
  await page.evaluate(() => document.fonts.ready)
  const endpoints = [
    { control: button(page, 'Choose origin'), id: 'kerbin', state: 'Kerbin surface', heading: 'A · Origin' },
    { control: button(page, 'Choose destination'), id: 'mun', state: 'Mun surface', heading: 'B · Destination' },
  ]
  const heights = await Promise.all(endpoints.map(async ({ control }) => (await control.boundingBox())!.height))
  for (const [index, endpoint] of endpoints.entries()) {
    const { control, id, state, heading } = endpoint
    await node(page, `stock:${id}:surface`).press('Enter')
    await expect(control).toHaveAccessibleDescription(state)
    expect((await control.boundingBox())!.height).toBe(heights[index])
    expect(heights[index]).toBeGreaterThanOrEqual(44)
    await expectPortrait(control, id, 24)
    await expect(control.locator('img')).toHaveCSS('width', '24px')
    expect(await control.getByText(heading, { exact: true })
      .evaluate(label => label.scrollWidth <= label.clientWidth)).toBe(true)
  }
  await expect(page.getByTestId('route-total')).toHaveText('5,120 m/s')
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320)
})

test('enlarges endpoint portraits across desktop layouts while keeping long labels readable', async ({ page }) => {
  await page.setViewportSize({ width: 899, height: 850 })
  await page.goto('./')
  await node(page, 'stock:kerbin:surface').click()
  await node(page, 'stock:duna:elliptical').click()
  const origin = button(page, 'Choose origin')
  const destination = button(page, 'Choose destination')
  for (const endpoint of [origin, destination]) {
    await expect(endpoint.locator('img')).toHaveCSS('width', '24px')
  }

  await page.evaluate(() => document.fonts.ready)
  const label = destination.locator('#end-state')
  for (const [width, size] of [[900, '28px'], [901, '28px'], [1023, '28px'], [1024, '36px'], [1440, '36px'], [2560, '36px']] as const) {
    await page.setViewportSize({ width, height: 850 })
    for (const endpoint of [origin, destination]) {
      const portrait = endpoint.locator('img')
      await expect(portrait).toHaveCSS('width', size)
      await expect(portrait).toHaveCSS('height', size)
      await expect(portrait).toHaveCSS('object-fit', 'contain')
      const bounds = (await endpoint.boundingBox())!
      const image = (await portrait.boundingBox())!
      expect(image.y + image.height / 2).toBeCloseTo(bounds.y + bounds.height / 2, 1)
    }
    expect(await label.evaluate(element => element.scrollWidth <= element.clientWidth), `Label at ${width}px`).toBe(true)
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width)
  }

  await expect(destination).toHaveAccessibleDescription('Duna elliptical orbit')
  await page.setViewportSize({ width: 900, height: 850 })
  // Keep the label readable while the bundled font is still loading.
  await page.addStyleTag({ content: '#end-state { font-family: sans-serif !important }' })
  expect(await label.evaluate(element => element.scrollWidth <= element.clientWidth), 'Label with fallback font at 900px').toBe(true)
})

test('shares Stock portraits with OPM and uses RSS-specific portraits', async ({ page }) => {
  await page.goto('./')
  await switchBaseSystem(page, 'OPM')
  await openAtmosphere(page)
  const picker = atmosphereDialog(page).getByRole('combobox', { name: 'Celestial body', exact: true })
  await expect(picker).toContainText('Kerbin')
  await expectPortrait(picker, 'kerbin', 24)
  await picker.click()
  await expectPortrait(page.getByRole('option', { name: 'Tekto', exact: true }), 'tekto', 28)
  await page.keyboard.press('Escape')
  await page.keyboard.press('Escape')

  await switchBaseSystem(page, 'RSS')
  await openAtmosphere(page, 'Earth')
  await expectPortrait(picker, 'earth', 24)
  await page.keyboard.press('Escape')
})

test('keeps the collapsed artwork credits accessible and falls back on a failed image load', async ({ page }) => {
  await page.route(/\/kerbin(?:-[\w-]+)?\.png(?:\?.*)?$/, route => (
    route.request().resourceType() === 'image' ? route.abort() : route.continue()
  ))
  await page.goto('./')
  const origin = button(page, 'Choose origin')
  await node(page, 'stock:kerbin:surface').click()
  await expect(origin).toHaveAccessibleDescription('Kerbin surface')
  await expect(origin.locator('img')).toHaveCount(0)

  await openAbout(page)
  const sources = page.getByRole('tabpanel', { name: 'Sources & assumptions' })
  const attribution = sources.locator('summary').filter({ hasText: /^Artwork attribution$/ })
  const credits = sources.getByRole('link', { name: 'artwork credits', exact: true })
  await expect(credits).toHaveCount(0)
  await attribution.focus()
  await attribution.press('Enter')
  await expect(credits).toHaveAttribute('href', /\/docs\/ARTWORK\.md$/)
  await expect(sources.getByRole('link', { name: 'CC BY-NC-SA 4.0' })).toBeVisible()
})
