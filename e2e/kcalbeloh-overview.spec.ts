import { confirmPackSwitch, managePlanetPacks } from './helpers/planetarySystem'
import { expect, test, type Page } from './fixtures/returningPlayer'
import { opmKcalbelohPack, stockKcalbelohPack } from '../src/data/kcalbeloh'
import { kcalbelohSystemViewId } from '../src/components/mapLayout'
import { missionModeButton } from './helpers/missionMode'

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const state = (page: Page, id: string) => page.locator(`[data-node-id="${id}"]`)
const overview = (page: Page) => page.getByRole('group', { name: 'All systems Delta-V state map', exact: true })
const configurations = [
  { name: 'Stock + Kcalbeloh', id: 'stock', nodes: 97, pack: stockKcalbelohPack, gateway: 'Jool', outbound: '12,880 m/s', inbound: '10,480 m/s', roundTrip: '23,360 m/s' },
  { name: 'OPM + Kcalbeloh', id: 'opm', nodes: 143, pack: opmKcalbelohPack, gateway: 'Sarnus', outbound: '12,100 m/s', inbound: '9,700 m/s', roundTrip: '21,800 m/s' },
] as const
const desktopCases = configurations.flatMap(config => [
  { width: 1920, height: 1080 }, { width: 1920, height: 720 }, { width: 1280, height: 720 },
  { width: 2560, height: 1440 }, { width: 3440, height: 1440 },
].map(viewport => ({ config, ...viewport })))
let browserErrors: string[]

test.beforeEach(async ({ page }) => {
  browserErrors = []
  page.on('pageerror', error => browserErrors.push(error.message))
  page.on('console', message => { if (message.type() === 'error') browserErrors.push(message.text()) })
  await page.goto('./')
  await expect(button(page, 'Planetary system, planet packs & add-ons')).toBeVisible()
})

test.afterEach(() => {
  expect(browserErrors, 'The system overview should not produce browser errors').toEqual([])
})

async function configuration(page: Page, name: string) {
  await managePlanetPacks(page)
  const manager = page.getByRole('dialog', { name: 'Planet packs', exact: true })
  await manager.getByRole('tab', { name: 'Add-ons', exact: true }).click()
  await manager.getByRole('button', { name: `Use ${name}`, exact: true }).click()
  await confirmPackSwitch(page)
  await expect(manager).not.toBeVisible()
}

async function view(page: Page, name: string) {
  await page.getByRole('combobox', { name: 'Map view', exact: true }).click()
  await page.getByRole('option', { name, exact: true }).click()
}

async function pageFits(page: Page) {
  expect(await page.evaluate(() => ({ width: document.documentElement.scrollWidth, height: document.documentElement.scrollHeight, x: scrollX, y: scrollY })))
    .toEqual({ ...page.viewportSize()!, x: 0, y: 0 })
}

async function statesFit(page: Page) {
  const viewport = page.viewportSize()!
  const bounds = await page.locator('[data-node-id]').evaluateAll(nodes => nodes.map(node => {
    const { x, y, width, height } = node.getBoundingClientRect()
    return { id: node.getAttribute('data-node-id'), x, y, width, height }
  }))
  expect(bounds.length).toBeGreaterThan(0)
  for (const node of bounds) {
    expect(node.x, node.id ?? '').toBeGreaterThanOrEqual(-1)
    expect(node.y, node.id ?? '').toBeGreaterThanOrEqual(-1)
    expect(node.x + node.width, node.id ?? '').toBeLessThanOrEqual(viewport.width + 1)
    expect(node.y + node.height, node.id ?? '').toBeLessThanOrEqual(viewport.height + 1)
  }
}

