import { chromium, expect } from '@playwright/test'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'

const url = process.env.REVIEW_URL || 'http://127.0.0.1:4173'
const output = process.env.REVIEW_OUTPUT || 'review-captures'
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM || undefined,
  args: ['--no-sandbox', '--disable-dev-shm-usage'],
})
const metrics = {}
const budgets = {}
const mobileMetrics = {}
const errors = []
const btn = (page, name) => page.getByRole('button', { name, exact: true })
const map = page => page.locator('[data-map-viewport]')
const svg = page => page.locator('[data-map-mode]')
const setup = page => page.locator('[data-configuration]')
const results = page => page.locator('[data-results]')
const total = page => page.getByTestId('route-total')
const manager = page => page.getByRole('dialog', { name: 'Planet packs' })
const systemMenu = page => btn(page, 'Planetary system, planet packs & add-ons')
const simple = ['stock:kerbin:surface', 'stock:mun:surface']
const repeated = ['stock:kerbin:surface', 'stock:duna:surface']
const opm = ['stock:kerbin:surface', 'opm:tekto:surface']

async function start(width, height, variant = 'a', touch = false) {
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1, reducedMotion: 'reduce', hasTouch: touch })
  page.setDefaultTimeout(7500)
  page.on('pageerror', error => errors.push(error.message))
  const origin = variant ? url : process.env.REVIEW_BASELINE_URL || url
  await page.goto(origin + (variant ? '/?mission-review=' + variant : '/'))
  await expect(map(page)).toBeVisible()
  return page
}

async function shot(page, name) {
  await page.evaluate(async () => {
    document.activeElement?.blur()
    await document.fonts.ready
  })
  await page.mouse.move(2, 2)
  const frame = page.viewportSize()
  expect(await page.evaluate(() => [document.documentElement.scrollWidth, document.documentElement.scrollHeight]))
    .toEqual([frame.width, frame.height])
  if (frame.width <= 1024 || frame.height <= 500) {
    mobileMetrics[name] = await layout(page)
  }
  await page.screenshot({ path: path.join(output, name + '.png'), animations: 'disabled' })
}

async function layout(page) {
  return page.evaluate(() => {
    const rect = selector => {
      const element = document.querySelector(selector)
      const { width, height } = element.getBoundingClientRect()
      return { w: Math.round(width), h: Math.round(height), scroll: element.scrollHeight - element.clientHeight }
    }
    const svg = document.querySelector('[data-map-mode]')
    const matrix = svg.getScreenCTM()
    return {
      map: rect('[data-map-viewport]'),
      results: rect('[data-results]'),
      itineraryScroll: rect('[data-results] > :last-child').scroll,
      controls: rect('[data-configuration]'),
      mode: svg.getAttribute('data-map-mode'),
      scale: matrix ? +matrix.a.toFixed(3) : null,
    }
  })
}

async function fit(page) {
  await btn(page, 'Fit map to view').click()
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))))
}

async function openResults(page) {
  await btn(page, 'Show breakdown').click()
  await expect(results(page)).toBeVisible()
}

async function checkCamera(page) {
  const view = () => svg(page).getAttribute('viewBox')
  const fitted = await view()
  await btn(page, 'Zoom in').click()
  await expect.poll(view).not.toBe(fitted)
  const zoomed = await view()
  const frame = await map(page).boundingBox()
  await page.mouse.move(frame.x + frame.width * .55, frame.y + frame.height * .45)
  await page.mouse.down()
  await page.mouse.move(frame.x + frame.width * .55 - 65, frame.y + frame.height * .45 + 24, { steps: 6 })
  await expect(map(page)).toHaveAttribute('data-map-dragging', 'true')
  await page.mouse.up()
  await expect.poll(view).not.toBe(zoomed)
  await fit(page)
  await expect.poll(view).toBe(fitted)
}

async function chooseView(page, label) {
  await page.getByRole('combobox', { name: 'Map view', exact: true }).click()
  await page.getByRole('option', { name: label, exact: true }).click()
}

