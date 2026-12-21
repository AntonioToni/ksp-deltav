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
const views = page => page.getByRole('group', { name: 'Signals views' })

async function open(width, height, review = 'signals-map', touch = false) {
  const page = await browser.newPage({ viewport: { width, height }, hasTouch: touch, reducedMotion: 'reduce' })
  page.on('pageerror', error => errors.push(error.message))
  await page.goto(url + (review ? '?review=' + review : ''))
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

const map = page => page.getByTestId('review-orbit-map')
const directIds = ['signal-link-status', 'signal-distance', 'signal-strength']
const radioIds = [...directIds, 'signal-transmission-efficiency', 'signal-science-rate']
const position = page => page.getByTestId('review-position-details')
const visibleMap = async page => {
  await expect(map(page)).toBeInViewport({ ratio: .85 })
  await expect(map(page).locator('[data-review-hop]').first()).toHaveAttribute('data-distance-m', /^[0-9]/)
}
async function system(page, id, label) {
  const selector = button(page, 'Planetary system, planet packs & add-ons')
  await selector.click()
  await page.locator('[role="menuitemradio"][data-base-system="' + id + '"]').click()
  const confirm = page.getByRole('alertdialog', { name: /^Switch to / })
  await expect(confirm.or(selector).first()).toBeVisible()
  if (await confirm.isVisible()) await button(confirm, 'Switch system').click()
  await expect(selector).toHaveAccessibleDescription(label)
}
async function fillUT(page) {
  await button(page, 'In-game date').click()
  await field(page, 'Universal time').fill('36678896')
  await expect(field(page, 'In-game year')).toHaveValue('1952')
  await expect(field(page, 'In-game day')).toHaveValue('60')
}
async function oldSimulation(page, review) {
  if (review) await button(page, 'Inspect specific positions').click()
  else {
    await button(page, 'Advanced').click()
    await page.getByTestId('signal-simulation').locator(':scope > summary').click()
  }
}

try {
  await mkdir(output, { recursive: true })
  for (const [width, height, kerbalism] of [[1440, 900, false], [1920, 1080, true]]) {
    let baseline
    for (const variant of ['signals-graph', 'signals-map']) {
      const page = await open(width, height, variant)
      await choose(page, 'Receiver body', 'Duna')
      if (kerbalism) {
        await choose(page, 'Radio setup', 'Kerbalism + CommNet')
        await choose(page, 'Kerbin antenna', 'DSN level 3')
      }
      const ids = kerbalism ? radioIds : directIds
      if (variant === 'signals-graph') {
        await shot(page, 'first-prototype-' + width)
        await oldSimulation(page, true)
        baseline = await values(page, ids)
      } else {
        await visibleMap(page)
        evidence[kerbalism ? 'kerbalism' : 'stock'] = await values(page, ids)
        expect(await values(page, ids)).toEqual(baseline)
        await shot(page, 'map-first-' + width)
        if (!kerbalism) {
          const physical = map(page).getByRole('button', { name: 'Inspect Duna' })
          const x = await physical.getAttribute('data-x-m')
          const chart = page.getByTestId('signals-strength-chart')
          await chart.press('ArrowRight')
          await expect(physical).not.toHaveAttribute('data-x-m', x)
          const updated = await physical.getAttribute('data-x-m')
          await button(page, 'Alignment range').click()
          await page.getByRole('slider', { name: 'Explore orbital alignment' }).press('ArrowRight')
          await expect(physical).toHaveAttribute('data-x-m', updated)
          await button(page, 'Selected sweep').click()
          await button(page, 'Fit communication path').click()
          await button(page, 'Zoom in').click()
          await expect(map(page)).toHaveAttribute('data-zoom', '1.35')
          await map(page).press('ArrowRight')
          await expect(map(page)).toHaveAttribute('data-pan', '30,0')
          await button(page, 'Reset map view').click()
          await expect(map(page)).toHaveAttribute('data-pan', '0,0')
          await physical.press('Enter')
          await expect(physical).toHaveAttribute('aria-pressed', 'true')
          const marker = await physical.locator('circle').first().boundingBox()
          const viewport = await map(page).boundingBox()
          await page.mouse.move(marker.x + marker.width / 2, marker.y + marker.height / 2)
          await page.mouse.down()
          await page.mouse.move(viewport.x + viewport.width * .45, viewport.y + viewport.height * .25, { steps: 7 })
          await page.mouse.up()
          await expect(physical).not.toHaveAttribute('data-x-m', updated)
        }
      }
      await page.close()
    }
  }

  const blocked = await open(1440, 900)
  await choose(blocked, 'Receiver body', 'Duna')
  await button(blocked, 'Advanced').click()
  await choose(blocked, 'Signal geometry', 'Circular reference orbits')
  await button(blocked, 'Inspect sampled blockage').click()
  await expect(map(blocked).locator('[data-review-hop="0"]')).toHaveAttribute('data-link-state', 'blocked')
  await expect(map(blocked).getByText(/Kerbol.*blocker/)).toBeVisible()
  evidence.blocked = await values(blocked, directIds)
  await button(blocked, 'Fit communication path').click()
  await shot(blocked, 'map-blocked-1440')
  await blocked.close()

  const multi = await open(1280, 720)
  await route(multi)
  await visibleMap(multi)
  await expect(map(multi).locator('[data-review-hop]')).toHaveCount(4)
  const pathSim = multi.getByTestId('signal-path-simulation')
  await expect(pathSim).toHaveAttribute('data-path-mode', 'best')
  await shot(multi, 'map-best-1280')
  const hop = map(multi).locator('[data-review-hop="1"]')
  await hop.press('Enter')
  await expect(multi.getByTestId('signal-simulated-hop-1')).toHaveAttribute('data-review-focused', 'true')
  await expect(multi.getByTestId('review-hop-trace')).toHaveAttribute('d', /^M /)
  await expect(multi.getByText(/Focused hop: Duna → Eve/)).toBeVisible()
  await button(multi, 'Alignment range').click()
  await expect(multi.getByTestId('signal-path-envelope-chart')).toHaveAttribute('data-scope', '1')
  await button(multi, 'Back to overall').click()
  evidence.bestPath = await values(multi, ['signal-simulated-route', 'signal-route-min', 'signal-route-max'])
  await button(multi, 'Forced relay path').click()
  await expect(pathSim).toHaveAttribute('data-path-mode', 'forced')
  evidence.forcedPath = await values(multi, ['signal-simulated-route', 'signal-route-min', 'signal-route-max'])
  await button(multi, 'Selected sweep').click()
  await button(multi, 'Fit communication path').click()
  await shot(multi, 'map-forced-1280')
  const comparison = await open(1280, 720, 'signals-graph')
  await route(comparison)
  await oldSimulation(comparison, true)
  expect(await values(comparison, ['signal-simulated-route', 'signal-route-min', 'signal-route-max'])).toEqual(evidence.bestPath)
  await button(comparison, 'Forced relay path').click()
  expect(await values(comparison, ['signal-simulated-route', 'signal-route-min', 'signal-route-max'])).toEqual(evidence.forcedPath)
  await comparison.close()
  await multi.close()

  let datedBaseline
  for (const variant of ['signals-graph', 'signals-map']) {
    const rss = await open(2560, 1440, variant)
    await system(rss, 'RSS', 'Real Solar System')
    await choose(rss, 'Receiver body', 'Mars')
    if (variant === 'signals-graph') await oldSimulation(rss, true)
    else await position(rss).click()
    await fillUT(rss)
    if (variant === 'signals-graph') datedBaseline = await values(rss, directIds)
    else {
      evidence.rss = await values(rss, directIds)
      expect(evidence.rss).toEqual(datedBaseline)
      await position(rss).click()
      await button(rss, 'Fit communication path').click()
      await shot(rss, 'map-rss-2560')
      const mars = map(rss).getByRole('button', { name: 'Inspect Mars' })
      const x = await mars.getAttribute('data-x-m')
      await rss.getByTestId('signals-strength-chart').press('ArrowRight')
      await expect(mars).not.toHaveAttribute('data-x-m', x)
    }
    await rss.close()
  }

  const opm = await open(1024, 768, 'signals-map', true)
  await system(opm, 'OPM', 'Outer Planets Mod')
  await view(opm, 'Setup', true)
  await choose(opm, 'Receiver body', 'Sarnus')
  await choose(opm, 'Sarnus antenna', 'HG-5')
  await view(opm, 'Analysis', true)
  await button(opm, 'System').tap()
  await expect(map(opm)).toHaveAttribute('data-scope', 'system')
  await expect(map(opm).getByRole('button', { name: 'Inspect Sarnus' })).toBeVisible()
  await expect(map(opm).locator('[data-review-hop="0"]')).toHaveAttribute('data-link-state', 'out-of-range')
  await shot(opm, 'map-opm-1024')
  await opm.close()

  const moon = await open(768, 1024, 'signals-map', true)
  await view(moon, 'Setup', true)
  await choose(moon, 'Receiver body', 'Mun')
  await view(moon, 'Analysis', true)
  await expect(map(moon).getByRole('button', { name: 'Inspect Kerbin' })).toBeVisible()
  const moonId = await map(moon).getByRole('button', { name: 'Inspect Mun' }).getAttribute('data-review-body')
  await expect(map(moon).locator('[data-review-orbit="' + moonId + '"]')).toHaveCount(1)
  await expect(map(moon).getByRole('button', { name: 'Inspect Kerbol' })).toHaveCount(0)
  await expect(map(moon).locator('[data-review-hop="0"]')).toHaveAttribute('data-link-state', 'unknown')
  await shot(moon, 'map-mun-768')
  await moon.close()

  const phone = await open(390, 844, 'signals-map', true)
  await view(phone, 'Setup', true)
  await choose(phone, 'Receiver body', 'Duna')
  await view(phone, 'Analysis', true)
  await expect(phone.getByRole('region', { name: 'Signal analysis' })).toBeFocused()
  await visibleMap(phone)
  const session = await phone.context().newCDPSession(phone)
  const bounds = await map(phone).boundingBox()
  const midX = Math.floor(bounds.x + bounds.width / 2), midY = Math.floor(bounds.y + 55)
  const fingers = spread => [{ x: midX - spread, y: midY, id: 1 }, { x: midX + spread, y: midY, id: 2 }]
  await session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: fingers(25) })
  await session.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: fingers(55) })
  await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  expect(Number(await map(phone).getAttribute('data-zoom'))).toBeGreaterThan(1)
  await button(phone, 'Fit communication path').tap()
  await shot(phone, 'map-compact-390')
  await phone.setViewportSize({ width: 667, height: 375 })
  await visibleMap(phone)
  await shot(phone, 'map-landscape-667')
  await phone.close()

  let manualBaseline
  for (const variant of [null, 'signals-map']) {
    const manual = await open(430, 932, variant, true)
    if (!variant) await expect(manual.locator('[data-signals-review]')).toHaveCount(0)
    await configureManual(manual, '25')
    await view(manual, 'Results', true)
    if (!variant) manualBaseline = await values(manual, directIds)
    else {
      evidence.manual = await values(manual, directIds)
      expect(evidence.manual).toEqual(manualBaseline)
      await expect(map(manual)).toHaveCount(0)
      await shot(manual, 'map-manual-430')
    }
    await manual.close()
  }

  const invalid = await open(320, 568, 'signals-map', true)
  await configureManual(invalid, '')
  await view(invalid, 'Results', true)
  await expect(invalid.getByTestId('signal-strength')).toHaveCount(0)
  await expect(invalid.getByText('Enter a link distance from 0 to 10,000,000 Gm.')).toBeVisible()
  await expect(map(invalid)).toHaveCount(0)
  await shot(invalid, 'map-invalid-320')
  await invalid.close()

  expect(errors).toEqual([])
  await writeFile(join(output, 'map-observations.json'), JSON.stringify({ browser: browser.version(), ...evidence }, null, 2) + '\n')
} finally {
  await browser.close()
}