async function gatewayAvoidsText(page: Page, selector = '[data-unpriced-id="kcalbeloh:wormhole"]') {
  const result = await overview(page).evaluate((svg, selector) => {
    const path = svg.querySelector<SVGPathElement>(selector)!
    const transform = path.getScreenCTM()!
    const values = (path.getAttribute('d')!.match(/[-+]?(?:\d*\.?\d+)(?:e[-+]?\d+)?/gi) ?? []).map(Number)
    const points = Array.from({ length: values.length / 2 }, (_, index) =>
      new DOMPoint(values[index * 2], values[index * 2 + 1]).matrixTransform(transform))
    const halfStroke = Number(path.getAttribute('stroke-width')) * Math.hypot(transform.a, transform.b) / 2
    const labels = [...svg.querySelectorAll<SVGTextElement>('[data-body-label], [data-map-panel] > text')]
    const intersections: string[] = []
    for (let index = 1; index < points.length; index++) {
      const start = points[index - 1]!
      const end = points[index]!
      for (const label of labels) {
        const bounds = label.getBoundingClientRect()
        const left = bounds.left - halfStroke
        const right = bounds.right + halfStroke
        const top = bounds.top - halfStroke
        const bottom = bounds.bottom + halfStroke
        let low = 0
        let high = 1
        for (const [origin, delta, minimum, maximum] of [
          [start.x, end.x - start.x, left, right], [start.y, end.y - start.y, top, bottom],
        ]) {
          if (delta === 0) {
            if (origin! <= minimum! || origin! >= maximum!) { high = -1; break }
            continue
          }
          const first = (minimum! - origin!) / delta!
          const second = (maximum! - origin!) / delta!
          low = Math.max(low, Math.min(first, second))
          high = Math.min(high, Math.max(first, second))
          if (high < low) break
        }
        if (high >= low) intersections.push(`${label.textContent}: segment ${index}`)
      }
    }
    return { labels: labels.length, headings: svg.querySelectorAll('[data-map-panel] > text, [data-body-label="kcalbeloh:kcalbeloh"]').length, intersections }
  }, selector)
  expect(result.labels).toBeGreaterThan(5)
  expect(result.headings).toBe(2)
  expect(result.intersections, 'The wormhole path must stay clear of rendered body names and system headings').toEqual([])
}