async function plan(page, ids, mode = 'One way') {
  for (const id of ids) await page.locator(`[data-node-id="${id}"]`).press('Enter')
  await btn(page, mode).click()
}

async function addStops(page, labels) {
  await btn(page, 'Stops (0)').click()
  const dialog = page.getByRole('dialog', { name: 'Mission stops' })
  for (const label of labels) {
    await dialog.getByRole('combobox', { name: 'Choose a stop' }).fill(label)
    await page.getByRole('option', { name: label, exact: true }).click()
    await btn(page, 'Add stop').click()
  }
  await btn(page, 'Done').click()
}

async function reserve(page, steps) {
  const slider = page.getByRole('slider', { name: 'Delta-V reserve', exact: true })
  await slider.press('Home')
  for (let step = 0; step < steps; step++) await slider.press('ArrowRight')
  await expect(slider).toHaveAttribute('aria-valuenow', String(steps * 5))
}

async function confirmSwitch(page) {
  const confirmation = page.getByRole('alertdialog', { name: /^Switch to / })
  if (await confirmation.isVisible()) await btn(page, 'Switch system').click()
}

async function system(page, name) {
  await systemMenu(page).click()
  await page.locator(`[role="menuitemradio"][data-base-system="${name}"]`).click()
  await confirmSwitch(page)
}

async function openManager(page) {
  await systemMenu(page).click()
  await page.getByRole('menuitem', { name: 'Manage planet packs' }).click()
}

async function enterKcalbeloh(page) {
  await openManager(page)
  await manager(page).getByRole('tab', { name: 'Add-ons' }).click()
  await btn(page, 'Use Stock + Kcalbeloh').click()
  await confirmSwitch(page)
  await chooseView(page, 'Kcalbeloh')
}

async function installCustom(page) {
  await openManager(page)
  await manager(page).getByRole('tab', { name: 'Custom packs' }).click()
  const [download] = await Promise.all([
    page.waitForEvent('download'), btn(page, 'Export current pack').click(),
  ])
  const pack = JSON.parse(await readFile(await download.path(), 'utf8'))
  Object.assign(pack, { id: 'pr08-stock-copy', name: 'Stock export (review pack)', shortName: 'Stock export' })
  await page.getByLabel('Import planet pack').setInputFiles({
    name: 'stock-review-pack.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(pack)),
  })
  await btn(page, 'Use Stock export (review pack)').click()
  await confirmSwitch(page)
  await expect(manager(page)).toBeHidden()
}

async function pair(width, height) {
  for (const variant of ['a', 'b']) {
    const page = await start(width, height, variant)
    await plan(page, simple, 'Round trip')
    await expect(total(page)).toHaveText('6,840 m/s')
    await fit(page)
    const closed = await layout(page)
    if (width === 1280) await shot(page, `desktop-${width}-${variant}-closed`)
    await openResults(page)
    await fit(page)
    await expect(results(page)).toContainText('5,120 m/s')
    await expect(results(page)).toContainText('1,720 m/s')
    await expect(results(page)).toContainText('Atmospheric reentry')
    metrics[`${width}×${height} ${variant.toUpperCase()}`] = { closed, open: await layout(page) }
    await shot(page, `desktop-${width}-${variant}`)
    await page.close()
  }
}

async function recordBudget(page, name, expected) {
  if (expected) await expect(total(page)).toHaveText(expected)
  const budget = await total(page).innerText()
  if (name in budgets && budgets[name] !== budget) throw new Error(`${name} budget changed: ${budgets[name]} vs ${budget}`)
  budgets[name] = budget
}

async function complex(width, height, variant) {
  const page = await start(width, height, variant)
  await plan(page, repeated, 'Round trip')
  await addStops(page, ['Mun surface', 'Minmus low orbit', 'Mun surface'])
  await reserve(page, 3)
  await expect(btn(page, 'Stops (3)')).toBeVisible()
  await expect(page.locator('[data-waypoint-indexes="1,3"]')).toHaveCount(1)
  await recordBudget(page, 'Stock repeated-stop round trip, 15% reserve')
  return page
}

