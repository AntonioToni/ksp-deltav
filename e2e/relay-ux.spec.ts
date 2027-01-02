import { openLegacyCommnet } from './helpers/about'
import { openRelayHelpTopic, preferAdvancedRelayMode } from './helpers/relayMode'
import { chooseSignalAntennaOption, openSignalSimulation, selectCircularSignalReference } from './helpers/signalGeometry'
import { expect, test, type Locator, type Page } from './fixtures/returningPlayer'
import { createPlanetaryReferenceResolver } from '../src/data/planetaryReferences'
import { stockPack } from '../src/data/stock'
import { calculateRelayPlan, type RelayNetworkInput, type SuccessfulRelayPlan } from '../src/utils/relay'

const planner = (page: Page) => page.getByRole('dialog', { name: 'CommNet relay planner', exact: true })
const field = (page: Page, name: string) => planner(page).getByLabel(name, { exact: true }).and(planner(page).locator('input:visible'))
const combo = (page: Page, name: string) => /^Antenna [AB]$/.test(name)
  ? planner(page).locator(`[data-signal-endpoint-config="${name.at(-1)!.toLowerCase()}"]`).getByRole('combobox')
  : planner(page).getByRole('combobox', { name, exact: true })
const metric = (page: Page, id: string) => planner(page).getByTestId(id)
const deployment = (page: Page) => metric(page, 'deployment-diagram')
const button = (page: Page, name: string) => planner(page).getByRole('button', { name, exact: true })
const stockReferences = createPlanetaryReferenceResolver(stockPack)
let errors: string[]

test.beforeEach(async ({ page }) => {
  errors = []
  page.on('pageerror', error => errors.push(error.message))
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()) })
  await preferAdvancedRelayMode(page)
  await page.goto('./')
  await openLegacyCommnet(page)
  await expect(planner(page)).toBeVisible()
})

test.afterEach(() => expect(errors, 'Relay refinements must not produce browser errors').toEqual([]))

async function section(page: Page, name: 'Network' | 'Deployment' | 'Body data' | 'Signals') {
  await planner(page).getByRole('tab', { name, exact: true }).click()
  if (name === 'Signals') {
    await selectCircularSignalReference(page)
    await openSignalSimulation(page, { ifAvailable: true })
  }
}

async function choose(page: Page, name: string, option: string) {
  await combo(page, name).click()
  if (/^Antenna [AB]$/.test(name)) return chooseSignalAntennaOption(page, option)
  await page.getByRole('option', { name: option, exact: true }).click()
}

function inputFor(bodyId = 'stock:kerbin', altitudeKm = 800, mode: 'lower' | 'higher' = 'lower', marginKm = 10): RelayNetworkInput {
  const body = stockReferences.bodies.get(bodyId)!
  const preset = stockReferences.relayPreset(bodyId)!
  return {
    body: {
      radiusM: preset.radiusM,
      gravitationalParameter: preset.gravitationalParameter,
      atmosphereHeightM: preset.atmosphereHeightM,
      ...(preset.sphereOfInfluenceM === undefined ? {} : { sphereOfInfluenceM: preset.sphereOfInfluenceM }),
    },
    hasSurface: body.hasSurface,
    satelliteCount: 3,
    altitudeM: altitudeKm * 1000,
    relayPower: 5e6,
    clientPower: 5e5,
    dsnPower: 250e9,
    rangeMultiplier: 1,
    occlusionFactor: 1,
    phaseDeg: 0,
    stationLongitudeDeg: 0,
    safetyMarginM: marginKm * 1000,
    deploymentMode: mode,
  }
}

function expected(input: RelayNetworkInput): SuccessfulRelayPlan {
  const result = calculateRelayPlan(input)
  if (result.status !== 'success') throw Error(result.errors.join('; '))
  return result
}

async function geometry(diagram: Locator) {
  return diagram.evaluate(svg => {
    const element = (selector: string) => {
      const node = svg.querySelector(selector)
      if (!node) throw Error(`Missing deployment geometry: ${selector}`)
      return node
    }
    const number = (node: Element, name: string) => {
      const value = node.getAttribute(name)
      if (value === null) throw Error(`Missing ${name} on deployment geometry`)
      return Number(value)
    }
    const circle = (selector: string) => {
      const node = element(selector)
      return { x: number(node, 'cx'), y: number(node, 'cy'), r: number(node, 'r') }
    }
    const carrier = element('[data-deployment-orbit="carrier"]')
    return {
      target: circle('[data-deployment-orbit="target"]'),
      body: circle('[data-deployment-body-radius]'),
      carrier: { x: number(carrier, 'cx'), y: number(carrier, 'cy'), a: number(carrier, 'rx'), b: number(carrier, 'ry') },
      periapsis: circle('[data-deployment-apsis="periapsis"]'),
      apoapsis: circle('[data-deployment-apsis="apoapsis"]'),
      release: circle('[data-deployment-point="release"]'),
    }
  })
}

