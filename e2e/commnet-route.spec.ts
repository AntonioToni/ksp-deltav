import { confirmPackSwitch, managePlanetPacks } from './helpers/planetarySystem'
import { openAbout, aboutEntry, legacyCommnetLink, openLegacyCommnet } from './helpers/about'
import { expect, test, type Page } from '@playwright/test'
import { test as returningPlayer } from './fixtures/returningPlayer'

const canonical = 'https://ksp.antoniotoni.com/'
const launcher = aboutEntry
const dialog = (page: Page) => page.getByRole('dialog', { name: 'CommNet relay planner', exact: true })
const swapEndpoints = (page: Page) => dialog(page).getByRole('button', { name: 'Swap signal endpoints', exact: true })
const linkDirectionControl = (page: Page) => swapEndpoints(page).or(dialog(page).getByRole('button', { name: 'Reverse link', exact: true }))

const preview = Boolean(process.env.VITE_PREVIEW_PR_NUMBER?.trim())
const structuredData = (page: Page) => page.locator('head script[type="application/ld+json"]')
const socialMetadata = (page: Page) => page.locator('head meta[name="description"], head meta[property^="og:"], head meta[name^="twitter:"]')

async function expectCommnetSchema(page: Page) {
  const script = page.locator('head #commnet-page-schema')
  if (preview) {
    await expect(structuredData(page)).toHaveCount(0)
    return
  }
  await expect(script).toHaveCount(1)
  await expect(structuredData(page)).toHaveCount(3)
  expect(JSON.parse((await script.textContent())!)).toEqual({
    '@context': 'https://schema.org',
    '@type': 'WebPage',
    '@id': canonical + 'commnet#webpage',
    url: canonical + 'commnet',
    name: await page.title(),
    description: await page.locator('head meta[name="description"]').getAttribute('content'),
    isPartOf: { '@id': canonical + '#website' },
    mainEntity: { '@id': canonical + '#application' },
  })
}

returningPlayer('opens the existing relay dialog on the same document, preserving mission and relay state through history', async ({ page }) => {
  await page.goto('/')
  const originalTitle = await page.title()
  const originalSchema = await structuredData(page).allTextContents()
  const originalMetadata = await socialMetadata(page).evaluateAll(tags => tags.map(tag => tag.outerHTML))
  await expect(dialog(page)).toBeHidden()
  await openAbout(page)
  await expect(legacyCommnetLink(page)).toHaveAttribute('href', '/commnet')
  await page.keyboard.press('Escape')
  for (const id of ['stock:kerbin:surface', 'stock:mun:surface']) {
    const node = page.locator(`[data-node-id="${id}"]`)
    await node.focus()
    await node.press('Enter')
  }
  await expect(page.getByTestId('route-total')).toHaveText('5,120 m/s')
  await openLegacyCommnet(page, 'keyboard')
  await expect(page).toHaveURL(/\/commnet$/)
  await expect(dialog(page)).toBeVisible()
  await expect(page).toHaveTitle(/CommNet & Kerbalism Relay Planner/)
  await expect(page.locator('head link[rel="canonical"]')).toHaveAttribute('href', canonical + 'commnet')
  await expect(page.locator('head meta[property="og:url"]')).toHaveAttribute('content', canonical + 'commnet')
  await expectCommnetSchema(page)
  await dialog(page).getByRole('tab', { name: 'Signals', exact: true }).click()
  await page.goBack()
  await expect(page).toHaveURL(/\/$/)
  await expect(dialog(page)).toBeHidden()
  await expect(page).toHaveTitle(originalTitle)
  await expect.poll(() => structuredData(page).allTextContents()).toEqual(originalSchema)
  expect(await socialMetadata(page).evaluateAll(tags => tags.map(tag => tag.outerHTML))).toEqual(originalMetadata)
  await expect(page.locator('head link[rel="canonical"]')).toHaveAttribute('href', canonical)
  await expect(page.getByTestId('route-total')).toHaveText('5,120 m/s')
  await page.goForward()
  await expect(page).toHaveURL(/\/commnet$/)
  await expect(dialog(page)).toBeVisible()
  await expect(dialog(page).getByRole('tab', { name: 'Signals', exact: true })).toHaveAttribute('aria-selected', 'true')
  await expectCommnetSchema(page)
  await dialog(page).getByRole('button', { name: 'Close relay planner' }).click()
  await expect(page).toHaveURL(/\/$/)
  await expect(dialog(page)).toBeHidden()
  await expect(page.getByTestId('route-total')).toHaveText('5,120 m/s')
  await openLegacyCommnet(page)
  await expect(page).toHaveURL(/\/commnet$/)
  await expect(dialog(page)).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page).toHaveURL(/\/$/)
  await expect(dialog(page)).toBeHidden()
  await expect(launcher(page)).toBeFocused()
})