async function captureRefinement() {
  const release = await start(1440, 900, null)
  await plan(release, simple, 'Round trip')
  await expect(total(release)).toHaveText('6,840 m/s')
  await shot(release, 'release-1440')
  await release.close()

  for (const [width, height] of [[1280, 720], [1440, 900], [1920, 1080]]) {
    const page = await start(width, height, 'refined')
    await plan(page, simple, 'Round trip')
    await expect(total(page)).toHaveText('6,840 m/s')
    await fit(page)
    const closed = await layout(page)
    if (width !== 1440) await shot(page, 'refined-' + width)
    await openResults(page)
    await fit(page)
    const open = await layout(page)
    metrics[width + '×' + height] = { closed, open }
    if (width === 1440) await shot(page, 'simple-dots')
    await page.close()
  }
  const short = await start(1440, 900, 'refined&markers=portraits')
  await plan(short, simple, 'Round trip')
  await openResults(short)
  await fit(short)
  await expect(results(short).locator('[data-checkpoint] img')).toHaveCount(3)
  await short.locator('[data-checkpoint] img').evaluateAll(images => Promise.all(images.map(image => image.decode())))
  await shot(short, 'simple-portraits')
  await short.close()

  for (const treatment of ['dots', 'portraits']) {
    const page = await complex(1440, 900, 'refined&markers=' + treatment)
    await openResults(page)
    await fit(page)
    await expect(results(page).locator('[data-checkpoint="stock:mun:surface"]').first()).toBeVisible()
    await shot(page, 'complex-' + treatment)
    const scroll = results(page).locator(':scope > :last-child')
    await scroll.evaluate(el => { el.scrollTop = 320 })
    const before = await scroll.evaluate(el => el.scrollTop)
    await btn(page, 'Landing & Capture').click()
    const editor = page.getByRole('dialog', { name: 'Landing & Capture' })
    await expect(editor).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(btn(page, 'Landing & Capture')).toBeFocused()
    expect(await scroll.evaluate(el => el.scrollTop)).toBe(before)
    await page.close()
  }

  const phone = await start(390, 844, 'refined&markers=portraits', true)
  await system(phone, 'OPM')
  await plan(phone, opm, 'Round trip')
  await addStops(phone, ['Mun surface', 'Minmus low orbit', 'Mun surface'])
  await reserve(phone, 3)
  await recordBudget(phone, 'OPM repeated-stop trip', '35,621 m/s')
  await shot(phone, 'mobile-setup')
  await openResults(phone)
  await expect(setup(phone)).toBeHidden()
  await shot(phone, 'mobile-itinerary')
  await btn(phone, 'Sources & assumptions').tap()
  const sources = phone.getByRole('dialog', { name: 'About these estimates' })
  await expect(sources).toBeVisible()
  await sources.getByRole('button', { name: 'Close', exact: true }).click()
  await expect(btn(phone, 'Sources & assumptions')).toBeFocused()
  await btn(phone, 'Close breakdown').tap()
  await expect(setup(phone)).toBeVisible()
  await phone.close()

  const narrow = await start(320, 568, 'refined', true)
  await enterKcalbeloh(narrow)
  await plan(narrow, ['kcalbeloh:kcalbeloh:reference', 'kcalbeloh:rouqea:orbit'])
  await expect(total(narrow)).toHaveCount(0)
  await expect(btn(narrow, 'Choose origin')).toContainText('Kcalbeloh 28.46 Gm reference orbit')
  await shot(narrow, 'mobile-narrow')
  await narrow.close()

  const landscape = await start(667, 375, 'refined&markers=portraits', true)
  await plan(landscape, simple, 'Round trip')
  await openResults(landscape)
  await shot(landscape, 'mobile-landscape')
  await landscape.close()
}