async function expectGeometry(diagram: Locator, input: RelayNetworkInput) {
  const plan = expected(input)
  await expect(diagram).toHaveAttribute('data-deployment-mode', input.deploymentMode)
  await expect(diagram).toHaveAttribute('data-deployment-status', plan.deployment.status)
  const drawn = await geometry(diagram)
  const scale = drawn.target.r / plan.orbitRadiusM
  const periapsis = input.body.radiusM + plan.deployment.periapsisAltitudeM
  const apoapsis = input.body.radiusM + plan.deployment.apoapsisAltitudeM
  expect(drawn.body.x).toBeCloseTo(drawn.target.x, 6)
  expect(drawn.body.y).toBeCloseTo(drawn.target.y, 6)
  expect(drawn.body.r).toBeCloseTo(input.body.radiusM * scale, 6)
  expect(drawn.carrier.a).toBeCloseTo(plan.deployment.semiMajorAxisM * scale, 6)
  expect(drawn.carrier.b).toBeCloseTo(Math.sqrt(periapsis * apoapsis) * scale, 6)
  expect(drawn.carrier.y).toBeCloseTo(drawn.body.y, 6)
  // The selected body is one focus, rather than the center, of the ellipse.
  expect(Math.abs(drawn.carrier.x - drawn.body.x)).toBeCloseTo(Math.sqrt(drawn.carrier.a ** 2 - drawn.carrier.b ** 2), 6)
  expect(drawn.carrier.x + drawn.carrier.a).toBeCloseTo(drawn.target.x + drawn.target.r, 6)
  expect(drawn.release.x).toBeCloseTo(drawn.target.x + drawn.target.r, 6)
  expect(drawn.release.y).toBeCloseTo(drawn.target.y, 6)
  expect(drawn.periapsis.x - drawn.body.x).toBeCloseTo((input.deploymentMode === 'lower' ? -periapsis : periapsis) * scale, 6)
  expect(drawn.apoapsis.x - drawn.body.x).toBeCloseTo((input.deploymentMode === 'lower' ? apoapsis : -apoapsis) * scale, 6)
  await expect(diagram.locator('[data-deployment-apsis="periapsis"]')).toHaveAttribute('data-altitude-m', String(plan.deployment.periapsisAltitudeM))
  await expect(diagram.locator('[data-deployment-apsis="apoapsis"]')).toHaveAttribute('data-altitude-m', String(plan.deployment.apoapsisAltitudeM))
  return drawn
}

test('draws calculated lower and higher carrier ellipses with a fixed target orbit and shared apsis', async ({ page }) => {
  await expect(planner(page).getByRole('img', { name: 'Kerbin equatorial relay diagram', exact: true })).toBeVisible()
  await section(page, 'Deployment')
  await expect(planner(page).getByRole('img', { name: 'Kerbin equatorial relay diagram', exact: true })).toHaveCount(0)
  const lower = await expectGeometry(deployment(page), inputFor())
  await expect(metric(page, 'relay-periapsis')).toHaveText('136.8 km')
  await expect(metric(page, 'relay-apoapsis')).toHaveText('800 km')
  await expect(metric(page, 'relay-release-interval')).toHaveText('1h 1m 32s')
  await expect(metric(page, 'relay-deployment-duration')).toHaveText('2h 3m 5s')
  await expect(metric(page, 'deployment-steps').getByRole('listitem')).toHaveText([
    /800 km/, /269\.3 m\/s retrograde/, /shared apoapsis.*269\.3 m\/s prograde/, /1h 1m 32s.*3 relays/,
  ])
  await expect(deployment(page).locator('title')).toHaveCount(0)
  await expect(deployment(page).locator('[data-deployment-point="release"]')).toHaveAttribute('aria-label', 'Release point at shared apoapsis')
  expect(lower.carrier.x).toBeGreaterThan(lower.body.x)
  await button(page, 'Higher carrier').click()
  const higher = await expectGeometry(deployment(page), inputFor('stock:kerbin', 800, 'higher'))
  expect(higher.target).toEqual(lower.target)
  expect(higher.carrier.x).toBeLessThan(higher.body.x)
  expect(higher.carrier.a).toBeGreaterThan(lower.carrier.a)
  await expect(metric(page, 'relay-apoapsis')).toHaveText('1,392 km')
  await expect(metric(page, 'relay-circularization')).toHaveText('133 m/s')
  await expect(metric(page, 'deployment-steps').getByRole('listitem')).toHaveText([
    /800 km/, /133 m\/s prograde/, /shared periapsis.*133 m\/s retrograde/, /2h 3m 5s.*3 relays/,
  ])
  await expect(deployment(page).locator('[data-deployment-point="release"]')).toHaveAttribute('aria-label', 'Release point at shared periapsis')
})