test('direct navigation and refresh open the existing dialog, and closing a direct entry stays on the planner', async ({ page }) => {
  const response = await page.goto('/commnet')
  expect(response?.status()).toBe(200)
  await expect(page).toHaveURL(/\/commnet$/)
  await expect(dialog(page)).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page).toHaveURL(/\/$/)
  await expect(launcher(page)).toBeFocused()
  await page.goto('/commnet')
  await expect(dialog(page)).toBeVisible()
  await page.reload()
  await expect(dialog(page)).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page).toHaveURL(/\/$/)
  await expect(dialog(page)).toBeHidden()
  await expect(launcher(page)).toBeFocused()
  await openLegacyCommnet(page, 'keyboard')
  await expect(dialog(page)).toBeVisible()
  await page.reload()
  await expect(dialog(page)).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page).toHaveURL(/\/$/)
  await expect(launcher(page)).toBeFocused()
})

test('describes the relay markers and surface craft on the diagram image', async ({ page }) => {
  await page.goto('/commnet')
  const diagram = dialog(page).getByRole('img', { name: 'Kerbin equatorial relay diagram', exact: true })
  await expect(diagram).toHaveAccessibleDescription(/3 equally spaced relays.*Markers are numbered 1 through 3.*example surface craft at longitude 0°/)
  await expect(diagram.locator('g[data-relay-station]')).toHaveCount(1)
  await expect(diagram.locator('g[data-relay-satellite]')).toHaveCount(3)
  await expect(diagram.locator('g[aria-label], g[aria-labelledby]')).toHaveCount(0)
})

test('serves distinct initial HTML and preserves deployment indexing rules', async ({ browser, baseURL, request }, testInfo) => {
  const response = await request.get('/commnet')
  await expect(response).toBeOK()
  const context = await browser.newContext({ javaScriptEnabled: false, baseURL })
  try {
    const page = await context.newPage()
    await page.goto('/commnet')
    await expect(page).toHaveTitle('CommNet & Kerbalism Relay Planner | KSP Mission Planner')
    await expect(page.locator('head link[rel="canonical"]')).toHaveCount(1)
    await expect(page.locator('head link[rel="canonical"]')).toHaveAttribute('href', canonical + 'commnet')
    await expect(page.locator('head meta[property="og:url"]')).toHaveAttribute('content', canonical + 'commnet')
    await expect(page.locator('head meta[name="description"]')).toHaveAttribute('content', /Kerbalism/)
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('KSP CommNet & Kerbalism Relay Planner')
    await expectCommnetSchema(page)
    const sharedSchema = await page.locator('head script[type="application/ld+json"]:not(#commnet-page-schema)').allTextContents()
    await expect(page.getByRole('link', { name: 'Delta-V map and mission planner' })).toHaveAttribute('href', '/')
    if (preview) {
      await expect(page.locator('head meta[name="robots"]')).toHaveAttribute('content', /noindex/)
      await expect(page.locator('head meta[http-equiv="Content-Security-Policy"]')).toHaveAttribute('content', /connect-src 'none'/)
      expect(response.headers()['x-robots-tag']).toContain('noindex')
    } else {
      await expect(page.locator('head meta[name="robots"]')).toHaveAttribute('content', /^index, follow/)
      const sitemap = await request.get('/sitemap.xml')
      await expect(sitemap).toBeOK()
      expect(await sitemap.text()).toContain(`<loc>${canonical}commnet</loc>`)
    }
    await page.goto('/')
    await expect(page.locator('head #commnet-page-schema')).toHaveCount(0)
    expect(await structuredData(page).allTextContents()).toEqual(sharedSchema)
    await expect(page.getByRole('link', { name: 'CommNet relay planner', exact: true })).toHaveAttribute('href', '/commnet')
    if (testInfo.config.metadata.staticDeployment === true) {
      expect((await request.get('/this-route-does-not-exist')).status()).toBe(404)
      for (const alias of ['/commnet/', '/commnet.html']) {
        const redirected = await request.get(alias)
        await expect(redirected).toBeOK()
        expect(new URL(redirected.url()).pathname).toBe('/commnet')
      }
    }
  } finally { await context.close() }
})

