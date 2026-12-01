import { expect, test, type Page } from '@playwright/test'

const canonical = 'https://ksp.antoniotoni.com/'
const launcher = (page: Page) => page.getByRole('button', { name: 'CommNet relay planner', exact: true })
const dialog = (page: Page) => page.getByRole('dialog', { name: 'CommNet relay planner', exact: true })

test('opens the existing relay dialog on the same document, preserving mission and relay state through history', async ({ page }) => {
  await page.goto('/')
  const originalTitle = await page.title()
  await expect(dialog(page)).toBeHidden()
  await expect(launcher(page)).toHaveAttribute('href', '/commnet')
  for (const id of ['stock:kerbin:surface', 'stock:mun:surface']) {
    const node = page.locator(`[data-node-id="${id}"]`)
    await node.focus()
    await node.press('Enter')
  }
  await expect(page.getByTestId('route-total')).toHaveText('5,120 m/s')
  await launcher(page).focus()
  await launcher(page).press('Space')
  await expect(page).toHaveURL(/\/commnet$/)
  await expect(dialog(page)).toBeVisible()
  await expect(page).toHaveTitle(/CommNet & Kerbalism Relay Planner/)
  await expect(page.locator('head link[rel="canonical"]')).toHaveAttribute('href', canonical + 'commnet')
  await dialog(page).getByRole('tab', { name: 'Signals', exact: true }).click()
  await page.goBack()
  await expect(page).toHaveURL(/\/$/)
  await expect(dialog(page)).toBeHidden()
  await expect(page).toHaveTitle(originalTitle)
  await expect(page.locator('head link[rel="canonical"]')).toHaveAttribute('href', canonical)
  await expect(page.getByTestId('route-total')).toHaveText('5,120 m/s')
  await page.goForward()
  await expect(page).toHaveURL(/\/commnet$/)
  await expect(dialog(page)).toBeVisible()
  await expect(dialog(page).getByRole('tab', { name: 'Signals', exact: true })).toHaveAttribute('aria-selected', 'true')
  await dialog(page).getByRole('button', { name: 'Close relay planner' }).click()
  await expect(page).toHaveURL(/\/$/)
  await expect(dialog(page)).toBeHidden()
  await expect(page.getByTestId('route-total')).toHaveText('5,120 m/s')
  await launcher(page).click()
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
  await page.reload()
  await expect(dialog(page)).toBeVisible()
  await dialog(page).getByRole('button', { name: 'Close relay planner' }).click()
  await expect(page).toHaveURL(/\/$/)
  await expect(dialog(page)).toBeHidden()
  await expect(launcher(page)).toBeVisible()
})

test('serves distinct initial HTML and preserves deployment indexing rules', async ({ browser, baseURL, request }, testInfo) => {
  const preview = Boolean(process.env.VITE_PREVIEW_PR_NUMBER?.trim())
  const response = await request.get('/commnet')
  await expect(response).toBeOK()
  const context = await browser.newContext({ javaScriptEnabled: false, baseURL })
  try {
    const page = await context.newPage()
    await page.goto('/commnet')
    await expect(page).toHaveTitle('KSP CommNet & Kerbalism Relay Planner – Antenna Calculator')
    await expect(page.locator('head link[rel="canonical"]')).toHaveCount(1)
    await expect(page.locator('head link[rel="canonical"]')).toHaveAttribute('href', canonical + 'commnet')
    await expect(page.locator('head meta[property="og:url"]')).toHaveAttribute('content', canonical + 'commnet')
    await expect(page.locator('head meta[name="description"]')).toHaveAttribute('content', /Kerbalism/)
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('KSP CommNet & Kerbalism Relay Planner')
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
