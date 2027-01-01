import { planetarySystem, switchBaseSystem, manageOption } from './helpers/planetarySystem'
import { expect, test } from './fixtures/returningPlayer'

const routes = [
  { name: 'Stock', from: 'stock:kerbin:surface', to: 'stock:mun:surface', count: 50, budget: '5,120 m/s' },
  { name: 'OPM', from: 'stock:mun:surface', to: 'opm:tal:surface', count: 96, budget: '7,423 m/s' },
  { name: 'RSS', from: 'rss:earth:surface', to: 'rss:moon:surface', count: 102, budget: '14,660 m/s' },
]

for (const { name, from, to, count, budget } of routes) {
  test(`fits and selects the ${name} portrait branches with the original mission budget`, async ({ page }, testInfo) => {
    await page.setViewportSize({ width: 390, height: 740 })
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.goto('./')
    // Approximate mobile browser chrome and safe-area insets.
    await page.addStyleTag({ content: '#root > :first-child { padding-top: 24px; padding-bottom: 20px; }' })
    const button = (label: string) => page.getByRole('button', { name: label, exact: true })
    const activate = (element: ReturnType<typeof button>) => testInfo.project.use.hasTouch ? element.tap() : element.click()
    await switchBaseSystem(page, name, testInfo.project.use.hasTouch ? 'tap' : 'click')
    const map = page.locator('svg[data-map-presentation]')
    await expect(map).toHaveAttribute('data-map-presentation', 'branching')
    await expect(map.locator('[data-node-id]')).toHaveCount(count)
    const targets = await map.evaluate(svg => {
      const map = svg.getBoundingClientRect()
      const toolbar = svg.parentElement!.querySelector('[data-map-controls]')!.getBoundingClientRect()
      const targets = [...svg.querySelectorAll('[data-node-id] > rect')].map(rect => rect.getBoundingClientRect())
      const circles = [...svg.querySelectorAll('.state-circle')].map(circle => circle.getBoundingClientRect())
      const labels = [...svg.querySelectorAll<SVGTextElement>('[data-body-label]')].map(label => ({ id: label.dataset.bodyLabel, box: label.getBoundingClientRect() }))
      const intersects = (a: DOMRect, b: DOMRect) => Math.min(a.right, b.right) - Math.max(a.left, b.left) > .5
        && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > .5
      return {
        clipped: targets.some(box => box.left < map.left - .5 || box.right > map.right + .5
          || box.top < map.top - .5 || box.bottom > map.bottom + .5),
        overlaps: targets.some((box, index) => targets.slice(index + 1).some(other => intersects(box, other))),
        obstructed: targets.some(box => intersects(box, toolbar)),
        labelsTouchNodes: labels.some(({ box: label }) => circles.some(circle => {
          const x = circle.x + circle.width / 2
          const y = circle.y + circle.height / 2
          const dx = Math.max(label.left - x, x - label.right, 0)
          const dy = Math.max(label.top - y, y - label.bottom, 0)
          return Math.hypot(dx, dy) < circle.width / 2 - .5
        })),
        linesTouchLabels: [...svg.querySelectorAll<SVGPathElement>('[data-connection-id]')].flatMap(path => {
          const related = [path.dataset.from, path.dataset.to].map(id => id?.split(':').slice(0, -1).join(':'))
          const candidates = labels.filter(label => !related.includes(label.id))
          const matrix = path.getScreenCTM()!
          const length = path.getTotalLength()
          for (let offset = 0; offset < length; offset += 2 / matrix.a) {
            const { x, y } = path.getPointAtLength(offset).matrixTransform(matrix)
            const collision = candidates.find(({ box }) => x > box.left + .75 && x < box.right - .75 && y > box.top + .75 && y < box.bottom - .75)
            if (collision) return [`${path.dataset.connectionId} crosses ${collision.id}`]
          }
          return []
        }),
      }
    })
    expect(targets).toEqual({ clipped: false, overlaps: false, obstructed: false, labelsTouchNodes: false, linesTouchLabels: [] })

    const fitted = await map.getAttribute('viewBox')
    const origin = map.locator(`[data-node-id="${from}"]`)
    const destination = map.locator(`[data-node-id="${to}"]`)
    await activate(origin)
    await activate(destination)
    await expect(origin).toHaveAttribute('aria-pressed', 'true')
    await expect(destination).toHaveAttribute('aria-pressed', 'true')
    await expect(page.getByTestId('route-total')).toHaveText(budget)
    await expect(map.locator('[data-route-edge="true"]').first()).toHaveAttribute('d', /L/)
    const offsets = await map.evaluate(svg => [...svg.querySelectorAll<SVGPathElement>('[data-route-edge]')].flatMap(path => {
      const length = path.getTotalLength()
      return [path.dataset.from, path.dataset.to].map((id, index) => {
        const station = [...svg.querySelectorAll<SVGGElement>('[data-node-id]')].find(node => node.dataset.nodeId === id)?.transform.baseVal.getItem(0).matrix
        const point = path.getPointAtLength(index ? length : 0)
        return station ? Math.hypot(station.e - point.x, station.f - point.y) : Infinity
      })
    }))
    expect(Math.max(...offsets)).toBeLessThan(.01)
    await activate(button('Zoom in'))
    await expect(map).not.toHaveAttribute('viewBox', fitted!)
    await activate(button('Fit map to view'))
    await expect(map).toHaveAttribute('viewBox', fitted!)
    await expect(page.getByTestId('route-total')).toHaveText(budget)
  })
}