async function composedGeometry(page: Page, config: typeof configurations[number]) {
  await page.evaluate(() => document.fonts.ready)
  const endpoints = [...config.pack.maneuvers, ...(config.pack.unpricedConnections ?? []).flatMap(edge => [edge,
    { id: `allowance:${edge.id}:forward`, from: edge.from, to: edge.to },
    { id: `allowance:${edge.id}:reverse`, from: edge.to, to: edge.from },
  ])].map(({ id, from, to }) => ({ id, from, to }))
  const geometry = await overview(page).evaluate((svg, endpoints) => {
    const canvas = svg as SVGSVGElement
    const bounds = svg.getBoundingClientRect()
    const viewport = svg.closest('[data-map-viewport]')!.getBoundingClientRect()
    const matrix = canvas.getScreenCTM()!
    // The viewBox covers the physical SVG. Measure the fitted layout itself.
    const projectedWidth = Number(canvas.dataset.mapLayoutWidth) * Math.hypot(matrix.a, matrix.b)
    const projectedHeight = Number(canvas.dataset.mapLayoutHeight) * Math.hypot(matrix.c, matrix.d)
    const circles = [...svg.querySelectorAll('[data-node-id] .state-circle')].map(circle => ({
      id: circle.parentElement!.getAttribute('data-node-id')!, bounds: circle.getBoundingClientRect(),
    }))
    const labels = [...svg.querySelectorAll<SVGTextElement>('[data-body-label]')].map(label => {
      const transform = label.getScreenCTM()!
      return { id: label.getAttribute('data-body-label')!, bounds: label.getBoundingClientRect(),
        fontSize: parseFloat(getComputedStyle(label).fontSize) * Math.hypot(transform.a, transform.b) }
    })
    const content = [...circles.map(circle => circle.bounds), ...labels.map(label => label.bounds),
      ...[...svg.querySelectorAll('[data-map-panel] > text')].map(heading => heading.getBoundingClientRect())]
    const labelCollisions: string[] = []
    for (const [index, label] of labels.entries()) {
      for (const other of labels.slice(index + 1)) {
        if (!label.id.startsWith('kcalbeloh:') && !other.id.startsWith('kcalbeloh:')) continue
        if (label.bounds.left < other.bounds.right && other.bounds.left < label.bounds.right
          && label.bounds.top < other.bounds.bottom && other.bounds.top < label.bounds.bottom) labelCollisions.push(`${label.id}: ${other.id}`)
      }
      for (const circle of circles) {
        if (!label.id.startsWith('kcalbeloh:') && !circle.id.startsWith('kcalbeloh:')) continue
        const x = circle.bounds.x + circle.bounds.width / 2
        const y = circle.bounds.y + circle.bounds.height / 2
        const dx = Math.max(label.bounds.left - x, x - label.bounds.right, 0)
        const dy = Math.max(label.bounds.top - y, y - label.bounds.bottom, 0)
        if (Math.hypot(dx, dy) < circle.bounds.width / 2 - .5) labelCollisions.push(`${label.id}: ${circle.id}`)
      }
    }
    const crossesLabel = (start: DOMPoint, end: DOMPoint, bounds: DOMRect) => {
      let low = 0
      let high = 1
      for (const [origin, delta, minimum, maximum] of [
        [start.x, end.x - start.x, bounds.left + .5, bounds.right - .5],
        [start.y, end.y - start.y, bounds.top + .5, bounds.bottom - .5],
      ]) {
        if (delta === 0) {
          if (origin! < minimum! || origin! > maximum!) return false
          continue
        }
        const first = (minimum! - origin!) / delta!
        const second = (maximum! - origin!) / delta!
        low = Math.max(low, Math.min(first, second))
        high = Math.min(high, Math.max(first, second))
        if (high < low) return false
      }
      return high >= low
    }
    const connectionCollisions: string[] = []
    const activeEdges: { id: string; finite: boolean; length: number; endpointGap: number }[] = []
    for (const path of svg.querySelectorAll<SVGPathElement>('[data-connection-id], [data-unpriced-id], [data-route-edge="true"]')) {
      const id = (path.getAttribute('data-connection-id') ?? path.getAttribute('data-unpriced-id') ?? path.getAttribute('data-edge-id'))!
      const edge = endpoints.find(edge => edge.id === id)
      const active = path.hasAttribute('data-route-edge')
      if (!active && !(edge?.from.startsWith('kcalbeloh:') && edge.to.startsWith('kcalbeloh:'))) continue
      const matrix = path.getScreenCTM()!
      const values = (path.getAttribute('d')!.match(/[-+]?(?:\d*\.?\d+)(?:e[-+]?\d+)?/gi) ?? []).map(Number)
      const points = Array.from({ length: values.length / 2 }, (_, index) =>
        new DOMPoint(values[index * 2], values[index * 2 + 1]).matrixTransform(matrix))
      if (active) {
        const endpointGap = Math.max(...[edge?.from, edge?.to].map((id, index) => {
          const circle = circles.find(circle => circle.id === id)?.bounds
          const point = index === 0 ? points.at(0) : points.at(-1)
          return point && circle ? Math.hypot(point.x - circle.x - circle.width / 2, point.y - circle.y - circle.height / 2) : Infinity
        }))
        activeEdges.push({ id, endpointGap, finite: points.length >= 2 && points.every(point => Number.isFinite(point.x) && Number.isFinite(point.y)), length: path.getTotalLength() })
      }
      for (let index = 1; index < points.length; index++) {
        const start = points[index - 1]!
        const end = points[index]!
        for (const label of labels) if (crossesLabel(start, end, label.bounds)) connectionCollisions.push(`${id}: ${label.id}`)
        for (const circle of circles) {
          if (circle.id === edge?.from || circle.id === edge?.to) continue
          const x = circle.bounds.x + circle.bounds.width / 2
          const y = circle.bounds.y + circle.bounds.height / 2
          const dx = end.x - start.x
          const dy = end.y - start.y
          const squared = dx * dx + dy * dy
          const fraction = squared ? Math.max(0, Math.min(1, ((x - start.x) * dx + (y - start.y) * dy) / squared)) : 0
          if (Math.hypot(x - start.x - fraction * dx, y - start.y - fraction * dy) < circle.bounds.width / 2 - .5) connectionCollisions.push(`${id}: ${circle.id}`)
        }
      }
    }
    return {
      projectedWidth, projectedHeight, projectedArea: projectedWidth * projectedHeight, viewportArea: viewport.width * viewport.height,
      occupiedWidth: Math.max(...content.map(rectangle => rectangle.right)) - Math.min(...content.map(rectangle => rectangle.left)),
      occupiedHeight: Math.max(...content.map(rectangle => rectangle.bottom)) - Math.min(...content.map(rectangle => rectangle.top)),
      horizontalSpan: Math.max(...circles.map(circle => circle.bounds.right)) - Math.min(...circles.map(circle => circle.bounds.left)),
      minimumDiameter: Math.min(...circles.map(circle => circle.bounds.width)),
      minimumLabelFontSize: Math.min(...labels.map(label => label.fontSize)),
      labelCollisions, connectionCollisions, activeEdges,
      clippedLabels: labels.filter(label => label.bounds.left < bounds.left - 1 || label.bounds.right > bounds.right + 1
        || label.bounds.top < bounds.top - 1 || label.bounds.bottom > bounds.bottom + 1).map(label => label.id),
    }
  }, endpoints)
  expect(geometry.labelCollisions, 'The unified schematic must keep rendered names clear').toEqual([])
  expect(geometry.connectionCollisions, 'Composed paths must avoid names and unrelated state markers').toEqual([])
  expect(geometry.clippedLabels, 'Every unified body label must fit in the map').toEqual([])
  expect(geometry.occupiedWidth, 'Visible states, names and headings should fill the projected canvas').toBeGreaterThan(geometry.projectedWidth * .9)
  expect(geometry.occupiedHeight).toBeGreaterThan(geometry.projectedHeight * .8)
  expect(geometry.horizontalSpan, 'State markers should retain their native spread within the canvas').toBeGreaterThan(geometry.projectedWidth * .85)
  expect(geometry.projectedArea, 'The projected canvas should occupy at least half the map viewport').toBeGreaterThanOrEqual(geometry.viewportArea * .5)
  for (const edge of geometry.activeEdges) {
    expect(edge.finite, edge.id).toBe(true)
    expect(edge.length, edge.id).toBeGreaterThan(0)
    expect(edge.endpointGap, `${edge.id} connects its actual states`).toBeLessThan(.1)
  }
  return geometry
}

