import { readFile } from 'node:fs/promises'
import { expect, test, type Locator, type Page } from '@playwright/test'

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const planner = (page: Page) => page.getByRole('dialog', { name: 'CommNet relay planner' })
const overview = (page: Page, name: string) => planner(page).getByRole('region', { name, exact: true })
const characteristics = (page: Page) => planner(page).getByRole('region', { name: 'Reference characteristics' })
const fact = (card: Locator, label: string) => card.locator('dt', { hasText: new RegExp(`^${label}$`) }).locator('..').locator('dd')

async function openBodyData(page: Page) {
  await button(page, 'CommNet relay planner').click()
  await planner(page).getByRole('tab', { name: 'Body data', exact: true }).click()
}

async function chooseBody(page: Page, name: string) {
  await planner(page).getByRole('combobox', { name: 'Relay body', exact: true }).click()
  await page.getByRole('listbox').getByRole('option', { name, exact: true }).click()
}

test('keeps pack facts read-only across both modes and technical overrides', async ({ page }) => {
  const portraitRequests: string[] = []
  page.on('request', request => {
    const path = new URL(request.url()).pathname
    if (request.resourceType() === 'image' && /-portrait(?:-[\w-]+)?\.webp$/.test(path)) portraitRequests.push(path)
  })
  await page.goto('./')
  await button(page, 'CommNet relay planner').click()
  await expect(planner(page).getByRole('heading', { name: 'Relay geometry' })).toBeVisible()
  expect(portraitRequests).toEqual([])
  await planner(page).getByRole('tab', { name: 'Body data', exact: true }).click()
  const kerbin = overview(page, 'Kerbin')
  await expect(kerbin.getByText('Stock', { exact: true })).toBeVisible()
  const facts = characteristics(page)
  await expect(fact(facts, 'Atmosphere')).toHaveText('Yes')
  await expect(fact(facts, 'Landable surface')).toHaveText('Yes')
  await expect(fact(facts, 'Surface gravity')).toHaveText('9.81 m/s²')
  await expect(fact(facts, 'Escape velocity')).toHaveText('3.431 km/s')
  await expect(fact(facts, 'Orbital period')).toContainText('Kerbin days · 6 h each')
  const portrait = kerbin.locator('img[src*=".webp"]')
  await expect(portrait).toHaveAttribute('alt', '')
  await expect.poll(() => portrait.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBe(384)
  expect(portraitRequests).toEqual([expect.stringMatching(/\/kerbin-portrait(?:-[\w-]+)?\.webp$/)])
  await expect(kerbin.getByRole('listitem')).toHaveText(['Mun', 'Minmus'])
  await expect(kerbin.getByRole('listitem').first().locator('img')).toHaveAttribute('src', /\/mun(?:-[\w-]+)?\.png(?:\?.*)?$/)
  await expect(planner(page).getByRole('button', { name: 'Rotate relays' })).toHaveCount(0)

  await button(page, 'Edit in Advanced mode').click()
  const atmosphere = planner(page).getByRole('textbox', { name: 'Atmosphere height', exact: true })
  await atmosphere.fill('0')
  await expect(atmosphere).toHaveValue('0')
  await expect(fact(facts, 'Atmosphere')).toHaveText('Yes')
  await expect(fact(facts, 'Surface gravity')).toHaveText('9.81 m/s²')
  await expect(kerbin.locator('input, select, [contenteditable]')).toHaveCount(0)
  await button(page, 'Restore preset').click()
  await expect(atmosphere).toHaveValue('70')

  await chooseBody(page, 'Jool')
  await expect(fact(facts, 'Body type')).toHaveText('Gas giant')
  await expect(fact(facts, 'Landable surface')).toHaveText('No')
  await expect(fact(facts, 'Atmosphere')).toHaveText('Yes')
  await expect(fact(facts, 'Surface gravity')).toHaveCount(0)
  await expect(fact(facts, 'Gravity at reference radius')).not.toBeEmpty()
  await expect(fact(facts, 'Escape velocity at reference radius')).not.toBeEmpty()
  const jool = overview(page, 'Jool').locator('img[src*=".webp"]')
  await expect.poll(() => jool.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBe(384)
  expect(portraitRequests).toEqual([
    expect.stringMatching(/\/kerbin-portrait(?:-[\w-]+)?\.webp$/),
    expect.stringMatching(/\/jool-portrait(?:-[\w-]+)?\.webp$/),
  ])
  await expect(planner(page).locator('summary').filter({ hasText: /^Body field guide$/ }).locator('..')).not.toHaveAttribute('open', '')
})

test('shows OPM Eeloo under Sarnus and stacks the overview on a narrow phone', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 700 })
  await page.goto('./')
  await button(page, 'OPM').click()
  await openBodyData(page)
  await chooseBody(page, 'Eeloo')
  const eeloo = overview(page, 'Eeloo')
  await expect(eeloo.getByText('OPM', { exact: true })).toBeVisible()
  await expect(fact(characteristics(page), 'Body type')).toHaveText('Moon')
  await expect(fact(characteristics(page), 'Parent body')).toHaveText('Sarnus')
  await expect(fact(characteristics(page), 'Semi-major axis')).toHaveText('19,105.978 km')
  await expect(eeloo.getByRole('heading', { name: 'Natural satellites' })).toHaveCount(0)
  const image = eeloo.locator('img')
  await expect.poll(() => image.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0)
  await expect(image).toHaveCSS('object-fit', 'contain')
  await expect(image).toHaveCSS('width', '192px')
  const reference = planner(page).getByTestId('relay-body-reference')
  const left = (await reference.boundingBox())!
  const right = (await eeloo.boundingBox())!
  expect(right.y).toBeGreaterThanOrEqual(left.y + left.height)
  expect(right.x + right.width).toBeLessThanOrEqual(320)
  await eeloo.scrollIntoViewIfNeeded()
  await expect(image).toBeInViewport({ ratio: 1 })
  await page.setViewportSize({ width: 1440, height: 900 })
  await expect(image).toHaveCSS('width', '264px')
  expect((await eeloo.boundingBox())!.x).toBeGreaterThan((await reference.boundingBox())!.x + (await reference.boundingBox())!.width)
  await page.setViewportSize({ width: 667, height: 375 })
  await chooseBody(page, 'Sarnus')
  const sarnus = overview(page, 'Sarnus')
  await expect(sarnus.getByRole('listitem')).toHaveText(['Hale', 'Ovok', 'Eeloo', 'Slate', 'Tekto'])
  const ringedPortrait = sarnus.locator('img[src*=".webp"]')
  await expect(ringedPortrait).toHaveCSS('object-fit', 'contain')
  await expect(ringedPortrait).toHaveCSS('width', '192px')
  expect(await sarnus.evaluate(element => element.scrollWidth <= element.clientWidth)).toBe(true)
})

