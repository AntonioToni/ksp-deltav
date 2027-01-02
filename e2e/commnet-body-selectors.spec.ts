import { confirmPackSwitch, switchBaseSystem, managePlanetPacks } from './helpers/planetarySystem'
import { openLegacyCommnet } from './helpers/about'
import { readFile } from 'node:fs/promises'
import { expect, test, type Locator, type Page } from './fixtures/returningPlayer'

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const planner = (page: Page) => page.getByRole('dialog', { name: 'CommNet relay planner', exact: true })
const field = (page: Page, name = 'Relay body') => planner(page).getByRole('combobox', { name, exact: true })
const tab = (page: Page, name: string) => planner(page).getByRole('tab', { name, exact: true })
const list = (page: Page) => page.getByRole('listbox')
const option = (page: Page, name: string) => list(page).getByRole('option', { name, exact: true })

async function portrait(container: Locator, name: string) {
  const img = container.locator('img')
  await expect(img).toHaveAttribute('src', new RegExp(`/${name}(?:-[\\w-]+)?\\.png(?:\\?.*)?$`))
  await expect(img).toHaveAttribute('alt', '')
  await expect(img).toHaveCSS('width', '28px')
  await expect(img).toHaveCSS('height', '28px')
  await expect(img).toHaveCSS('object-fit', 'contain')
}

async function choose(page: Page, label: string, name: string) {
  await field(page, label).click()
  await option(page, name).click()
}

async function selectAddOn(page: Page, name: string) {
  await managePlanetPacks(page)
  const manager = page.getByRole('dialog', { name: 'Planet packs' })
  await manager.getByRole('tab', { name: 'Add-ons', exact: true }).click()
  await manager.getByRole('button', { name: `Use ${name}`, exact: true }).click()
  await confirmPackSwitch(page)
}

test('reuses illustrated body controls across the planner and preserves their selections', async ({ page }) => {
  const imageRequests = new Set<string>()
  page.on('request', request => {
    const path = new URL(request.url()).pathname
    if (request.resourceType() === 'image' && (path.includes('-portraits/') || /\/assets\/[^/]+\.png$/.test(path))) imageRequests.add(path)
  })
  await page.goto('./')
  await openLegacyCommnet(page)
  await portrait(field(page), 'kerbin')
  await expect.poll(() => field(page).locator('img').evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0)
  expect([...imageRequests]).toEqual([expect.stringMatching(/\/kerbin(?:-[\w-]+)?\.png$/)])
  await field(page).click()
  await expect(option(page, 'Kerbin')).toHaveCount(1)
  await expect(option(page, 'Kerbol')).toHaveCount(0)
  await expect(option(page, 'Mun')).toHaveAccessibleDescription('Orbits Kerbin')
  await portrait(option(page, 'Mun'), 'mun')
  await expect(option(page, 'Mun').locator('img')).toHaveAttribute('loading', 'lazy')
  await option(page, 'Mun').click()
  for (const name of ['Deployment', 'Body data']) {
    await tab(page, name).click()
    await portrait(field(page, name === 'Body data' ? 'Celestial body' : 'Relay body'), 'mun')
  }

  await tab(page, 'Signals').click()
  await choose(page, 'Transmitter body', 'Jool')
  await portrait(field(page, 'Transmitter body'), 'jool')
  await field(page, 'Receiver body').click()
  await expect(option(page, 'Jool')).toHaveCount(0)
  await expect(option(page, 'Laythe')).toHaveAccessibleDescription('Orbits Jool')
  await expect(option(page, 'Laythe')).toContainText('Jool')
  await portrait(option(page, 'Laythe'), 'laythe')
  await option(page, 'Laythe').click()
  await portrait(field(page, 'Receiver body'), 'laythe')
  await button(page, 'Add relay').click()
  await choose(page, 'Relay 1 body', 'Tylo')
  await portrait(field(page, 'Relay 1 body'), 'tylo')

  await tab(page, 'Network').click()
  await portrait(field(page), 'mun')
  await tab(page, 'Signals').click()
  await portrait(field(page, 'Relay 1 body'), 'tylo')
  await field(page, 'Relay 1 body').click()
  await page.goBack()
  await expect(list(page)).toHaveCount(0)
  await page.goForward()
  await expect(tab(page, 'Signals')).toHaveAttribute('aria-selected', 'true')
  await portrait(field(page, 'Relay 1 body'), 'tylo')
})

test('orders OPM moons by their real parent and supports keyboard typeahead through the scrollable list', async ({ page }) => {
  await page.goto('./')
  await switchBaseSystem(page, 'OPM')
  await openLegacyCommnet(page)
  await field(page).press('ArrowDown')
  await expect(option(page, 'Sarnus')).toHaveCount(1)
  await expect(option(page, 'Eeloo')).toHaveAccessibleDescription('Orbits Sarnus')
  await expect(option(page, 'Sarnus')).toHaveCSS('font-weight', '500')
  await expect(option(page, 'Eeloo')).toHaveCSS('font-weight', '400')
  await expect(option(page, 'Sarnus')).toHaveCSS('padding-left', '16px')
  await expect(option(page, 'Eeloo')).toHaveCSS('padding-left', '37px')
  await portrait(option(page, 'Sarnus'), 'sarnus')
  const names = await list(page).getByRole('option').evaluateAll(options => options.map(item => item.getAttribute('aria-label')))
  expect(names.slice(names.indexOf('Sarnus'), names.indexOf('Sarnus') + 6)).toEqual(['Sarnus', 'Hale', 'Ovok', 'Eeloo', 'Slate', 'Tekto'])
  await page.keyboard.type('tek')
  await expect(option(page, 'Tekto')).toBeFocused()
  await expect(option(page, 'Tekto')).toBeInViewport()
  await page.keyboard.press('Enter')
  await portrait(field(page), 'tekto')
  await field(page).press('ArrowDown')
  await page.keyboard.press('Escape')
  await expect(field(page)).toBeFocused()
})