for (const { config, ...viewport } of desktopCases) {
  test(`uses the desktop width for ${config.name} at ${viewport.width}×${viewport.height}`, async ({ page }, testInfo) => {
    await page.setViewportSize(viewport)
    await configuration(page, config.name)
    await view(page, 'All systems')
    await expect(overview(page)).toHaveAttribute('data-map-presentation', 'overview')
    await expect(page.locator('[data-node-id]')).toHaveCount(config.nodes)
    await expect(overview(page).locator('[data-map-panel]')).toHaveCount(2)
    for (const id of ['kerbol', kcalbelohSystemViewId]) {
      await expect(overview(page).locator(`[data-map-panel="${id}"]`)).toHaveCount(1)
    }
    await expect(overview(page).locator('[data-map-panel="kerbol"] > text')).toBeVisible()
    await expect(overview(page).locator('[data-body-label="kcalbeloh:kcalbeloh"]')).toHaveText(/^Kcalbeloh system/)
    await statesFit(page)
    await pageFits(page)
    await page.evaluate(() => document.fonts.ready)
    await gatewayAvoidsText(page)
    await expect(page.locator('[data-route-edge="true"]')).toHaveCount(0)
    const rendered = await composedGeometry(page, config)
    if (viewport.width === 2560) {
      expect(rendered.minimumDiameter).toBeGreaterThanOrEqual(config.id === 'opm' ? 36 : 38)
      expect(rendered.minimumLabelFontSize).toBeGreaterThanOrEqual(14)
    }
    if (viewport.width === 2560 && testInfo.project.name === 'desktop') {
      await page.screenshot({ path: `/tmp/kcalbeloh-overview-${config.id}-2560.png`, animations: 'disabled' })
    }

    // A map click followed by keyboard selection must keep the chosen
    // overview open and calculate the same full-graph mission.
    await state(page, 'kcalbeloh:suluco:surface').click()
    await expect(overview(page)).toBeVisible()
    await state(page, 'kcalbeloh:tot:surface').focus()
    await state(page, 'kcalbeloh:tot:surface').press('Enter')
    await expect(page.getByTestId('route-total')).toHaveText('3,931 m/s')
    await expect(overview(page)).toBeVisible()
    await expect(state(page, 'kcalbeloh:tot:surface')).toHaveAttribute('aria-pressed', 'true')
    await expect(page.locator('[data-route-edge="true"]')).toHaveCount(3)
    await expect(page.locator('[data-unpriced-id="kcalbeloh:wormhole"]')).toHaveCount(1)
    await composedGeometry(page, config)
    await statesFit(page)
    await pageFits(page)

    if (viewport.width === 2560 && testInfo.project.name === 'desktop') {
      await page.screenshot({ path: `/tmp/kcalbeloh-overview-${config.id}-2560-route.png`, animations: 'disabled' })
    }
    await view(page, 'Sunorc')
    await expect(page.getByTestId('route-total')).toHaveText('3,931 m/s')
    await expect(page.locator('[data-map-region]')).toHaveAttribute('data-map-region', 'sunorc')
    await expect(page.locator('[data-map-panel]')).toHaveCount(0)
  })
}