test('uses the selected body and retains the Network constellation and carrier mode across tabs', async ({ page }) => {
  await choose(page, 'Relay body', 'Duna')
  const altitudeKm = Number((await field(page, 'Orbit altitude').inputValue()).replaceAll(',', ''))
  await expect(metric(page, 'relay-coverage')).toHaveText('100%')
  await section(page, 'Deployment')
  await expect(deployment(page)).toHaveAccessibleName(/Duna/)
  await expectGeometry(deployment(page), inputFor('stock:duna', altitudeKm))
  await button(page, 'Higher carrier').click()
  await section(page, 'Network')
  await expect(planner(page).getByRole('img', { name: 'Duna equatorial relay diagram', exact: true })).toBeVisible()
  await expect(planner(page).locator('[data-relay-satellite]')).toHaveCount(3)
  await expect(deployment(page)).toHaveCount(0)
  await section(page, 'Deployment')
  await expect(button(page, 'Higher carrier')).toHaveAttribute('aria-pressed', 'true')
  await expectGeometry(deployment(page), inputFor('stock:duna', altitudeKm, 'higher'))
})

test('keeps surface, atmosphere, and clearance violations visible in the calculated deployment geometry', async ({ page }) => {
  await section(page, 'Deployment')
  for (const scenario of [{ altitude: 400, margin: 10 }, { altitude: 600, margin: 10 }, { altitude: 800, margin: 100 }]) {
    await field(page, 'Target orbit altitude').fill(String(scenario.altitude))
    await field(page, 'Clearance margin').fill(String(scenario.margin))
    await expectGeometry(deployment(page), inputFor('stock:kerbin', scenario.altitude, 'lower', scenario.margin))
    await expect(deployment(page)).toHaveAttribute('data-deployment-status', 'blocked')
    await expect(metric(page, 'relay-deployment-status')).toHaveText('Deployment blocked')
    await expect(metric(page, 'deployment-steps')).toHaveCount(0)
  }
})

test('shows sphere-of-influence failures, unchecked limits, and a marginal clearance without changing the orbit', async ({ page }) => {
  await section(page, 'Deployment')
  await field(page, 'Target orbit altitude').fill('800')
  await button(page, 'Higher carrier').click()
  await section(page, 'Body data')
  await field(page, 'Sphere of influence').fill('1700')
  await section(page, 'Deployment')
  await expect(deployment(page)).toHaveAttribute('data-deployment-status', 'blocked')
  await expect(metric(page, 'relay-deployment-status')).toHaveText('Deployment blocked')
  const blocked = await geometry(deployment(page))
  await section(page, 'Body data')
  await field(page, 'Sphere of influence').fill('')
  await section(page, 'Deployment')
  await expect(deployment(page)).toHaveAttribute('data-deployment-status', 'unchecked')
  await expect(metric(page, 'relay-deployment-status')).toHaveText('Outer orbit limit not checked')
  await expect(metric(page, 'deployment-steps')).toHaveCount(0)
  const unchecked = await geometry(deployment(page))
  expect(unchecked.target).toEqual(blocked.target)
  expect(unchecked.carrier).toEqual(blocked.carrier)
  await button(page, 'Lower carrier').click()
  const input = inputFor()
  const marginKm = (expected(input).deployment.periapsisAltitudeM - input.body.atmosphereHeightM) / 1000
  await field(page, 'Clearance margin').fill(String(marginKm))
  await expect(deployment(page)).toHaveAttribute('data-deployment-status', 'marginal')
  await expect(metric(page, 'relay-deployment-status')).toHaveText('Orbit at a limit')
  await expect(metric(page, 'deployment-steps')).toHaveCount(0)
})