returningPlayer('Back discards an array editor draft and preserves the committed array and tab', async ({ page }) => {
  await page.goto('/')
  await openLegacyCommnet(page)
  const planner = dialog(page)
  const antenna = planner.getByRole('combobox', { name: 'Relay antenna', exact: true })
  const array = page.getByRole('dialog', { name: 'Relay antenna array', exact: true, includeHidden: true })
  const count = array.getByRole('spinbutton', { name: 'Antenna count 1', exact: true })
  async function editArray() {
    await antenna.click()
    await page.getByRole('option', { name: 'Antenna array…', exact: true }).click()
    await expect(array).toBeVisible()
  }

  await editArray()
  await count.fill('4')
  await array.getByRole('button', { name: 'Apply', exact: true }).click()
  await expect(antenna).toHaveText('Array (4)')
  await editArray()
  await count.fill('7')
  await array.getByRole('combobox', { name: 'Antenna 1', exact: true }).click()
  const menu = page.getByRole('listbox', { name: 'Antenna 1', exact: true, includeHidden: true })
  await expect(menu).toBeVisible()
  await page.goBack()
  await expect(page).toHaveURL(/\/$/)
  await expect(menu).toBeHidden()
  await expect(page.getByRole('listbox', { includeHidden: true })).toHaveCount(0)
  await expect(array).toBeHidden()
  await expect(planner).toBeHidden()
  await expect(page.getByRole('main', { name: 'Interactive Delta-V map' })).toBeVisible()
  await expect(launcher(page)).toBeFocused()

  await page.goForward()
  await expect(planner.getByRole('tab', { name: 'Network', selected: true })).toBeVisible()
  await expect(antenna).toHaveText('Array (4)')
  await expect(array).toBeHidden()
  await editArray()
  await expect(count).toHaveValue('4')
})