async function captureOriginalReview() {
  const baseline = await start(1440, 900, null)
  await plan(baseline, simple, 'Round trip')
  await expect(total(baseline)).toHaveText('6,840 m/s')
  await openResults(baseline)
  await fit(baseline)
  metrics['1440×900 PR 07 baseline'] = await layout(baseline)
  await shot(baseline, 'desktop-1440-existing')
  await baseline.close()

  for (const [width, height] of [[1280, 720], [1440, 900], [1920, 1080]]) await pair(width, height)

  for (const variant of ['a', 'b']) {
    const page = await complex(1440, 900, variant)
    await openResults(page)
    await fit(page)
    await expect(results(page).getByText('Mun surface', { exact: true })).toHaveCount(4)
    metrics[`1440×900 repeated ${variant.toUpperCase()}`] = await layout(page)
    await shot(page, `desktop-complex-${variant}`)
    await results(page).getByRole('button', { name: 'Return', exact: true }).click()
    await expect(results(page).getByRole('heading', { name: 'Return', exact: true })).toBeFocused()
    await btn(page, 'Close breakdown').press('Escape')
    await expect(btn(page, 'Show breakdown')).toBeFocused()
    await checkCamera(page)
    await btn(page, 'Swap origin and destination').click()
    await expect(btn(page, 'Choose origin')).toContainText('Duna surface')
    await expect(btn(page, 'Stops (3)')).toBeVisible()
    await btn(page, 'Clear route').click()
    await expect(btn(page, 'Stops (0)')).toBeVisible()
    await expect(total(page)).toHaveCount(0)
    await page.close()
  }

  for (const variant of ['a', 'b']) {
    const page = await start(1440, 900, variant)
    await enterKcalbeloh(page)
    await plan(page, ['kcalbeloh:kcalbeloh:reference', 'kcalbeloh:rouqea:orbit'], 'Round trip')
    await expect(total(page)).toHaveCount(0)
    await btn(page, 'Link allowances').click()
    const link = 'Kcalbeloh reference ↔ Rouqea low orbit'
    await page.getByLabel('Forward allowance for ' + link).fill('400')
    await page.getByLabel('Reverse allowance for ' + link).fill('500')
    await btn(page, 'Apply').click()
    await recordBudget(page, 'Kcalbeloh–Rouqea round trip with directional user inputs', '900 m/s')
    await chooseView(page, 'All systems')
    await openResults(page)
    await fit(page)
    metrics[`1440×900 Kcalbeloh overview ${variant.toUpperCase()}`] = await layout(page)
    await shot(page, `desktop-kcalbeloh-${variant}`)
    if (variant === 'a') {
      await page.setViewportSize({ width: 320, height: 568 })
      await btn(page, 'Close breakdown').click()
      await expect(btn(page, 'Choose origin')).toContainText('Kcalbeloh 28.46 Gm reference orbit')
      await shot(page, 'phone-320-long-endpoint')
    }
    await page.close()
  }

  const empty = await start(320, 568, 'a', true)
  await expect(total(empty)).toHaveCount(0)
  await expect(btn(empty, 'Landing & Capture')).toBeInViewport({ ratio: 1 })
  await shot(empty, 'phone-320-empty')
  await empty.close()

  const phone = await start(390, 844, 'a', true)
  await system(phone, 'OPM')
  await plan(phone, opm, 'Round trip')
  await addStops(phone, ['Mun surface', 'Minmus low orbit', 'Mun surface'])
  await reserve(phone, 3)
  await recordBudget(phone, 'OPM Tekto round trip via Mun, Minmus, Mun with 15% reserve')
  await shot(phone, 'phone-390-setup')
  await openResults(phone)
  await expect(setup(phone)).toBeHidden()
  await shot(phone, 'phone-390-itinerary')
  await btn(phone, 'Sources & assumptions').tap()
  const sources = phone.getByRole('dialog', { name: 'About these estimates' })
  await expect(sources).toBeVisible()
  await sources.getByRole('button', { name: 'Close', exact: true }).click()
  await expect(btn(phone, 'Sources & assumptions')).toBeFocused()
  await btn(phone, 'Close breakdown').press('Escape')
  await expect(setup(phone)).toBeVisible()
  await expect(btn(phone, 'Show breakdown')).toBeFocused()
  await btn(phone, 'Collapse configuration').tap()
  await expect(setup(phone)).toBeHidden()
  await expect(phone.getByRole('contentinfo')).toContainText(budgets['OPM Tekto round trip via Mun, Minmus, Mun with 15% reserve'])
  await openResults(phone)
  await btn(phone, 'Close breakdown').tap()
  await expect(setup(phone)).toBeHidden()
  await btn(phone, 'Open configuration').tap()
  await recordBudget(phone, 'OPM Tekto round trip via Mun, Minmus, Mun with 15% reserve')
  await phone.reload()
  await expect(btn(phone, 'Stops (3)')).toBeVisible()
  await recordBudget(phone, 'OPM Tekto round trip via Mun, Minmus, Mun with 15% reserve')
  await phone.close()

  const large = await start(430, 932, 'a', true)
  await system(large, 'RSS')
  await plan(large, ['rss:earth:surface', 'rss:moon:surface'], 'Return only')
  await reserve(large, 4)
  await recordBudget(large, 'RSS Earth–Moon return only, 20% reserve', '17,592 m/s')
  await openResults(large)
  await expect(results(large).getByRole('heading', { name: 'Outbound' })).toHaveCount(0)
  await expect(results(large)).toContainText('Moon surface → Earth surface')
  await btn(large, 'Close breakdown').tap()
  await btn(large, 'Collapse configuration').tap()
  await fit(large)
  await shot(large, 'phone-430-rss-collapsed')
  await large.close()

  const landscape = await start(667, 375, 'a', true)
  await plan(landscape, simple, 'Round trip')
  await expect(total(landscape)).toHaveText('6,840 m/s')
  await shot(landscape, 'landscape-setup')
  await openResults(landscape)
  await shot(landscape, 'landscape-itinerary')
  await btn(landscape, 'Close breakdown').tap()
  await expect(setup(landscape)).toBeVisible()
  await btn(landscape, 'Landing & Capture').tap()
  const assistance = landscape.getByRole('dialog', { name: 'Landing & Capture' })
  await assistance.getByRole('combobox', { name: 'Celestial body' }).click()
  await landscape.getByRole('option', { name: 'Kerbin', exact: true }).click()
  await assistance.getByRole('radio', { name: 'Powered landing', exact: true }).check()
  await assistance.getByRole('spinbutton', { name: 'Landing Delta-V at Kerbin' }).fill('150')
  await assistance.getByRole('button', { name: 'Apply', exact: true }).click()
  await recordBudget(landscape, 'Stock Kerbin–Mun round trip with custom Kerbin landing', '6,990 m/s')
  await landscape.close()

  const portrait = await start(768, 1024, 'a', true)
  await plan(portrait, ['stock:kerbin:surface', 'stock:duna:surface'])
  await recordBudget(portrait, 'Stock Kerbin–Duna one way')
  await openResults(portrait)
  await fit(portrait)
  await shot(portrait, 'tablet-portrait-itinerary')
  await portrait.close()

  const tablet = await start(1024, 768, 'a', true)
  await installCustom(tablet)
  await plan(tablet, simple)
  await recordBudget(tablet, 'Installed Stock export, Kerbin–Mun one way', '5,120 m/s')
  await openResults(tablet)
  await fit(tablet)
  await shot(tablet, 'tablet-landscape-custom')
  await tablet.close()

}

try {
  await mkdir(output, { recursive: true })
  if (process.env.REVIEW_REFINEMENT) await captureRefinement()
  else await captureOriginalReview()
  if (errors.length) throw new Error(errors.join('\n'))
  await writeFile(path.join(output, 'measurements.json'), JSON.stringify({ browser: browser.version(), metrics, mobileMetrics, budgets }, null, 2) + '\n')
} finally {
  await browser.close()
}