test('updates the release sequence with the inherited Network relay count', async ({ page }) => {
  await choose(page, 'Relay count', '4 relays')
  await section(page, 'Deployment')
  await expect(metric(page, 'deployment-relay-count')).toHaveText('4 relays')
  await expect(metric(page, 'deployment-relay-spacing')).toHaveText('90°')
  await expect(metric(page, 'relay-release-interval')).toHaveText('1h 9m 14s')
  await expect(metric(page, 'relay-deployment-duration')).toHaveText('3h 27m 41s')
  await expect(metric(page, 'deployment-steps').getByRole('listitem').last()).toContainText('4 relays')
  await button(page, 'Basic').click()
  await expect(field(page, 'Clearance margin')).toHaveCount(0)
  await expect(metric(page, 'deployment-relay-count')).toHaveText('4 relays')
  const guide = planner(page).locator('summary', { hasText: 'Deployment field guide' })
  const timing = planner(page).getByText('Resonance and timing', { exact: true })
  const timingText = planner(page).getByText(/^The lower carrier returns sooner/)
  await expect(timing).toBeHidden()
  await guide.press('Enter')
  await expect(timing).toBeVisible()
  await expect(timingText).toBeHidden()
  await page.keyboard.press('Tab')
  await expect(timing).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(timingText).toBeVisible()
  await openRelayHelpTopic(planner(page), 'Deployment field guide', 'Data sources')
  await expect(timingText).toBeVisible()
  await expect(planner(page).getByRole('link', { name: 'Resonant deployment methodology' })).toBeVisible()
  await expect(planner(page).getByRole('link', { name: 'Relay guide', exact: true })).toHaveCount(0)
})

