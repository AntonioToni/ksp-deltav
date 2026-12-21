import { chromium, expect } from '@playwright/test'
import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'

const url = process.env.REVIEW_URL || 'http://127.0.0.1:4240/signals'
const output = process.env.REVIEW_OUTPUT || 'signals-review-captures'
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || undefined })
const evidence = {}
const errors = []
const button = (page, name) => page.getByRole('button', { name, exact: true })
const field = (page, name) => page.getByLabel(name, { exact: true })
const graph = page => page.getByTestId('orbital-envelope-chart')
const views = page => page.getByRole('group', { name: 'Signals views' })
const hopGraph = page => page.getByTestId('signal-path-envelope-chart')

async function open(width, height, review = true, touch = false) {
  const page = await browser.newPage({ viewport: { width, height }, hasTouch: touch, reducedMotion: 'reduce' })
  page.on('pageerror', error => errors.push(error.message))
  await page.goto(url + (review ? '?review=signals-graph' : ''))
  if (review) await expect(page.locator('[data-signals-review]')).toBeVisible()
  else await expect(page.getByRole('combobox', { name: 'Radio setup', exact: true })).toBeVisible()
  return page
}

async function view(page, name, touch = false) {
  if (await views(page).isVisible()) {
    const control = button(views(page), name)
    await (touch ? control.tap() : control.click())
    await expect(control).toHaveAttribute('aria-pressed', 'true')
  }
}

async function choose(page, fieldName, option) {
  await page.getByRole('combobox', { name: fieldName, exact: true }).click()
  await page.getByRole('option', { name: option, exact: true }).click()
}

