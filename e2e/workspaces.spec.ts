import { showSignalsView } from './helpers/signalsWorkspace'
import { showNetworkView } from './helpers/networkWorkspace'
import { readFileSync } from 'node:fs'
import { test, expect, type Page } from '@playwright/test'
import { test as returningPlayer } from './fixtures/returningPlayer'
import { routes, routeIds, workspaces, type Route } from '../src/build/plannerRoutes'
import { accessWorkingRecord as working } from './fixtures/workingRecords'

const nav = (page: Page) => page.getByRole('navigation', { name: 'Workspaces' })
const link = (page: Page, id: Route) => nav(page).getByRole('link', { name: routes[id].label, exact: true })
const { gz } = JSON.parse(readFileSync('src/planning/fixtures/v1.3.0.json', 'utf8')) as { gz: string }
function content(page: Page, id: Route) {
  switch (id) {
    case 'mission': return page.locator('[data-map-viewport]')
    case 'network': return page.getByRole('heading', { name: 'Relay geometry', exact: true })
    case 'signals': return page.getByTestId('interplanetary-planner')
    case 'timeline': return page.getByRole('heading', { name: 'Mission timeline' })
    case 'bodies': return page.getByRole('region', { name: 'Body library' })
    case 'commnet': return page.getByRole('dialog', { name: 'CommNet relay planner' })
  }
}

for (const id of routeIds) {
  const { path, entry, title, description, canonical } = routes[id]
  const visit = id === 'mission' ? returningPlayer : test
  visit(`loads and refreshes ${path} with production metadata and known aliases`, async ({ page, request }) => {
    await page.goto(path)
    await expect(content(page, id)).toBeVisible()
    await page.reload()
    await expect(content(page, id)).toBeVisible()
    await expect(page).toHaveTitle(title)
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', canonical)
    await expect(page.locator('meta[property="og:description"]')).toHaveAttribute('content', description)
    if (id !== 'commnet') await expect(link(page, id)).toHaveAttribute('aria-current', 'page')
    for (const alias of path === '/' ? ['/index.html'] : ['/' + entry, path + '/']) {
      const result = await request.get(alias + '?source=alias')
      await expect(result).toBeOK()
      expect(result.url()).toBe(new URL(path + '?source=alias', page.url()).href)
    }
  })

  test(`previews a frozen link on ${path} before mounting communication defaults`, async ({ page }) => {
    await page.goto(path + '?source=link' + gz)
    await expect(page.getByRole('dialog', { name: 'Shared plan' })).toBeVisible()
    expect(new URL(page.url()).pathname).toBe(path)
    expect(await working(page)).toBeUndefined()
    await page.getByRole('button', { name: 'Load plan', exact: true }).click()
    await expect(page).toHaveURL(/\/\?source=link$/)
    await expect(page.getByTestId('route-total')).toBeVisible()
    expect(Object.keys((await working(page))!.draft.inputs)).toEqual(['mission'])
  })
}

test('retains the document, shell, draft and unrelated URL state through keyboard and browser navigation', async ({ page }) => {
  await page.goto('/?campaign=A#notes')
  const header = await page.getByRole('banner').elementHandle()
  await expect(nav(page).getByRole('link')).toHaveCount(5)
  await page.locator('[data-node-id="stock:kerbin:surface"]').press('Enter')
  await expect.poll(async () => (await working(page))?.draft.inputs.mission.startId).toBe('stock:kerbin:surface')
  const before = await working(page)
  const length = await page.evaluate(() => history.length)
  for (const id of ['timeline', 'bodies', 'bodies'] as const) {
    await link(page, id).press('Enter')
    await expect(content(page, id)).toBeVisible()
    await expect(link(page, id)).toBeFocused()
    await expect(page).toHaveTitle(routes[id].title)
    await expect(page.locator('meta[property="og:url"]')).toHaveAttribute('content', routes[id].canonical)
    expect(new URL(page.url()).href).toBe(new URL(routes[id].path + '?campaign=A#notes', page.url()).href)
  }
  expect(await page.evaluate(() => history.length)).toBe(length + 2)
  await page.goBack()
  await expect(link(page, 'timeline')).toBeFocused()
  await page.goForward()
  await expect(link(page, 'bodies')).toHaveAttribute('aria-current', 'page')
  await link(page, 'mission').click()
  await expect(page.getByRole('button', { name: 'Choose origin' })).toContainText('Kerbin')
  expect(await header.evaluate(node => node === document.querySelector('header'))).toBe(true)
  for (const id of ['signals', 'network', 'mission'] as const) {
    await link(page, id).click()
    await expect(content(page, id)).toBeVisible()
  }
  expect(await working(page)).toEqual(before)
})

