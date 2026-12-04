import { expect, test, type Locator, type Page } from '@playwright/test'

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const planner = (page: Page) => page.getByRole('dialog', { name: 'CommNet relay planner' })
const overview = (page: Page, name: string) => planner(page).getByRole('region', { name, exact: true })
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
  await page.goto('./')
  await openBodyData(page)
  const kerbin = overview(page, 'Kerbin')
  await expect(kerbin.getByText('Stock', { exact: true })).toBeVisible()
  await expect(fact(kerbin, 'Atmosphere')).toHaveText('Yes')
  await expect(fact(kerbin, 'Landable surface')).toHaveText('Yes')
  await expect(kerbin.locator('img')).toHaveAttribute('src', /\/kerbin(?:-[\w-]+)?\.png(?:\?.*)?$/)
  await expect(kerbin.locator('img')).toHaveAttribute('alt', '')
  await expect(planner(page).getByRole('button', { name: 'Rotate relays' })).toHaveCount(0)

  await button(page, 'Edit in Advanced mode').click()
  const atmosphere = planner(page).getByRole('textbox', { name: 'Atmosphere height', exact: true })
  await atmosphere.fill('0')
  await expect(atmosphere).toHaveValue('0')
  await expect(fact(kerbin, 'Atmosphere')).toHaveText('Yes')
  await expect(kerbin.locator('input, select, [contenteditable]')).toHaveCount(0)
  await button(page, 'Restore preset').click()
  await expect(atmosphere).toHaveValue('70')

  await chooseBody(page, 'Jool')
  const jool = overview(page, 'Jool')
  await expect(fact(jool, 'Body type')).toHaveText('Gas giant')
  await expect(fact(jool, 'Landable surface')).toHaveText('No')
  await expect(fact(jool, 'Atmosphere')).toHaveText('Yes')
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
  await expect(fact(eeloo, 'Body type')).toHaveText('Moon')
  await expect(fact(eeloo, 'Parent body')).toHaveText('Sarnus')
  const image = eeloo.locator('img')
  await expect.poll(() => image.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0)
  await expect(image).toHaveCSS('object-fit', 'contain')
  expect((await image.boundingBox())!.width).toBeGreaterThan(100)
  const reference = planner(page).getByTestId('relay-body-reference')
  const left = (await reference.boundingBox())!
  const right = (await eeloo.boundingBox())!
  expect(right.y).toBeGreaterThanOrEqual(left.y + left.height)
  expect(right.x + right.width).toBeLessThanOrEqual(320)
  await eeloo.scrollIntoViewIfNeeded()
  await expect(image).toBeInViewport({ ratio: 1 })
  await page.setViewportSize({ width: 1440, height: 900 })
  expect((await eeloo.boundingBox())!.x).toBeGreaterThan((await reference.boundingBox())!.x + (await reference.boundingBox())!.width)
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
  await expect(fact(suluco, 'Parent body')).toHaveText('Sunorc')
  await expect(suluco.getByText('Portrait unavailable')).toBeVisible()
  await expect(suluco.locator('img')).toHaveCount(0)
})
