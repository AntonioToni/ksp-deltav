import { chromium, expect } from '@playwright/test'
import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'

const url = process.env.REVIEW_URL || 'http://127.0.0.1:4248/signals'
const baseline = process.env.BASELINE_URL
const output = process.env.REVIEW_OUTPUT || 'signals-production-captures'
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || undefined })
const evidence = { browser: browser.version(), viewports: [] }
const errors = []
const button = (page, name) => page.getByRole('button', { name, exact: true })
const map = page => page.getByTestId('signal-orbit-map')
const precise = page => page.getByTestId('signal-simulation').locator('summary').first()

async function open(width, height, touch = false, target = url) {
  const page = await browser.newPage({ viewport: { width, height }, hasTouch: touch, reducedMotion: 'reduce' })
  page.on('pageerror', error => errors.push(error.message))
  await page.goto(target)
  await expect(page.getByTestId('interplanetary-planner')).toBeVisible()
  return page
}

async function view(page, name) {
  const views = page.getByRole('group', { name: 'Signals views', exact: true })
  if (await views.isVisible()) await button(views, name).click()
}

async function choose(page, field, option) {
  await page.getByRole('combobox', { name: field, exact: true }).click()
  await page.getByRole('option', { name: option, exact: true }).click()
}

async function system(page, id, label) {
  const selector = button(page, 'Planetary system, planet packs & add-ons')
  await selector.click()
  await page.locator('[role="menuitemradio"][data-base-system="' + id + '"]').click()
  const confirmation = page.getByRole('alertdialog', { name: /^Switch to / })
  await expect(confirmation.or(selector).first()).toBeVisible()
  if (await confirmation.isVisible()) await button(confirmation, 'Switch system').click()
  await expect(selector).toHaveAccessibleDescription(label)
}

async function metrics(page, tests) {
  return Object.fromEntries(await Promise.all(tests.map(async id => {
    const locator = page.getByTestId(id)
    await expect(locator).toBeVisible()
    return [id, (await locator.innerText()).replace(/\s+/g, ' ')]
  })))
}

async function inspectLayout(page) {
  const size = page.viewportSize()
  expect(await page.evaluate(() => [document.documentElement.scrollWidth, document.documentElement.scrollHeight])).toEqual([size.width, size.height])
  for (const region of await page.getByRole('region', { name: /^Signal (analysis|setup|results)$/ }).all()) {
    if (await region.isVisible()) expect(await region.evaluate(element => element.scrollWidth - element.clientWidth)).toBeLessThanOrEqual(1)
  }
  const key = size.width + ' × ' + size.height
  if (!evidence.viewports.includes(key)) evidence.viewports.push(key)
}

async function shot(page, name) {
  await page.evaluate(async () => { if (document.activeElement instanceof HTMLElement) document.activeElement.blur(); await document.fonts.ready })
  await page.mouse.move(1, 1)
  await inspectLayout(page)
  await page.screenshot({ path: join(output, name + '.png'), animations: 'disabled' })
}