for (const config of configurations) {
  test(`stacks the ${config.name} overview when the phone toolbar collapses`, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 740 })
    await page.addStyleTag({ content: '#root > :first-child { padding-top: 24px; padding-bottom: 20px; }' })
    await configuration(page, config.name)
    await view(page, 'All systems')
    const map = overview(page)
    await expect(map).toHaveAttribute('data-map-mode', 'phone')
    // The persistent navigation and disclosure row now reserve 66 more
    // pixels than the old dock. Test both sides of the available-map threshold.
    await page.setViewportSize({ width: 390, height: 886 })
    await expect(map).toHaveAttribute('data-map-mode', 'phone-stacked')
    await expect(map.locator('[data-map-panel] text')).toHaveText(['Kerbol system', 'Kcalbeloh system'])
    await expect(map.getByText('Wormhole', { exact: true })).toBeVisible()
    await expect(map.locator('[data-node-id]')).toHaveCount(config.nodes)
    expect(await map.evaluate(svg => {
      const toolbar = svg.parentElement!.querySelector('[data-map-controls]')!.getBoundingClientRect()
      return [...svg.querySelectorAll('[data-map-panel] text')].some(text => {
        const box = text.getBoundingClientRect()
        return box.right > toolbar.left && box.left < toolbar.right && box.bottom > toolbar.top && box.top < toolbar.bottom
      })
    })).toBe(false)
    await statesFit(page)
    await pageFits(page)
  })

  test(`fits a wider, selectable ${config.name} overview on a phone`, async ({ page }, testInfo) => {
    await page.setViewportSize({ width: config.id === 'stock' ? 375 : 390, height: config.id === 'stock' ? 680 : 740 })
    await page.addStyleTag({ content: '#root > :first-child { padding-top: 24px; padding-bottom: 20px; }' })
    await configuration(page, config.name)
    await view(page, 'All systems')
    const map = overview(page)
    await expect(map).toHaveAttribute('data-map-mode', 'phone')
    await expect(map.locator('[data-map-panel] text')).toHaveText(['Kerbol system', 'Kcalbeloh system'])
    await expect(map.getByText('Wormhole', { exact: true })).toBeVisible()
    await expect(map.locator('[data-node-id]')).toHaveCount(config.nodes)
    const geometry = await map.evaluate(element => {
      const svg = element as SVGSVGElement
      const viewport = svg.getBoundingClientRect()
      const occupiedWidth = Number(svg.dataset.mapLayoutWidth) * svg.getScreenCTM()!.a
      const hitAreas = [...svg.querySelectorAll('[data-node-id] > rect')].map(rect => rect.getBoundingClientRect())
      return {
        widthFraction: occupiedWidth / viewport.width,
        clipped: hitAreas.some(box => box.left < viewport.left - 1 || box.right > viewport.right + 1
          || box.top < viewport.top - 1 || box.bottom > viewport.bottom + 1),
        overlaps: hitAreas.some((box, index) => hitAreas.slice(index + 1).some(other =>
          Math.min(box.right, other.right) - Math.max(box.left, other.left) > .1
          && Math.min(box.bottom, other.bottom) - Math.max(box.top, other.top) > .1)),
      }
    })
    expect(geometry.widthFraction).toBeGreaterThan(.8)
    expect(geometry.clipped).toBe(false)
    expect(geometry.overlaps).toBe(false)
    const start = state(page, 'stock:kerbin:surface')
    const finish = state(page, 'kcalbeloh:sera:surface')
    await expect(map.locator('[data-unpriced-id="kcalbeloh:wormhole"]')).toHaveAttribute('d', /L/)
    for (const node of [start, finish]) {
      if (testInfo.project.use.hasTouch) await node.tap()
      else await node.click()
      await expect(node).toHaveAttribute('aria-pressed', 'true')
    }
    await button(page, 'Link allowances').click()
    const editor = page.getByRole('dialog', { name: 'Link allowances', exact: true })
    await editor.getByRole('spinbutton', { name: `Forward allowance for ${config.gateway} low orbit ↔ Sera low orbit via wormhole` }).fill('1000')
    await editor.getByRole('button', { name: 'Apply', exact: true }).click()
    await expect(page.getByTestId('route-total')).toHaveText(config.outbound)
    await expect(map.locator('[data-edge-id="allowance:kcalbeloh:wormhole:forward"]')).toHaveCount(1)
    const fitted = await map.getAttribute('viewBox')
    await button(page, 'Zoom in').click()
    await expect(map).not.toHaveAttribute('viewBox', fitted!)
    await button(page, 'Fit map to view').click()
    await expect(map).toHaveAttribute('viewBox', fitted!)
    await expect(page.getByTestId('route-total')).toHaveText(config.outbound)
    await pageFits(page)
    await view(page, 'Kerbol system')
    await expect(page.getByRole('group', { name: 'Kerbol system Delta-V state map', exact: true })).toHaveAttribute('data-map-presentation', 'branching')
    await expect(page.getByTestId('route-total')).toHaveText(config.outbound)
  })

  test(`keeps ${config.name} cross-system routes unavailable until their directional allowances are entered`, async ({ page }) => {
    await page.setViewportSize({ width: 1920, height: 1080 })
    await configuration(page, config.name)
    await view(page, 'All systems')
    await button(page, 'Choose origin').click()
    await state(page, 'stock:kerbin:surface').click()
    await state(page, 'kcalbeloh:sera:surface').click()
    await expect(page.getByTestId('route-total')).toHaveCount(0)
    await expect(page.locator('[data-route-edge="true"]')).toHaveCount(0)
    const gatewayPath = await page.locator('[data-unpriced-id="kcalbeloh:wormhole"]').getAttribute('d')
    await gatewayAvoidsText(page)

    const editor = page.getByRole('dialog', { name: 'Link allowances', exact: true })
    const label = `${config.gateway} low orbit ↔ Sera low orbit via wormhole`
    await button(page, 'Link allowances').click()
    await editor.getByRole('spinbutton', { name: `Forward allowance for ${label}`, exact: true }).fill('1000')
    await editor.getByRole('button', { name: 'Apply', exact: true }).click()
    await expect(editor).toBeHidden()
    await expect(page.getByTestId('route-total')).toHaveText(config.outbound)
    await expect(overview(page)).toHaveAttribute('data-map-presentation', 'overview')
    await expect(page.locator('[data-node-id]')).toHaveCount(config.nodes)
    await expect(page.locator('[data-route-edge="true"]')).toHaveCount(7)
    const forward = '[data-route-edge="true"][data-edge-id="allowance:kcalbeloh:wormhole:forward"]'
    await expect(page.locator(forward)).toHaveCount(1)
    await expect(page.locator(forward)).toHaveAttribute('d', gatewayPath!)
    await expect(page.locator('[data-unpriced-id="kcalbeloh:wormhole"]')).toHaveCount(0)
    await gatewayAvoidsText(page, forward)
    await composedGeometry(page, config)

    await missionModeButton(page, 'return-only').click()
    await expect(page.getByTestId('route-total')).toHaveCount(0)
    await expect(page.locator('[data-route-edge="true"]')).toHaveCount(0)
    await button(page, 'Link allowances').click()
    await editor.getByRole('spinbutton', { name: `Reverse allowance for ${label}`, exact: true }).fill('2000')
    await editor.getByRole('button', { name: 'Apply', exact: true }).click()
    await expect(editor).toBeHidden()
    // The default atmosphere plan keeps Kerbin's reentry allowance at zero.
    await expect(page.getByTestId('route-total')).toHaveText(config.inbound)
    await expect(page.locator('[data-route-edge="true"]')).toHaveCount(7)
    const reverse = '[data-route-edge="true"][data-edge-id="allowance:kcalbeloh:wormhole:reverse"]'
    await expect(page.locator(reverse)).toHaveCount(1)
    await gatewayAvoidsText(page, reverse)
    await composedGeometry(page, config)
    await missionModeButton(page, 'round-trip').click()
    await expect(page.getByTestId('route-total')).toHaveText(config.roundTrip)
    await expect(page.locator(forward)).toHaveCount(1)
    await expect(page.locator(reverse)).toHaveCount(1)
    await expect(state(page, 'stock:kerbin:surface')).toHaveAttribute('aria-pressed', 'true')
    await expect(state(page, 'kcalbeloh:sera:surface')).toHaveAttribute('aria-pressed', 'true')
    await composedGeometry(page, config)
    await statesFit(page)
    await pageFits(page)
  })

  for (const viewport of [{ width: 320, height: 568 }, { width: 667, height: 375 }, { width: 700, height: 900 }]) {
    test(`keeps all states in the compact ${config.name} map at ${viewport.width}×${viewport.height}`, async ({ page }) => {
      await page.setViewportSize(viewport)
      await configuration(page, config.name)
      await view(page, 'All systems')
      await expect(overview(page)).toBeVisible()
      await expect(page.locator('[data-node-id]')).toHaveCount(config.nodes)
      await expect(overview(page)).toHaveAttribute('data-map-presentation', viewport.width === 320 ? 'overview' : 'generated')
      await expect(page.locator('[data-map-panel]')).toHaveCount(viewport.width === 320 ? 2 : 0)
      await statesFit(page)
      await pageFits(page)
      await view(page, 'Sunorc')
      await expect(state(page, 'kcalbeloh:suluco:surface')).toBeVisible()
      await statesFit(page)
      await pageFits(page)
    })
  }
}