async function shot(page, name) {
  await page.evaluate(async () => { document.activeElement?.blur(); await document.fonts.ready })
  await page.mouse.move(1, 1)
  const size = page.viewportSize()
  expect(await page.evaluate(() => [document.documentElement.scrollWidth, document.documentElement.scrollHeight])).toEqual([size.width, size.height])
  for (const panel of await page.getByRole('region', { name: /^Signal (analysis|setup|results)$/ }).all()) {
    if (await panel.isVisible()) expect(await panel.evaluate(el => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1)
  }
  await page.screenshot({ path: join(output, name + '.png'), animations: 'disabled' })
}

async function values(page, ids) {
  return Object.fromEntries(await Promise.all(ids.map(async id => {
    const element = page.getByTestId(id)
    await expect(element).toBeVisible()
    return [id, (await element.innerText()).replace(/\s+/g, ' ')]
  })))
}

async function configureManual(page, distance) {
  await view(page, 'Setup')
  await button(page, 'Advanced').click()
  await choose(page, 'Signal geometry', 'Manual link distance')
  await field(page, 'Link distance').fill(distance)
}

async function route(page) {
  await choose(page, 'Receiver body', 'Dres')
  await choose(page, 'Radio setup', 'Kerbalism + CommNet')
  await choose(page, 'Kerbin antenna', 'DSN level 3')
  await button(page, 'Add relay').click()
  await button(page, 'Add relay').click()
  await choose(page, 'Relay 2 body', 'Eve')
}

async function simulation(page, review) {
  if (review) {
    await view(page, 'Analysis')
    await button(page, 'Inspect specific positions').click()
  } else {
    await button(page, 'Advanced').click()
    await page.getByTestId('signal-simulation').locator(':scope > summary').click()
  }
}

try {
  await mkdir(output, { recursive: true })
  const baseline = await open(1440, 900, false)
  await choose(baseline, 'Receiver body', 'Duna')
  const stockIds = ['envelope-best-signal', 'envelope-worst-signal', 'signal-range', 'envelope-alignment-distance']
  evidence.stock = await values(baseline, stockIds)
  await expect(baseline.locator('[data-signals-review]')).toHaveCount(0)
  await shot(baseline, 'before-1440')
  await configureManual(baseline, '25')
  const manualIds = ['signal-link-status', 'signal-distance', 'signal-strength']
  evidence.manual = await values(baseline, manualIds)
  await baseline.close()

  const desktop = await open(1440, 900)
  await choose(desktop, 'Receiver body', 'Duna')
  expect(await values(desktop, stockIds)).toEqual(evidence.stock)
  await shot(desktop, 'direct-1440')
  const slider = desktop.getByRole('slider', { name: 'Explore orbital alignment' })
  await slider.press('ArrowRight')
  await expect(slider).toHaveAttribute('aria-valuenow', '1')
  await desktop.close()

  const radioIds = ['signal-distance', 'signal-strength', 'signal-transmission-efficiency', 'signal-science-rate']
  for (const review of [false, true]) {
    const page = await open(1920, 1080, review)
    await choose(page, 'Receiver body', 'Duna')
    await choose(page, 'Radio setup', 'Kerbalism + CommNet')
    await choose(page, 'Kerbin antenna', 'DSN level 3')
    await simulation(page, review)
    await expect(page.getByTestId('signals-strength-chart')).toBeVisible()
    const result = await values(page, radioIds)
    expect(result['signal-science-rate']).toMatch(/B\/s$/)
    if (!review) evidence.kerbalismSelected = result
    else {
      expect(result).toEqual(evidence.kerbalismSelected)
      await page.getByTestId('signals-orbit-diagram').scrollIntoViewIfNeeded()
      await shot(page, 'kerbalism-1920')
    }
    await page.close()
  }

  for (const review of [false, true]) {
    const page = await open(1280, 720, review)
    await route(page)
    await expect(hopGraph(page)).toHaveAttribute('data-path-mode', 'best')
    const result = { best: await values(page, ['signal-route-min', 'signal-route-max']) }
    await button(page, 'Forced relay path').click()
    await expect(hopGraph(page)).toHaveAttribute('data-path-mode', 'forced')
    result.forced = await values(page, ['signal-route-min', 'signal-route-max'])
    if (!review) evidence.multiHop = result
    else {
      expect(result).toEqual(evidence.multiHop)
      await shot(page, 'forced-1280')
    }
    await page.close()
  }

  const rss = await open(2560, 1440)
  await button(rss, 'Planetary system, planet packs & add-ons').click()
  await rss.locator('[role="menuitemradio"][data-base-system="RSS"]').click()
  const confirm = rss.getByRole('alertdialog', { name: /^Switch to / })
  await expect(confirm.or(button(rss, 'Planetary system, planet packs & add-ons')).first()).toBeVisible()
  if (await confirm.isVisible()) await button(confirm, 'Switch system').click()
  await expect(button(rss, 'Planetary system, planet packs & add-ons')).toHaveAccessibleDescription('Real Solar System')
  await choose(rss, 'Receiver body', 'Mars')
  await simulation(rss, true)
  await button(rss, 'In-game date').click()
  await field(rss, 'Universal time').fill('36678896')
  await expect(field(rss, 'In-game year')).toHaveValue('1952')
  await expect(field(rss, 'In-game day')).toHaveValue('60')
  await expect(rss.getByTestId('signals-strength-chart')).toBeVisible()
  evidence.rss = await values(rss, ['signal-link-status', 'signal-distance'])
  await rss.getByTestId('signal-simulation').locator(':scope > summary').scrollIntoViewIfNeeded()
  await shot(rss, 'rss-date-2560')
  await rss.close()

  const tablet = await open(1024, 768)
  await choose(tablet, 'Receiver body', 'Duna')
  await choose(tablet, 'Duna antenna', 'HG-5')
  await simulation(tablet, true)
  await expect(tablet.getByTestId('signal-link-status')).toContainText('Out of antenna range')
  evidence.outOfRange = await values(tablet, ['signal-link-status', 'signal-strength'])
  await tablet.getByTestId('signal-simulation').locator(':scope > summary').scrollIntoViewIfNeeded()
  await shot(tablet, 'out-of-range-1024')
  await tablet.close()

  const opm = await open(768, 1024, true, true)
  await button(opm, 'Planetary system, planet packs & add-ons').click()
  await opm.locator('[role="menuitemradio"][data-base-system="OPM"]').click()
  await expect(button(opm, 'Planetary system, planet packs & add-ons')).toHaveAccessibleDescription('Outer Planets Mod')
  await view(opm, 'Setup', true)
  await choose(opm, 'Receiver body', 'Sarnus')
  await button(opm, 'Advanced').click()
  const orbitEdit = opm.locator('summary', { hasText: 'Orbital elements and overrides' })
  await orbitEdit.click()
  await choose(opm, 'Orbital data body', 'B · Sarnus')
  await field(opm, 'Eccentricity').fill('0.2')
  await choose(opm, 'Sarnus antenna', 'Custom antenna…')
  const antenna = opm.getByRole('dialog')
  const powerUnit = antenna.getByRole('combobox', { name: 'Power unit', exact: true })
  if ((await powerUnit.textContent()) !== 'm') await choose(opm, 'Power unit', 'm')
  await field(antenna, 'Effective antenna power').fill('100000000000')
  await button(antenna, 'Apply').click()
  await expect(field(opm, 'Eccentricity')).toHaveValue('0.2')
  await field(opm, 'Eccentricity').scrollIntoViewIfNeeded()
  await shot(opm, 'opm-advanced-768')
  await opm.close()

  const manual = await open(430, 932, true, true)
  await configureManual(manual, '25')
  await view(manual, 'Results', true)
  expect(await values(manual, manualIds)).toEqual(evidence.manual)
  await shot(manual, 'manual-430')
  await manual.close()

  const phone = await open(390, 844, true, true)
  await view(phone, 'Setup', true)
  await route(phone)
  await button(phone, 'Move relay 2 up').tap()
  await expect(phone.getByRole('combobox', { name: 'Relay 1 body' })).toHaveText('Eve')
  const setup = phone.getByRole('region', { name: 'Signal setup' })
  await setup.evaluate(el => { el.scrollTop = 190 })
  const offset = await setup.evaluate(el => el.scrollTop)
  expect(offset).toBeGreaterThan(0)
  await view(phone, 'Results', true)
  await expect(phone.getByTestId('signal-direction')).toContainText('Eve')
  await view(phone, 'Setup', true)
  await expect(setup).toBeFocused()
  await expect.poll(() => setup.evaluate(el => el.scrollTop)).toBe(offset)
  await shot(phone, 'relay-setup-390')
  await view(phone, 'Results', true)
  const inspectHop = phone.getByRole('button', { name: /Inspect .* → / }).first()
  if (!await inspectHop.isVisible()) await phone.locator('summary').filter({ hasText: 'Individual links' }).tap()
  await inspectHop.tap()
  await expect(button(views(phone), 'Analysis')).toHaveAttribute('aria-pressed', 'true')
  await expect(hopGraph(phone)).toHaveAttribute('data-scope', '0')
  await expect(phone.getByRole('region', { name: 'Signal analysis' })).toBeFocused()
  await button(phone, 'Back to overall').tap()
  await view(phone, 'Analysis', true)
  await phone.setViewportSize({ width: 667, height: 375 })
  await expect(hopGraph(phone)).toBeInViewport({ ratio: 0.98 })
  await shot(phone, 'analysis-landscape-667')
  await phone.close()

  const invalid = await open(320, 568, true, true)
  await configureManual(invalid, '')
  await view(invalid, 'Results', true)
  await expect(invalid.getByTestId('signal-strength')).toHaveCount(0)
  await expect(invalid.getByText('Enter a link distance from 0 to 10,000,000 Gm.')).toBeVisible()
  await expect(invalid.getByText('Check link setup', { exact: true })).toBeVisible()
  await shot(invalid, 'invalid-320')
  await view(invalid, 'Setup', true)
  const distanceInput = field(invalid, 'Link distance')
  await distanceInput.fill('25')
  await invalid.setViewportSize({ width: 320, height: 390 })
  await expect(distanceInput).toBeFocused()
  await expect(distanceInput).toBeInViewport({ ratio: 1 })
  await invalid.close()

  expect(errors).toEqual([])
  await writeFile(join(output, 'observations.json'), JSON.stringify({ browser: browser.version(), ...evidence }, null, 2) + '\n')
} finally {
  await browser.close()
}