test('modifier-click opens an independent tab without navigating the opener', async ({ page, context }) => {
  await page.goto('/timeline')
  const next = context.waitForEvent('page')
  await link(page, 'bodies').click({ modifiers: ['Control'] })
  const tab = await next
  await expect(content(tab, 'bodies')).toBeVisible()
  await expect(link(page, 'timeline')).toHaveAttribute('aria-current', 'page')
  await tab.close()
})

test('Signals opens without relay, shares radio, and preserves independent drafts', async ({ page }) => {
  await page.goto('/signals')
  await showSignalsView(page, 'Setup')
  const setup = page.getByRole('combobox', { name: 'Radio setup', exact: true })
  await setup.click()
  await page.getByRole('option', { name: 'Probes Before Crew + CommNet', exact: true }).click()
  await expect.poll(async () => (await working(page))?.draft.inputs.radio?.radioId).toBe('pbc')
  expect(Object.keys((await working(page))!.draft.inputs).sort()).toEqual(['mission', 'radio', 'signals'])
  await link(page, 'network').click()
  await showNetworkView(page, 'Setup')
  await expect(setup).toHaveText('Probes Before Crew + CommNet')
  await setup.click()
  await page.getByRole('option', { name: 'Stock CommNet', exact: true }).click()
  await page.getByLabel('Orbit altitude', { exact: true }).fill('')
  await link(page, 'signals').click()
  await showSignalsView(page, 'Setup')
  await expect(setup).toHaveText('Stock CommNet')
  await link(page, 'network').click()
  await showNetworkView(page, 'Setup')
  await expect(page.getByLabel('Orbit altitude', { exact: true })).toHaveValue('')
})

test('a Network edit is protected from a competing tab on Timeline', async ({ page, context }) => {
  await page.goto('/network-deployment')
  await showNetworkView(page, 'Setup')
  await page.getByLabel('Orbit altitude', { exact: true }).fill('876')
  await expect.poll(async () => Object.keys((await working(page))?.draft.inputs ?? {}).sort()).toEqual(['mission', 'radio', 'relay'])
  const second = await context.newPage()
  await second.goto('/timeline')
  await expect(content(second, 'timeline')).toBeVisible()
  await page.getByLabel('Orbit altitude', { exact: true }).fill('876.125')
  const load = second.getByRole('button', { name: 'Load saved plan' })
  await expect(load).toBeVisible()
  await link(second, 'bodies').click()
  await load.click()
  await link(second, 'network').click()
  await showNetworkView(second, 'Setup')
  await expect(second.getByLabel('Orbit altitude', { exact: true })).toHaveValue('876.125')
  await second.close()
})

for (const [width, height] of [
  [320, 568], [375, 812], [390, 844], [430, 932], [667, 375], [844, 390],
  [768, 1024], [1024, 768], [1280, 720], [1440, 900], [1920, 1080],
] as const) {
  returningPlayer(`workspace links and content fit ${width}×${height}`, async ({ page, hasTouch }) => {
    await page.setViewportSize({ width, height })
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.goto('/')
    const navigationTarget = link(page, 'mission')
    await expect(nav(page).getByRole('link')).toHaveCount(5)
    await expect(navigationTarget).toBeVisible()
    await page.evaluate(() => document.fonts.ready)
    const startX = (await navigationTarget.boundingBox())!.x
    for (const id of workspaces) {
      const target = link(page, id)
      await expect(target).toHaveAttribute('href', routes[id].path)
      expect((await target.boundingBox())!.width).toBeGreaterThanOrEqual(44)
      await expect(target).toBeInViewport({ ratio: 1 })
      expect((await target.boundingBox())!.height).toBeGreaterThanOrEqual(44)
      if (hasTouch) await target.tap()
      else await target.click()
      await expect(target).toHaveAttribute('aria-current', 'page')
      await expect(content(page, id)).toBeVisible()
      expect((await navigationTarget.boundingBox())!.x).toBeCloseTo(startX, 0)
      expect(await page.evaluate(() => [...document.querySelectorAll('html,header,nav,main,footer,[data-configuration],main .MuiDialogContent-root')]
        .every(el => el.scrollWidth <= el.clientWidth + 1))).toBe(true)
    }
  })
}