test('keeps Rouqea selectable beside the controls after compact map reflow and reveal', async ({ page, hasTouch, browserName }) => {
  await page.setViewportSize({ width: 320, height: 640 })
  await configuration(page, 'Stock + Kcalbeloh')
  await view(page, 'Kcalbeloh')
  await state(page, 'kcalbeloh:kcalbeloh:reference').click()
  const viewport = page.locator('[data-map-viewport]')
  const target = state(page, 'kcalbeloh:rouqea:orbit')
  await expect(viewport.locator('[data-map-controls] button')).toHaveCount(hasTouch ? 4 : 3)

  async function expectFit(height: number, touch: boolean) {
    const sample = () => target.evaluate((element, touch) => {
      const svg = element.closest('svg')!
      const map = svg.getBoundingClientRect()
      const toolbar = svg.parentElement!.querySelector('[data-map-controls]')!.getBoundingClientRect()
      // The DOM can resize before the camera observer runs. In this region the
      // three buttons fit a clear corner, while four reserve the right edge
      // up to the toolbar's 6 px gutter. The viewBox spans the entire SVG.
      const usableWidth = touch ? toolbar.left - map.left - 6 : map.width
      const scale = Math.min(usableWidth / Number(svg.dataset.mapLayoutWidth), map.height / Number(svg.dataset.mapLayoutHeight))
      const viewBox = svg.getAttribute('viewBox')!
      const values = viewBox.split(' ').map(Number)
      const circle = element.querySelector('.state-circle')!.getBoundingClientRect()
      const box = element.getBoundingClientRect()
      const hit = document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2)
      return {
        viewBox,
        height: map.height,
        visible: toolbar.left >= map.left && toolbar.top >= map.top && toolbar.bottom <= map.bottom && toolbar.right <= map.right,
        diameter: circle.width > (map.height >= 98 ? 10 : 6),
        finite: values.every(Number.isFinite),
        current: values[2] === map.width / scale && values[3] === map.height / scale,
        reachable: element.contains(hit),
      }
    }, touch)
    // Keep the exact attribute from the successful sample, without a second DOM read.
    let snapshot = ''
    await expect.poll(async () => {
      const { viewBox, ...checks } = await sample()
      snapshot = viewBox
      return checks
    }).toEqual({ height, visible: true, diameter: true, finite: true, current: true, reachable: true })
    return snapshot
  }

  // Recreate the available plot height independent of platform font metrics.
  const finalHeight = 101.546875
  let fitted = ''
  for (const height of [85.953125, 98, 100, 102, finalHeight]) {
    await viewport.evaluate((host, h) => { host.style.height = h + 'px' }, height)
    fitted = await expectFit(height, hasTouch)
  }
  await viewport.evaluate(host => { host.style.display = 'none' })
  await expect(viewport).toBeHidden()
  await viewport.evaluate(host => { host.style.removeProperty('display') })
  await expect(viewport.locator('svg[data-map-presentation]')).toHaveAttribute('viewBox', fitted)
  const cdp = browserName === 'chromium' ? await page.context().newCDPSession(page) : null
  if (cdp) {
    // Removing the fourth button leaves the two-row grid's outer size unchanged.
    // A change in capability alone must reclaim the clear three-button corner.
    for (const enabled of [!hasTouch, hasTouch]) {
      await cdp.send('Emulation.setTouchEmulationEnabled', { enabled })
      await expect(viewport.locator('[data-map-controls] button')).toHaveCount(enabled ? 4 : 3)
      await expect(viewport.locator('[data-map-controls]')).toHaveCSS('display', enabled ? 'grid' : 'flex')
      await expectFit(finalHeight, enabled)
    }
    await expect(viewport.locator('svg[data-map-presentation]')).toHaveAttribute('viewBox', fitted)
  }
  await target.click()
  await expect(target).toHaveAttribute('aria-pressed', 'true')
  // Detaching the emulation session can itself switch Chromium back to fine input.
  await cdp?.detach()
})