test('preserves antenna assignments and range when swapping slots or reversing the link', async ({ page }) => {
  await page.goto('/commnet')
  const planner = dialog(page)
  await planner.getByRole('tab', { name: 'Signals', exact: true }).click()
  const transmitter = planner.getByRole('combobox', { name: 'Transmitter body', exact: true })
  const receiver = planner.getByRole('combobox', { name: 'Receiver body', exact: true })
  const kerbin = planner.getByRole('combobox', { name: 'Kerbin antenna', exact: true })
  const duna = planner.getByRole('combobox', { name: 'Duna antenna', exact: true })
  const slotA = planner.locator('[data-signal-body="a"]').getByRole('combobox')
  const range = planner.getByTestId('signal-range')
  const direction = linkDirectionControl(page)

  await kerbin.click()
  await page.getByRole('option', { name: 'RA-15', exact: true }).click()
  await expect(transmitter).toHaveText('Kerbin')
  await expect(receiver).toHaveText('Duna')
  await expect(slotA).toHaveText('Kerbin')
  await expect(direction).toBeVisible()
  const legacy = await swapEndpoints(page).isVisible()
  const receiverSlot = planner.getByRole('combobox', { name: 'Signal receiver', exact: true })
  if (legacy) await expect(receiverSlot).toHaveText('B · Duna')

  await direction.click()
  if (legacy) {
    // Swapping exchanges storage slots and preserves the transmitter and receiver.
    await expect(slotA).toHaveText('Duna')
    await expect(transmitter).toHaveText('Kerbin')
    await expect(receiver).toHaveText('Duna')
    await expect(receiverSlot).toHaveText('A · Duna')
  } else {
    // Reversing exchanges the communication roles and keeps the configured slots.
    await expect(slotA).toHaveText('Kerbin')
    await expect(transmitter).toHaveText('Duna')
    await expect(receiver).toHaveText('Kerbin')
  }
  await expect(kerbin).toHaveText('RA-15')
  await expect(duna).toHaveText('RA-100')
  await expect(range).toHaveText('38.73 Gm')

  await direction.click()
  await expect(slotA).toHaveText('Kerbin')
  await expect(transmitter).toHaveText('Kerbin')
  await expect(receiver).toHaveText('Duna')
  await expect(kerbin).toHaveText('RA-15')
  await expect(duna).toHaveText('RA-100')
  await expect(range).toHaveText('38.73 Gm')
})

returningPlayer('Back dismisses open selectors, custom antenna editors, and tooltips in the retained planner', async ({ page, hasTouch }) => {
  await page.goto('/')
  await openLegacyCommnet(page)
  const planner = dialog(page)
  await planner.getByRole('tab', { name: 'Signals', exact: true }).click()
  const antenna = planner.getByRole('combobox', { name: 'Kerbin antenna', exact: true })
  const menu = page.getByRole('listbox', { includeHidden: true })
  const editor = page.getByRole('dialog', { name: 'Custom antenna · Kerbin', exact: true, includeHidden: true })

  await antenna.click()
  await expect(menu).toBeVisible()
  await page.goBack()
  await expect(menu).toBeHidden()
  await expect(page.getByRole('main', { name: 'Interactive Delta-V map' })).toBeVisible()
  await page.goForward()
  await expect(planner.getByRole('tab', { name: 'Signals', selected: true })).toBeVisible()
  await expect(menu).toBeHidden()

  await antenna.click()
  await page.getByRole('option', { name: 'Custom antenna…', exact: true }).click()
  await expect(editor).toBeVisible()
  await page.goBack()
  await expect(editor).toBeHidden()
  await page.goForward()
  await expect(antenna).toHaveText('RA-100')
  await expect(editor).toBeHidden()

  if (!hasTouch) {
    const direction = linkDirectionControl(page)
    await expect(direction).toBeVisible()
    const tooltip = page.getByRole('tooltip').filter({ hasText: await swapEndpoints(page).isVisible() ? 'Swap bodies and antennas' : 'Reverse transmission' })
    await direction.hover()
    await expect(tooltip).toBeVisible()
    await page.goBack()
    await expect(tooltip).toBeHidden()
    await page.mouse.move(0, 0)
    await page.goForward()
    await expect(planner).toBeVisible()
    await expect(tooltip).toBeHidden()
  }
})

returningPlayer('Forward closes Link allowances before restoring the planner', async ({ page }) => {
  await page.goto('/')
  const manager = page.getByRole('dialog', { name: 'Planet packs', exact: true })
  await managePlanetPacks(page)
  await manager.getByRole('tab', { name: 'Add-ons', exact: true }).click()
  await manager.getByRole('button', { name: 'Use Stock + Kcalbeloh', exact: true }).click()
  await confirmPackSwitch(page)
  await openLegacyCommnet(page)
  await expect(dialog(page)).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(launcher(page)).toBeVisible()
  await managePlanetPacks(page)
  await manager.getByRole('button', { name: 'Link allowances', exact: true }).click()
  const allowances = page.getByRole('dialog', { name: 'Link allowances', exact: true, includeHidden: true })
  await expect(allowances).toBeVisible()
  await page.goForward()
  await expect(page.getByRole('dialog')).toHaveCount(1)
  await expect(allowances).toBeHidden()
  await page.keyboard.press('Tab')
  await expect(dialog(page).locator(':focus')).toHaveCount(1)
  await dialog(page).getByRole('button', { name: 'Close relay planner', exact: true }).click()
  await expect(page.getByRole('main', { name: 'Interactive Delta-V map' })).toBeVisible()
})