try {
  await mkdir(output, { recursive: true })
  const values = ['signal-link-status', 'signal-distance', 'signal-strength']
  const direct = await open(1440, 900)
  evidence.stock = await metrics(direct, values)
  await expect(map(direct)).toBeInViewport({ ratio: .9 })
  await expect(direct.getByTestId('signals-strength-chart')).toBeVisible()
  await shot(direct, 'production-direct-1440')
  await button(direct, 'Advanced').click()
  await choose(direct, 'Signal geometry', 'Circular reference orbits')
  await precise(direct).press('Enter')
  await button(direct, 'Inspect sampled blockage').click()
  await button(direct, 'Fit communication path').click()
  await direct.getByRole('region', { name: 'Signal analysis' }).evaluate(node => { node.scrollTop = 0 })
  evidence.blocked = await metrics(direct, values)
  await shot(direct, 'production-blocked-1440')
  await direct.close()

  if (baseline) {
    const before = await open(1440, 900, false, baseline)
    await button(before, 'Advanced').click()
    await precise(before).press('Enter')
    expect(await metrics(before, values)).toEqual(evidence.stock)
    evidence.stockMatchedBaseline = true
    await before.close()
  }

  const path = await open(1280, 720)
  await choose(path, 'Receiver body', 'Dres')
  await choose(path, 'Radio setup', 'Kerbalism + CommNet')
  await choose(path, 'Kerbin antenna', 'DSN level 3')
  await button(path, 'Add relay').click()
  await button(path, 'Add relay').click()
  await choose(path, 'Relay 2 body', 'Eve')
  evidence.bestPath = await metrics(path, ['signal-simulated-route'])
  await button(path, 'Forced relay path').click()
  await button(path, 'Select relay 2').click()
  await button(path, 'Fit communication path').click()
  evidence.forcedPath = await metrics(path, ['signal-simulated-route'])
  await expect(path.getByTestId('signal-route-min')).toBeVisible()
  await shot(path, 'production-chain-1280')
  await path.close()

  const kerbalismValues = [...values, 'signal-transmission-efficiency', 'signal-science-rate']
  const radio = await open(1920, 1080)
  await choose(radio, 'Radio setup', 'Kerbalism + CommNet')
  await choose(radio, 'Kerbin antenna', 'DSN level 3')
  evidence.kerbalism = await metrics(radio, kerbalismValues)
  await shot(radio, 'production-kerbalism-1920')
  await radio.close()
  if (baseline) {
    const before = await open(1920, 1080, false, baseline)
    await choose(before, 'Radio setup', 'Kerbalism + CommNet')
    await choose(before, 'Kerbin antenna', 'DSN level 3')
    await button(before, 'Advanced').click()
    await precise(before).press('Enter')
    expect(await metrics(before, kerbalismValues)).toEqual(evidence.kerbalism)
    evidence.kerbalismMatchedBaseline = true
    await before.close()
  }

  const wide = await open(2560, 1440)
  await system(wide, 'RSS', 'Real Solar System')
  await choose(wide, 'Receiver body', 'Mars')
  await wide.getByRole('group', { name: 'Inspection mode' }).getByRole('button', { name: 'In-game date' }).click()
  await precise(wide).press('Enter')
  await wide.getByLabel('Universal time', { exact: true }).fill('36678896.125')
  evidence.rss = await metrics(wide, values)
  await button(wide, 'Fit communication path').click()
  await wide.getByRole('region', { name: 'Signal analysis' }).evaluate(node => { node.scrollTop = 0 })
  evidence.wideMap = await map(wide).evaluate(element => ({ width: element.clientWidth, height: element.clientHeight }))
  await shot(wide, 'production-rss-2560')
  await wide.getByLabel('Universal time', { exact: true }).scrollIntoViewIfNeeded()
  await shot(wide, 'production-rss-precision-2560')
  await wide.close()

  const outer = await open(1024, 768)
  await system(outer, 'OPM', 'Outer Planets Mod')
  await choose(outer, 'Receiver body', 'Sarnus')
  await choose(outer, 'Sarnus antenna', 'HG-5')
  await button(outer, 'System').click()
  await expect(outer.getByTestId('signal-link-status')).toContainText('Out of antenna range')
  evidence.opm = await metrics(outer, ['signal-link-status', 'signal-distance', 'envelope-best-signal'])
  await shot(outer, 'production-opm-system-1024')
  await outer.close()

  const phone = await open(390, 844, true)
  await shot(phone, 'production-mobile-analysis-390')
  await view(phone, 'Setup')
  await button(phone, 'Add relay').click()
  await shot(phone, 'production-mobile-setup-390')
  await view(phone, 'Results')
  await expect(phone.getByTestId('signal-route-min')).toBeVisible()
  await shot(phone, 'production-mobile-results-390')
  await view(phone, 'Analysis')
  for (const [width, height] of [[320, 568], [768, 1024], [430, 932], [667, 375]]) {
    await phone.setViewportSize({ width, height })
    await inspectLayout(phone)
  }
  await expect(map(phone)).toBeInViewport({ ratio: .85 })
  await shot(phone, 'production-landscape-667')
  await phone.close()
  expect(errors).toEqual([])
  await writeFile(join(output, 'production-observations.json'), JSON.stringify(evidence, null, 2) + '\n')
} finally {
  await browser.close()
}