test('shows a color marker and pack metadata when a body has no approved portrait', async ({ page }) => {
  await page.goto('./')
  await button(page, 'Custom planet packs & add-ons').click()
  const manager = page.getByRole('dialog', { name: 'Planet packs' })
  await manager.getByRole('tab', { name: 'Add-ons', exact: true }).click()
  await manager.getByRole('button', { name: 'Use Stock + Kcalbeloh', exact: true }).click()
  await openBodyData(page)
  await chooseBody(page, 'Suluco')
  const suluco = overview(page, 'Suluco')
  await expect(fact(characteristics(page), 'Parent body')).toHaveText('Sunorc')
  await expect(suluco.getByRole('listitem')).toHaveText('Tot')
  await expect(suluco.getByText('Portrait unavailable')).toBeVisible()
  await expect(suluco.locator('img')).toHaveCount(0)
})


test('uses Earth days in RSS and omits unavailable custom reference physics', async ({ page }) => {
  await page.goto('./')
  await button(page, 'RSS').click()
  await openBodyData(page)
  const facts = characteristics(page)
  await expect(fact(facts, 'Body type')).toHaveText('Terrestrial planet')
  await expect(fact(facts, 'Orbital period')).toContainText('Earth days · 24 h each')
  await expect(overview(page, 'Earth').getByRole('listitem')).toHaveText('Moon')
  await planner(page).getByRole('button', { name: 'Close', exact: true }).click()

  await button(page, 'Custom planet packs & add-ons').click()
  const manager = page.getByRole('dialog', { name: 'Planet packs' })
  await manager.getByRole('tab', { name: 'Custom packs', exact: true }).click()
  await manager.getByLabel('Import planet pack', { exact: true }).setInputFiles({
    name: 'custom.json', mimeType: 'application/json', buffer: await readFile('docs/examples/custom-pack.json'),
  })
  await manager.getByRole('button', { name: 'Use Haven example system', exact: true }).click()
  await openBodyData(page)
  await expect(overview(page, 'Haven').getByText('Portrait unavailable')).toBeVisible()
  await expect(overview(page, 'Haven').getByRole('listitem')).toHaveText('Pebble')
  await expect(fact(facts, 'Parent body')).toHaveText('Ember')
  await expect(fact(facts, 'Surface gravity')).toHaveCount(0)
  await expect(facts.getByText('Reference orbital data unavailable')).toBeVisible()
})