returningPlayer('Forward closes the map view menu without changing the map view', async ({ page }) => {
  await page.goto('/')
  await managePlanetPacks(page)
  const manager = page.getByRole('dialog', { name: 'Planet packs', exact: true })
  await manager.getByRole('tab', { name: 'Add-ons', exact: true }).click()
  await manager.getByRole('button', { name: 'Use Stock + Kcalbeloh', exact: true }).click()
  await confirmPackSwitch(page)
  await openLegacyCommnet(page)
  await page.goBack()
  const view = page.getByRole('combobox', { name: 'Map view', exact: true })
  const selectedView = await view.innerText()
  await view.click()
  const menu = page.getByRole('listbox', { includeHidden: true })
  await expect(menu).toBeVisible()
  await page.goForward()
  await expect(menu).toBeHidden()
  await expect(dialog(page)).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(view).toHaveText(selectedView)
  await expect(menu).toBeHidden()
})

returningPlayer('rapid repeated launch and close keep a single in-app history entry', async ({ page }) => {
  await page.goto('/')
  const originalLength = await page.evaluate(() => history.length)
  for (let iteration = 0; iteration < 3; iteration++) {
    await openAbout(page)
    await legacyCommnetLink(page).evaluate(element => { element.click(); element.click() })
    await expect(page).toHaveURL(/\/commnet$/)
    await dialog(page).getByRole('button', { name: 'Close relay planner', exact: true }).evaluate(element => { element.click(); element.click() })
    await expect(page).toHaveURL(/\/$/)
    await expect(launcher(page)).toBeFocused()
    expect(await page.evaluate(() => history.length)).toBe(originalLength + 1)
  }
  await page.goForward()
  await expect(dialog(page)).toBeVisible()
})

test('Signals help opens its topics independently with the keyboard', async ({ page }) => {
  await page.goto('/commnet')
  const planner = dialog(page)
  await planner.getByRole('tab', { name: 'Signals', exact: true }).click()
  const summary = planner.locator('summary', { hasText: 'Signal assumptions and sources' })
  await summary.press('Enter')
  await expect(summary).toBeFocused()
  const outer = summary.locator('..')
  await expect(outer.getByRole('link', { name: 'Relay guide', exact: true })).toHaveCount(0)
  const topics = outer.locator('details')
  await expect(topics).toHaveCount(5)
  await expect(outer.locator('details[open]')).toHaveCount(0)
  const geometry = outer.getByText('Orbital geometry and sampling', { exact: true })
  const commnet = outer.getByText('CommNet signal calculations', { exact: true })
  await page.keyboard.press('Tab')
  await expect(geometry).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(outer.getByText(/^Actual orbits use pinned Keplerian elements/)).toBeVisible()
  await page.keyboard.press('Tab')
  await expect(commnet).toBeFocused()
  await page.keyboard.press('Space')
  await expect(outer.getByText(/^Maximum range equals/)).toBeVisible()
  await expect(outer.locator('details[open]')).toHaveCount(2)
  await geometry.press('Space')
  await expect(outer.getByText(/^Actual orbits use pinned Keplerian elements/)).toBeHidden()
  await expect(outer.getByText(/^Maximum range equals/)).toBeVisible()
  await expect(outer.locator('details[open]')).toHaveCount(1)
  await expect(page).toHaveURL(/\/commnet$/)
})