test('keeps the home capture and landing arrows clear on a narrow phone', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('./')

  const map = page.locator('svg[data-map-presentation]')
  await expect(map).toHaveAttribute('data-map-mode', 'phone')
  const geometry = await map.evaluate(svg => {
    const points = ['encounter', 'orbit', 'surface'].map(kind => {
      const node = svg.querySelector<SVGGElement>(`[data-node-id="stock:kerbin:${kind}"]`)!
      const circle = node.querySelector<SVGCircleElement>('.state-circle')!
      return { y: node.transform.baseVal.getItem(0).matrix.f, radius: circle.r.baseVal.value }
    })
    return { gaps: [points[1]!.y - points[0]!.y, points[2]!.y - points[1]!.y], radii: points.map(point => point.radius) }
  })
  expect(geometry.gaps).toEqual([82.5, 82.5])
  expect(geometry.radii).toEqual([28, 28, 28])

  for (const [edge, status] of [
    ['stock:kerbin:encounter->stock:kerbin:orbit', 'available'],
    ['stock:kerbin:orbit->stock:kerbin:surface', 'enabled'],
  ]) {
    await map.locator(`[data-aerobraking-edge="${edge}"] path`).hover()
    await expect(page.getByRole('tooltip').filter({ hasText: `Atmospheric braking ${status}` })).toBeVisible()
  }
})

const departures = [
  { pack: 'Stock', home: 'stock:kerbin', destination: 'stock:duna:surface' },
  { pack: 'OPM', home: 'stock:kerbin', destination: 'opm:tal:surface' },
  { pack: 'RSS', home: 'rss:earth', destination: 'rss:mars:surface' },
  { pack: 'Stock + Kcalbeloh', home: 'stock:kerbin', destination: 'stock:duna:surface', overview: true },
  { pack: 'OPM + Kcalbeloh', home: 'stock:kerbin', destination: 'opm:tal:surface', overview: true },
]

for (const { pack, home, destination, overview } of departures) {
  test(`keeps the ${pack} crossings and the home departure continuous at high zoom`, async ({ page }, testInfo) => {
    await page.setViewportSize({ width: 390, height: 820 })
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.goto('./')
    await page.addStyleTag({ content: '#root > :first-child { padding-top: 24px; padding-bottom: 20px; }' })
    const button = (name: string) => page.getByRole('button', { name, exact: true })
    const activate = (element: ReturnType<typeof button>) => testInfo.project.use.hasTouch ? element.tap() : element.click()
    if (overview) {
      await activate(planetarySystem(page))
      await activate(manageOption(page))
      await activate(page.getByRole('tab', { name: 'Add-ons' }))
      await activate(button(`Use ${pack}`))
      await activate(page.getByRole('combobox', { name: 'Map view' }))
      await activate(page.getByRole('option', { name: 'All systems', exact: true }))
    } else await switchBaseSystem(page, pack, testInfo.project.use.hasTouch ? 'tap' : 'click')

    const map = page.locator('svg[data-map-presentation]')
    const state = (id: string) => map.locator(`[data-node-id="${id}"]`)
    const hub = `${home}:encounter`
    await expect(map).toHaveAttribute('data-map-presentation', overview ? 'overview' : 'branching')
    await expect(map.locator('[data-map-underpass], [mask]')).toHaveCount(0)
    await activate(state(`${home}:surface`))
    await activate(state(destination))
    await expect(state(destination)).toHaveAttribute('aria-pressed', 'true')
    const route = map.locator(`[data-route-edge][data-from="${hub}"]`)
    await expect(route).toHaveCount(1)
    await expect(map.locator('[data-route-separation]')).toHaveCount(0)
    await expect(route).toHaveAttribute('stroke-opacity', '0.95')
    const total = page.getByTestId('route-total')
    await expect(total).toBeVisible()
    const plannedBudget = await total.innerText()

    const fittedWidth = await map.evaluate(svg => (svg as SVGSVGElement).viewBox.baseVal.width)
    const center = await state(hub).evaluate(station => {
      const matrix = (station as unknown as SVGGElement).getScreenCTM()!
      return { x: matrix.e, y: matrix.f }
    })
    await page.mouse.move(center.x, center.y)
    for (let step = 1; step <= 3; step += 1) {
      // A large input reaches the same camera delta cap at both project pixel ratios.
      await page.mouse.wheel(0, -1000)
      await expect.poll(() => map.evaluate(svg => (svg as SVGSVGElement).viewBox.baseVal.width)).toBeLessThan(fittedWidth / 1.5 ** step)
    }
    const geometry = await map.evaluate((element, { hub, home }) => {
      const svg = element as SVGSVGElement
      const at = (id: string) => svg.querySelector<SVGGElement>(`[data-node-id="${id}"]`)!.transform.baseVal.getItem(0).matrix
      const surface = at(`${home}:surface`), orbit = at(`${home}:orbit`), departure = at(hub)
      const bands = [...svg.querySelectorAll<SVGPathElement>('[data-connection-id]')]
        .filter(path => path.dataset.from === hub || path.dataset.to === hub)
      return { upright: surface.f > orbit.f && orbit.f > departure.f, bands: bands.length }
    }, { hub, home })
    expect(geometry.upright).toBe(true)
    expect(geometry.bands).toBeGreaterThan(4)
    await expect(map.locator('[data-map-underpass], [data-route-separation], [mask]')).toHaveCount(0)
    await expect(total).toHaveText(plannedBudget)
    await expect(route).toHaveAttribute('d', /L/)
    await activate(button('Fit map to view'))
    await expect.poll(() => map.evaluate(svg => (svg as SVGSVGElement).viewBox.baseVal.width)).toBe(fittedWidth)
  })
}