for (const [width, height] of [[2560, 1440], [1920, 980], [1366, 768], [375, 812], [320, 568], [667, 375]]) {
  test(`fits Deployment Basic controls and results at ${width}×${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height })
    await button(page, 'Basic').click()
    await section(page, 'Deployment')
    const content = planner(page).locator('.MuiDialogContent-root')
    const plan = metric(page, 'deployment-plan')
    await expect(metric(page, 'deployment-steps').getByRole('listitem')).toHaveCount(4)
    const bounds = await plan.boundingBox()
    await button(page, 'Higher carrier').click()
    expect((await plan.boundingBox())?.height).toBe(bounds?.height)
    expect(await content.evaluate(element => element.scrollWidth)).toBeLessThanOrEqual(await content.evaluate(element => element.clientWidth + 1))
    await expect(button(page, 'Close')).toBeInViewport({ ratio: 1 })
    if (width >= 1920) {
      expect(await content.evaluate(element => element.scrollHeight - element.clientHeight)).toBeLessThanOrEqual(1)
      await expect(deployment(page)).toBeInViewport({ ratio: 1 })
      await expect(metric(page, 'deployment-steps')).toBeInViewport({ ratio: 1 })
    } else if (width < 850) {
      expect((await plan.boundingBox())!.y).toBeLessThan((await metric(page, 'deployment-steps').boundingBox())!.y)
    }
  })
}

test('keeps full-precision body inputs while making their display and sources readable', async ({ page }) => {
  await section(page, 'Body data')
  const mu = '3531600000000.125'
  const soi = '84159.28647963052'
  await field(page, 'Gravitational parameter').fill(mu)
  await field(page, 'Sphere of influence').fill(soi)
  await expect(metric(page, 'relay-gravity-display')).toBeVisible()
  await expect(metric(page, 'relay-soi-display')).toBeVisible()
  await expect(metric(page, 'relay-gravity-display')).not.toHaveText(mu)
  await expect(metric(page, 'relay-soi-display')).not.toHaveText(soi)
  const sources = planner(page).getByText('Body data and radio sources', { exact: true }).locator('..')
  await expect(sources).not.toHaveAttribute('open', '')
  await openRelayHelpTopic(planner(page), 'Body field guide', 'Body data and radio sources')
  await expect(sources.getByRole('link').first()).toBeVisible()
  await section(page, 'Deployment')
  await button(page, 'Higher carrier').click()
  await section(page, 'Signals')
  await section(page, 'Network')
  await section(page, 'Body data')
  await expect(field(page, 'Gravitational parameter')).toHaveValue('3,531,600,000,000.125')
  await expect(field(page, 'Sphere of influence')).toHaveValue('84,159.28647963052')
  await section(page, 'Deployment')
  await expect(button(page, 'Higher carrier')).toHaveAttribute('aria-pressed', 'true')
})

test('names selected planet positions and the actual sender and receiver without changing signal results', async ({ page }) => {
  await section(page, 'Signals')
  await expect(planner(page).getByRole('slider', { name: 'Planet positions', exact: true })).toHaveAttribute('aria-valuenow', '90')
  await expect(metric(page, 'signal-distance')).toHaveText('24.79 Gm')
  await expect(metric(page, 'signal-strength')).toHaveText('84.61%')
  await expect(planner(page).getByText('Separation', { exact: true })).toBeVisible()
  await expect(metric(page, 'signal-strength').locator('..').getByText('Signal strength', { exact: true })).toBeVisible()
  await expect(metric(page, 'signals-strength-chart').locator('[data-signal-curve]')).toHaveCount(1)
  await expect(metric(page, 'signals-strength-chart').locator('..').getByText('Signal strength', { exact: true })).toBeVisible()
  await expect(planner(page).getByText(/without blocking/, { exact: false })).toHaveCount(0)
  const rawCurve = metric(page, 'signals-strength-chart').locator('[data-signal-curve="with-occlusion"]')
  const rawPath = await rawCurve.getAttribute('d')
  await choose(page, 'Radio setup', 'Kerbalism + CommNet')
  await expect(metric(page, 'signal-strength')).toHaveText('84.61%')
  await expect(metric(page, 'signal-transmission-efficiency')).toHaveText('36.63%')
  await expect(metric(page, 'signal-strength').locator('..').getByTestId('signal-transmission-efficiency')).toHaveText('36.63%')
  await expect(rawCurve).toHaveAttribute('d', rawPath!)
  await expect(metric(page, 'signals-strength-chart').locator('[data-signal-curve]')).toHaveCount(2)
  for (const label of ['Signal strength', 'Transmission efficiency']) {
    await expect(metric(page, 'signals-strength-chart').locator('..').getByText(label, { exact: true })).toBeVisible()
  }
  await choose(page, 'Radio setup', 'Stock CommNet')
  await expect(metric(page, 'signal-strength')).toHaveText('84.61%')
  await expect(metric(page, 'signals-strength-chart').locator('..').getByText('Transmission efficiency', { exact: true })).toHaveCount(0)
  await expect(metric(page, 'signal-transmission-efficiency')).toHaveCount(0)
  await expect(rawCurve).toHaveAttribute('d', rawPath!)
  await choose(page, 'Antenna A', 'DSN level 3')
  await expect(planner(page).getByRole('combobox', { name: 'Transmitter body' })).toHaveText('Duna')
  await expect(planner(page).getByRole('region', { name: 'Receiver', exact: true }).getByRole('combobox', { name: 'Kerbin antenna' })).toHaveText('DSN level 3')
  await expect(metric(page, 'signal-strength')).toHaveText('93.4%')
  await section(page, 'Deployment')
  await section(page, 'Signals')
  await expect(planner(page).getByRole('combobox', { name: 'Transmitter body' })).toHaveText('Duna')
  await expect(planner(page).getByRole('region', { name: 'Receiver', exact: true }).getByRole('combobox', { name: 'Kerbin antenna' })).toHaveText('DSN level 3')
  await expect(planner(page).getByRole('slider', { name: 'Planet positions', exact: true })).toHaveAttribute('aria-valuenow', '90')
})

for (const viewport of [{ width: 320, height: 568 }, { width: 667, height: 375 }, { width: 1280, height: 900 }, { width: 3440, height: 1440 }]) {
  test(`keeps all four tabs and dedicated diagrams inside the scrollable dialog at ${viewport.width}×${viewport.height}`, async ({ page }) => {
    await page.setViewportSize(viewport)
    const content = planner(page).locator('.MuiDialogContent-root')
    for (const name of ['Network', 'Deployment', 'Body data', 'Signals'] as const) {
      await section(page, name)
      const close = button(page, 'Close')
      await expect(close).toBeInViewport({ ratio: 1 })
      expect(await content.evaluate(element => element.scrollWidth)).toBeLessThanOrEqual(await content.evaluate(element => element.clientWidth + 1))
      const visual = name === 'Deployment' ? deployment(page)
        : name === 'Network' ? planner(page).getByRole('img', { name: 'Kerbin equatorial relay diagram', exact: true })
          : name === 'Signals' ? metric(page, 'signals-orbit-diagram') : null
      if (visual) {
        await visual.scrollIntoViewIfNeeded()
        await expect(visual).toBeInViewport({ ratio: 1 })
        const bounds = await visual.boundingBox()
        const actions = await planner(page).locator('.MuiDialogActions-root').boundingBox()
        expect(bounds).not.toBeNull()
        expect(actions).not.toBeNull()
        if (bounds && actions) expect(bounds.y + bounds.height).toBeLessThanOrEqual(actions.y + 1)
      }
      expect(await page.evaluate(() => ({ width: document.documentElement.scrollWidth, height: document.documentElement.scrollHeight }))).toEqual(viewport)
    }
  })
}
