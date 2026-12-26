import { chromium, expect } from '@playwright/test'
import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'

const url = process.env.REVIEW_URL || 'http://127.0.0.1:4248/signals'
const output = process.env.REVIEW_OUTPUT || 'signals-production-captures'
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || undefined })
const evidence = { browser: browser.version(), viewports: [] }
const errors = []
const button = (page, name) => page.getByRole('button', { name, exact: true })
const map = page => page.getByTestId('signal-orbit-map')
const dateTab = (page, name) => page.getByRole('tab', { name, exact: true })
const time = page => page.getByTestId('signal-inspection')

async function open(width, height, touch = false) {
  const page = await browser.newPage({ viewport: { width, height }, hasTouch: touch, reducedMotion: 'reduce' })
  page.on('pageerror', error => errors.push(error.message))
  await page.goto(url)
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


const analysis = page => page.getByRole('region', { name: 'Signal analysis', exact: true })
const top = page => analysis(page).evaluate(node => { node.scrollTop = 0 })
const graph = page => page.getByTestId('signals-strength-chart')
const possible = page => page.getByTestId('orbital-envelope-chart')
const directIds = ['signal-link-status', 'signal-distance', 'signal-strength']
const size = locator => locator.evaluate(el => ({ width: el.clientWidth, height: el.clientHeight }))

async function enterUT(page, value) {
  await dateTab(page, 'Enter date').click()
  await page.getByRole('textbox', { name: 'Universal time', exact: true }).fill(value)
  await button(page, 'Apply date').click()
  await expect(time(page)).toHaveAttribute('data-parameter', value)
}

try {
  await mkdir(output, { recursive: true })
  const stock = await open(1440, 900)
  evidence.stockAtUT0 = await metrics(stock, directIds)
  await expect(graph(stock)).toBeVisible()
  await shot(stock, 'final-timeline-1440')
  await dateTab(stock, 'Enter date').click()
  await top(stock)
  await shot(stock, 'final-enter-date-1440')
  await dateTab(stock, 'Timeline').click()
  await graph(stock).scrollIntoViewIfNeeded()
  evidence.desktopTimePlot = await size(graph(stock))
  await shot(stock, 'final-time-plot-1440')
  await button(stock, 'Possible signal range').click()
  await possible(stock).scrollIntoViewIfNeeded()
  evidence.desktopPossiblePlot = await size(possible(stock))
  await shot(stock, 'final-possible-plot-1440')
  await button(stock, 'Signal over time').click()
  await button(stock, 'Advanced').click()
  await choose(stock, 'Signal geometry', 'Circular reference orbits')
  await choose(stock, 'Time window', 'Two outer orbital periods')
  await button(stock, 'Inspect sampled blockage').click()
  await button(stock, 'Fit communication path').click()
  await top(stock)
  evidence.blocked = await metrics(stock, directIds)
  await expect(stock.getByTestId('signal-strength')).toHaveText('0%')
  await shot(stock, 'final-blocked-1440')
  await stock.close()

  const chain = await open(1440, 900)
  await choose(chain, 'Receiver body', 'Jool')
  await choose(chain, 'Kerbin antenna', 'DSN level 3')
  await button(chain, 'Add relay').click()
  await enterUT(chain, '7200')
  await dateTab(chain, 'Timeline').click()
  await button(chain, 'Fit communication path').click()
  await top(chain)
  await expect(chain.getByTestId('signal-direction')).toHaveText('Relay connection · Jool → Duna → Kerbin')
  evidence.relay = await metrics(chain, ['signal-direction', 'signal-simulated-route'])
  await shot(chain, 'final-relay-selected-1440')
  await chain.getByRole('combobox', { name: 'Time window' }).click()
  await shot(chain, 'final-outer-window-1440')
  await chain.keyboard.press('Escape')

  await choose(chain, 'Transmitter body', 'Dres')
  await button(chain, 'Add relay').click()
  await choose(chain, 'Relay 2 body', 'Eve')
  await button(chain, 'Add relay').click()
  await choose(chain, 'Relay 3 body', 'Moho')
  await button(chain, 'Edit relay 3').click()
  await expect(chain.getByTestId('signal-path-simulation')).toHaveAttribute('data-selected-path', 'direct')
  await top(chain)
  await chain.getByRole('region', { name: 'Signal setup' }).evaluate(node => { node.scrollTop = 0 })
  evidence.directWithRelays = await metrics(chain, ['signal-direction', 'signal-simulated-route'])
  await shot(chain, 'final-collapsed-relays-1440')
  await button(chain, 'Edit relay 2').click()
  await chain.getByTestId('signal-relay-node').nth(1).scrollIntoViewIfNeeded()
  await shot(chain, 'final-expanded-relay-1440')
  await chain.close()

  const wide = await open(2560, 1440)
  await system(wide, 'RSS', 'Real Solar System')
  await choose(wide, 'Receiver body', 'Mars')
  await enterUT(wide, '36678896.125')
  await dateTab(wide, 'Timeline').click()
  await button(wide, 'Fit communication path').click()
  await top(wide)
  evidence.rss = await metrics(wide, directIds)
  evidence.wideMap = await size(map(wide))
  evidence.wideTimePlot = await size(graph(wide))
  await shot(wide, 'final-wide-rss-2560')
  await button(wide, 'Possible signal range').click()
  await possible(wide).scrollIntoViewIfNeeded()
  evidence.widePossiblePlot = await size(possible(wide))
  await wide.close()

  const outer = await open(1024, 768)
  await system(outer, 'OPM', 'Outer Planets Mod')
  await choose(outer, 'Receiver body', 'Sarnus')
  await choose(outer, 'Sarnus antenna', 'HG-5')
  await button(outer, 'System').click()
  await expect(outer.getByTestId('signal-link-status')).toContainText('Out of antenna range')
  evidence.opm = await metrics(outer, directIds)
  await top(outer)
  await shot(outer, 'final-opm-1024')
  await outer.close()

  const phone = await open(390, 844, true)
  await shot(phone, 'final-mobile-analysis-390')
  await dateTab(phone, 'Enter date').click()
  await shot(phone, 'final-mobile-enter-date-390')
  await view(phone, 'Setup')
  await shot(phone, 'final-mobile-setup-390')
  await view(phone, 'Results')
  await shot(phone, 'final-mobile-results-390')
  await view(phone, 'Analysis')
  await phone.setViewportSize({ width: 667, height: 375 })
  await top(phone)
  await shot(phone, 'final-landscape-667')
  await phone.close()
  expect(errors).toEqual([])
  await writeFile(join(output, 'final-refinement-observations.json'), JSON.stringify(evidence, null, 2) + '\n')
} finally {
  await browser.close()
}