for (const pack of ['Stock + Kcalbeloh', 'OPM + Kcalbeloh']) {
  test(`groups ${pack} without exposing stars as options and uses the correct imagery`, async ({ page }) => {
    await page.goto('./')
    await selectAddOn(page, pack)
    await openLegacyCommnet(page)
    await field(page).click()
    const heading = list(page).locator('li[role="presentation"]').filter({ hasText: /^Sunorc$/ })
    await expect(heading).toBeVisible()
    await expect(heading).toHaveCSS('font-weight', '500')
    await expect(option(page, 'Sunorc')).toHaveCount(0)
    await expect(option(page, 'Kcalbeloh')).toHaveCount(0)
    await portrait(option(page, 'Kerbin'), 'kerbin')
    if (pack.startsWith('OPM')) await portrait(option(page, 'Sarnus'), 'sarnus')
    const suluco = option(page, 'Suluco')
    await expect(suluco).toHaveAccessibleDescription('Orbits Sunorc')
    await expect(suluco.locator('img')).toHaveCount(0)
    await expect(suluco.locator('[aria-hidden="true"] span')).toHaveCSS('background-color', 'rgb(131, 207, 200)')
    await suluco.click()
    await expect(field(page)).toHaveText('Suluco')
    await expect(field(page).locator('img')).toHaveCount(0)
  })
}

test('keeps RSS dropdowns within narrow, landscape, and ultrawide viewports', async ({ page }) => {
  await page.goto('./')
  await switchBaseSystem(page, 'RSS')
  await openLegacyCommnet(page)
  await tab(page, 'Signals').click()
  for (const [width, height] of [[320, 700], [740, 360], [2560, 1000]]) {
    await page.setViewportSize({ width, height })
    const transmitter = field(page, 'Transmitter body')
    await portrait(transmitter, 'earth')
    const control = (await transmitter.locator('..').boundingBox())!
    const image = (await transmitter.locator('img').boundingBox())!
    expect(control.height).toBe(width < 800 ? 44 : 40)
    expect(image.y + image.height / 2).toBeCloseTo(control.y + control.height / 2, 0)
    expect(await transmitter.evaluate(element => element.scrollWidth <= element.clientWidth)).toBe(true)
    await transmitter.click()
    await expect(option(page, 'Moon')).toHaveAccessibleDescription('Orbits Earth')
    await portrait(option(page, 'Jupiter'), 'jupiter')
    const paper = list(page).locator('..')
    const bounds = (await paper.boundingBox())!
    expect(bounds.height).toBeLessThanOrEqual(height * .56 + 1)
    expect(bounds.x).toBeGreaterThanOrEqual(0)
    expect(bounds.x + bounds.width).toBeLessThanOrEqual(width)
    expect(await list(page).evaluate(element => element.scrollWidth <= element.clientWidth)).toBe(true)
    await page.keyboard.press('Escape')
    await expect(list(page)).toHaveCount(0)
  }
})

test('wraps long custom body names and keeps color fallbacks without exposing the star', async ({ page }) => {
  const pack = JSON.parse(await readFile('docs/examples/custom-pack.json', 'utf8'))
  const name = 'Pebble with a long name for a moon in an imported planetary system'
  pack.bodies.find((body: { id: string }) => body.id === 'example:pebble').name = name
  await page.setViewportSize({ width: 320, height: 700 })
  await page.goto('./')
  await managePlanetPacks(page)
  const manager = page.getByRole('dialog', { name: 'Planet packs' })
  await manager.getByRole('tab', { name: 'Custom packs', exact: true }).click()
  await manager.getByLabel('Import planet pack', { exact: true }).setInputFiles({
    name: 'custom-bodies.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(pack)),
  })
  await manager.getByRole('button', { name: `Use ${pack.name}`, exact: true }).click()
  await confirmPackSwitch(page)
  await openLegacyCommnet(page)
  await tab(page, 'Signals').click()
  await planner(page).getByRole('button', { name: 'Advanced', exact: true }).click()
  await choose(page, 'Signal geometry', 'Circular reference orbits')
  await field(page, 'Receiver body').click()
  const moon = option(page, name)
  await expect(moon).toHaveAccessibleDescription('Orbits Haven')
  await expect(option(page, 'Haven')).toHaveCount(0)
  await expect(option(page, 'Ember')).toHaveCount(0)
  await expect(moon.locator('img')).toHaveCount(0)
  expect(await moon.evaluate(element => element.scrollWidth <= element.clientWidth)).toBe(true)
  await moon.click()
  await expect(field(page, 'Receiver body').getByText(name)).toHaveAttribute('title', name)
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320)
})
