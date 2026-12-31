import { activateLauncher, expectMapLauncher } from './helpers/mapActions'
import { inspectAt } from './helpers/contextBody'
import { expect, test, type Locator, type Page } from '@playwright/test'
import { opmKcalbelohPack } from '../src/data/kcalbeloh'
import { createPlanetarySystem } from '../src/data/planetarySystem'
import { rssPack } from '../src/data/rss'
import { stockPack } from '../src/data/stock'
import { captureWorkingDraft } from '../src/planning/snapshots'
import { defaultMission, defaultRadio, defaultSignalLoadout, defaultSignals } from '../src/planning/state'
import { relayPlane, relayRegion } from '../src/utils/orbitalRelay'
import { accessWorkingRecord as working } from './fixtures/workingRecords'

const map = (page: Page) => page.getByTestId('signal-orbit-map')
const node = (page: Page, id: string) => map(page).locator(`[data-chain-node="${id}"]`)
const jool = (page: Page) => map(page).locator('[data-signal-map-body="stock:jool"]')
const trigger = (page: Page) => page.locator('[data-map-actions]')
const panel = (page: Page) => page.locator('[role="dialog"][data-context-panel]')
const command = (page: Page, name: string) => panel(page).getByRole('button', { name, exact: true })
const orbitalSlot = 'current:orbits-v2'
const record = (page: Page) => working(page, undefined, undefined, orbitalSlot)
const saved = async (page: Page) => (await record(page))?.draft.inputs.signals

// Use the planner's validator and the real working slot. Only the starting
// plan is seeded, including asymmetric antenna assignments for reversal.
async function restore(page: Page, phases = [-90], pack = stockPack) {
  const { signalBodies, catalog } = createPlanetarySystem(pack)
  const signals = defaultSignals(signalBodies, pack.transferHubBodyId, null, 'date')
  if (phases.length) {
    const region = relayRegion(catalog.bodies, [signals.aId, signals.bId])
    if ('error' in region) throw new Error(region.error)
    signals.pathMode = 'forced'
    signals.savedBDraft = { ...defaultSignalLoadout, selection: 'hg-5' }
    signals.relays = phases.map((degrees, index) => ({
      id: index + 1, kind: 'orbit',
      orbit: { systemId: pack.id, parentId: region.parent.id, plane: relayPlane,
        radiusM: 17e9, phaseRad: degrees * Math.PI / 180, epochS: 0 },
    }))
    signals.relayLoadouts = new Map(signals.relays.map(({ id }) =>
      [id, { ...defaultSignalLoadout, selection: id === 1 ? 'ra-100' : 'ra-15' }]))
  }
  const captured = await captureWorkingDraft({ mission: defaultMission(pack, true), radio: defaultRadio(pack.id), signals })
  if (captured.status !== 'valid') throw new Error('Invalid Signals fixture for ' + pack.id)
  const seed = { version: 1, revision: 'seed', createdAt: 1, updatedAt: 1, draft: captured.value }
  await page.goto('/favicon.svg')
  await working(page, seed, undefined, phases.length ? orbitalSlot : 'current')
  await page.goto('/signals')
  await expect(page.getByRole('banner')).toBeVisible()
  await expect(map(page)).toHaveAttribute('data-scope', 'path')
  await expect(node(page, 'a')).toHaveAttribute('data-signal-map-body', signals.aId)
  await expect(page.getByTestId('signal-inspection')).toHaveAttribute('data-parameter', '0')
  await expectMapLauncher(trigger(page), !!test.info().project.use.hasTouch)
  return seed
}

async function system(page: Page) {
  await page.getByRole('button', { name: 'System', exact: true }).click()
  await expect(map(page)).toHaveAttribute('data-scope', 'system')
  await map(page).scrollIntoViewIfNeeded()
}

async function subject(page: Page, name: string, key: string) {
  await expect(panel(page)).toHaveAccessibleName(name)
  await expect(page.locator('[data-action-target]')).toHaveAttribute('data-action-target', key)
  // The dialog deliberately hides the background from the accessibility tree.
  await expect(trigger(page)).toHaveAttribute('aria-label', 'Actions for ' + name)
  await expect(trigger(page)).toHaveAttribute('aria-expanded', 'true')
}

// Find an exposed point inside this circle before opening the backdrop.
// In System the center of Kerbin can also be inside Eve's hit area.
async function exposed(marker: Locator) {
  return marker.evaluate(element => {
    const circle = element.querySelector('circle')!.getBoundingClientRect()
    const others = Array.from(element.closest('svg')!.querySelectorAll('[data-signal-map-body]'))
      .filter(el => el !== element).map(el => el.querySelector('circle')!.getBoundingClientRect())
    for (const [dx, dy] of [[0, 0], [-8, -5], [8, 5], [0, 9], [0, -9], [9, 0], [-9, 0]] as const) {
      const x = Math.round(circle.left + circle.width / 2 + dx)
      const y = Math.round(circle.top + circle.height / 2 + dy)
      if (element.contains(document.elementFromPoint(x, y)) && others.every(other =>
        Math.hypot(x - other.left - other.width / 2, y - other.top - other.height / 2) > other.width / 2 + 1)) return { x, y }
    }
    throw new Error('Expected an exposed marker for ' + element.getAttribute('aria-label'))
  })
}

test('rapid System retargeting leaves the inspected orbital relay, date, camera and draft intact', async ({ page }) => {
  // Give all three markers room outside the open dialog in both browser projects.
  await page.setViewportSize({ width: 1440, height: 900 })
  const seed = await restore(page)
  await system(page)
  const relay = node(page, 'relay:1')
  await relay.press('Enter')
  await expect(relay).toHaveAttribute('aria-pressed', 'true')
  const camera = await map(page).getAttribute('data-camera')
  const url = page.url()
  const first = await exposed(relay)
  const second = await exposed(node(page, 'a'))
  const third = await exposed(jool(page))
  const right = { button: 'right' } as const
  await page.mouse.click(first.x, first.y, right)
  await subject(page, 'Orbital relay 1', 'relay:1')
  await expect(command(page, 'Edit orbit')).toBeVisible()
  await page.mouse.click(second.x, second.y, right)
  await subject(page, 'Kerbin', 'a')
  await expect(command(page, 'Reverse route')).toBeVisible()
  await page.mouse.click(third.x, third.y, right)
  await subject(page, 'Jool', 'stock:jool')
  await expect(command(page, 'Reverse route')).toHaveCount(0)
  await expect(command(page, 'Close actions')).toBeFocused()
  await command(page, 'Add body relay').click()
  await expect(panel(page)).toContainText('Jool')
  await command(page, 'Cancel').click()
  await expect(command(page, 'Add body relay')).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(jool(page)).toBeFocused()
  await expect(page.locator('[data-action-target]')).toHaveCount(0)
  await expect(relay).toHaveAttribute('aria-pressed', 'true')
  await expect(trigger(page)).toHaveAccessibleName('Actions for Orbital relay 1')
  await expect(map(page)).toHaveAttribute('data-camera', camera!)
  await expect(page.getByTestId('signal-inspection')).toHaveAttribute('data-parameter', '0')
  expect(page.url()).toBe(url)
  expect(await record(page)).toEqual(seed)
})

test('Path picker inspects a relay and hands off to the existing orbit editor without committing a cancelled edit', async ({ page }, info) => {
  const seed = await restore(page)
  const relay = node(page, 'relay:1')
  const activate = (item: Locator) => info.project.use.hasTouch ? item.tap() : item.press('Enter')
  await activate(trigger(page))
  await expect(trigger(page)).toHaveAttribute('aria-pressed', 'true')
  await activate(info.project.use.hasTouch ? relay.locator('circle').first() : relay)
  await subject(page, 'Orbital relay 1', 'relay:1')
  await activate(command(page, 'Inspect'))
  await expect(relay).toHaveAttribute('aria-pressed', 'true')
  await activate(trigger(page))
  await subject(page, 'Orbital relay 1', 'relay:1')
  await activate(command(page, 'Edit orbit'))
  await expect(panel(page)).toHaveCount(0)
  const radius = page.getByRole('textbox', { name: 'Orbital radius (Gm)' })
  await expect(radius).toHaveValue('17')
  await radius.fill('18')
  await expect(page.getByTestId('orbital-relay-preview')).toBeVisible()
  await radius.press('Escape')
  await expect(radius).toHaveCount(0)
  await expect(relay).toHaveAttribute('data-y-m', '-17000000000')
  expect(await record(page)).toEqual(seed)
})

test('reverses authored assignments and removes the intended relay by ID after the order changes', async ({ page }) => {
  const seed = await restore(page, [-90, 85])
  const original = seed.draft.inputs.signals!
  const revisions = await page.evaluateHandle(() => {
    const notices: string[] = []
    const channel = new BroadcastChannel('ksp-deltav:working-plan-change')
    channel.onmessage = event => notices.push(event.data)
    return notices
  })
  await node(page, 'a').press('Shift+F10')
  await command(page, 'Reverse route').click()
  await expect(panel(page)).toContainText('Duna')
  await expect(panel(page)).toContainText('Kerbin')
  expect(await record(page)).toEqual(seed)
  await command(page, 'Apply').click()
  await expect.poll(() => saved(page)).toMatchObject({
    receivingEndpoint: 'a', aId: original.aId, bId: original.bId, relays: original.relays.toReversed(),
    savedADraft: original.savedADraft, savedBDraft: original.savedBDraft, relayLoadouts: original.relayLoadouts,
  })
  const reversed = await record(page)
  await node(page, 'relay:1').press('ContextMenu')
  await subject(page, 'Orbital relay 2', 'relay:1')
  await command(page, 'Remove relay').click()
  await expect(command(page, 'Cancel')).toBeFocused()
  await expect(panel(page)).toContainText('RA-100')
  await command(page, 'Cancel').click()
  expect(await record(page)).toEqual(reversed)
  await command(page, 'Remove relay').click()
  await command(page, 'Apply').click()
  await expect.poll(() => saved(page)).toEqual({
    ...reversed!.draft.inputs.signals, relays: original.relays.slice(1), relayLoadouts: original.relayLoadouts.slice(1),
  })
  await expect(node(page, 'relay:1')).toHaveCount(0)
  await expect(node(page, 'relay:2')).toBeVisible()
  const removed = await record(page)
  await expect.poll(() => revisions.jsonValue()).toEqual([reversed!.revision, removed!.revision])
})

test('overlapping Path relays require a choice and pass only the chosen marker to inspection', async ({ page }) => {
  const seed = await restore(page, [-90, -89])
  const first = node(page, 'relay:1')
  const second = node(page, 'relay:2')
  const marker = second.locator('circle').first()
  await marker.scrollIntoViewIfNeeded()
  const rect = (await marker.boundingBox())!
  await page.mouse.click(rect.x + rect.width / 2, rect.y + rect.height / 2, { button: 'right' })
  await expect(panel(page)).toHaveAccessibleName('Choose a target')
  await expect(command(page, 'Orbital relay 1')).toBeVisible()
  await command(page, 'Orbital relay 2').click()
  await subject(page, 'Orbital relay 2', 'relay:2')
  await command(page, 'Inspect').click()
  await expect(second).toHaveAttribute('aria-pressed', 'true')
  await expect(first).toHaveAttribute('aria-pressed', 'false')
  expect(await record(page)).toEqual(seed)
})

test('full chains explain capacity and a newer working revision invalidates pending removal', async ({ page }) => {
  const seed = await restore(page, [-90, 85, 145])
  // Open the other tab first. Losing window focus would itself dismiss the panel.
  const tab = await page.context().newPage()
  await tab.goto('/favicon.svg')
  await page.bringToFront()
  await system(page)
  await jool(page).press('Shift+F10')
  await expect(command(page, 'Add body relay')).toHaveAttribute('aria-disabled', 'true')
  await expect(command(page, 'Add body relay')).toHaveAccessibleDescription(/three|3/i)
  await page.keyboard.press('Escape')
  await node(page, 'relay:1').press('Shift+F10')
  await command(page, 'Remove relay').click()
  await expect(command(page, 'Apply')).toBeVisible()
  const update = { ...seed, revision: 'other-tab', updatedAt: 2 }
  await working(tab, update, undefined, orbitalSlot)
  await tab.evaluate(revision => {
    const channel = new BroadcastChannel('ksp-deltav:working-plan-change')
    channel.postMessage(revision)
    channel.close()
  }, update.revision)
  await expect(panel(page)).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Load saved plan' })).toBeVisible()
  expect(await record(page)).toEqual(update)
})

for (const [pack, name] of [[opmKcalbelohPack, 'Kerbin'], [rssPack, 'Earth']] as const) {
  test('System body information uses the active ' + pack.id + ' identity without changing the route', async ({ page }) => {
    const seed = await restore(page, [], pack)
    await system(page)
    const camera = await map(page).getAttribute('data-camera')
    await node(page, 'a').press('Shift+F10')
    await subject(page, name, 'a')
    await command(page, 'View body information').click()
    const summary = page.getByRole('dialog', { name: 'Body information for ' + name, exact: true })
    await expect(summary).toBeVisible()
    await expect(panel(page)).toHaveCount(0)
    await page.keyboard.press('Escape')
    await expect(summary).toHaveCount(0)
    await expect(map(page)).toHaveAttribute('data-camera', camera!)
    await expect(map(page)).toHaveAttribute('data-scope', 'system')
    expect(await working(page)).toEqual(seed)
  })
}

test('uses the Setup antenna editor for the chosen relay, preserving all authored settings until an edit', async ({ page }) => {
  const seed = await restore(page)
  await node(page, 'relay:1').press('Shift+F10')
  await command(page, 'Change antenna').click()
  const antenna = page.locator('#signal-relay-editor-1 [role="combobox"]')
  await expect(antenna).toBeVisible()
  await expect(antenna).toBeFocused()
  await expect(antenna).toContainText('RA-100')
  await expect(panel(page)).toHaveCount(0)
  expect(await record(page)).toEqual(seed)
})

test('applies exactly the chosen System body before the receiver and preserves orbital assignments', async ({ page }) => {
  const seed = await restore(page)
  await system(page)
  const relay = node(page, 'relay:1')
  await relay.press('Enter')
  await activateLauncher(trigger(page), !!test.info().project.use.hasTouch)
  await subject(page, 'Orbital relay 1', 'relay:1')
  await command(page, 'Choose another target').click()
  await expect(trigger(page)).toHaveAttribute('aria-pressed', 'true')
  await jool(page).press('Enter')
  await subject(page, 'Jool', 'stock:jool')
  await command(page, 'Add body relay').click()
  await expect(panel(page)).toContainText('Orbital relay 1 → Jool → Duna')
  expect(await record(page)).toEqual(seed)
  await command(page, 'Apply').click()
  const original = seed.draft.inputs.signals!
  await expect.poll(() => saved(page)).toEqual({
    ...original, relays: [...original.relays, { id: 2, kind: 'body', bodyId: 'stock:jool' }],
  })
  await expect(node(page, 'relay:2')).toHaveAttribute('data-signal-map-body', 'stock:jool')
  await expect(relay).toHaveAttribute('aria-pressed', 'true')
})

test('sets the reversed receiver in slot A without swapping its loadout or modifying slot B', async ({ page }) => {
  await restore(page)
  await node(page, 'a').press('Shift+F10')
  await command(page, 'Reverse route').click()
  await command(page, 'Apply').click()
  await expect.poll(async () => (await saved(page))?.receivingEndpoint).toBe('a')
  const reversed = await saved(page)
  await system(page)
  await jool(page).press('Shift+F10')
  await command(page, 'Set receiver').click()
  await expect(panel(page)).toContainText('Duna → Orbital relay 1 → Jool')
  await expect(panel(page)).toContainText('RA-100')
  await command(page, 'Apply').click()
  await expect.poll(() => saved(page)).toEqual({ ...reversed, aId: 'stock:jool' })
})

test('rejects a singular projection, then targets the live relay after a keyboard pan and a wheel zoom', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 })
  const seed = await restore(page)
  const relay = node(page, 'relay:1')
  const first = await exposed(relay)
  const projection = await map(page).evaluateHandle(el => {
    const svg = el as unknown as SVGSVGElement
    const original = svg.getScreenCTM
    svg.getScreenCTM = () => new DOMMatrix().scale(0)
    return () => { svg.getScreenCTM = original }
  })
  await page.mouse.click(first.x, first.y, { button: 'right' })
  await expect(panel(page)).toHaveCount(0)
  await projection.evaluate(restoreMatrix => restoreMatrix())
  const start = await map(page).getAttribute('data-camera')
  await map(page).press('ArrowRight')
  await expect(map(page)).not.toHaveAttribute('data-camera', start!)
  const moved = await exposed(relay)
  expect(moved.x).toBeGreaterThan(first.x)
  const panned = await map(page).getAttribute('data-camera')
  await page.mouse.move(moved.x, moved.y)
  await page.mouse.wheel(0, -90)
  await expect(map(page)).not.toHaveAttribute('data-camera', panned!)
  const zoomed = await map(page).getAttribute('data-camera')
  const last = await exposed(relay)
  await page.mouse.click(last.x, last.y, { button: 'right' })
  await subject(page, 'Orbital relay 1', 'relay:1')
  await page.keyboard.press('Escape')
  await expect(relay).toBeFocused()
  await expect(map(page)).toHaveAttribute('data-camera', zoomed!)
  expect(await record(page)).toEqual(seed)
})

for (const scope of ['Path', 'System']) {
  test('held Signals picker cancels without changing the inspected object in ' + scope, async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 })
    const seed = await restore(page)
    if (scope === 'System') await system(page)
    const relay = node(page, 'relay:1')
    const selected = scope === 'System' ? relay : node(page, 'a')
    const target = scope === 'System' ? jool(page) : relay
    await selected.press('Enter')
    await expect(selected).toHaveAttribute('aria-pressed', 'true')
    const camera = await map(page).getAttribute('data-camera')
    const launcher = trigger(page)
    const { x, y } = await exposed(target)
    for (const key of ['Escape', 'Shift']) {
      await activateLauncher(launcher, !!test.info().project.use.hasTouch)
      await command(page, 'Choose another target').click()
      await expect(launcher).toHaveAttribute('aria-pressed', 'true')
      await page.mouse.move(x, y)
      await page.mouse.down()
      if (key === 'Escape') {
        await page.keyboard.press('Escape')
        await expect(launcher).toHaveAttribute('aria-pressed', 'false')
      } else await page.keyboard.down('Shift')
      await page.mouse.up()
      if (key === 'Shift') await page.keyboard.up('Shift')
      await expect(selected).toHaveAttribute('aria-pressed', 'true')
      await expect(target).toHaveAttribute('aria-pressed', 'false')
      await expect(map(page)).toHaveAttribute('data-camera', camera!)
      expect(await record(page)).toEqual(seed)
      await expect(panel(page)).toHaveCount(0)
      await expect(launcher).toHaveAttribute('aria-pressed', 'false')
      await expect(launcher).toBeFocused()
    }
    await page.mouse.click(x, y)
    await expect(target).toHaveAttribute('aria-pressed', 'true')
    expect(await record(page)).toEqual(seed)
  })
}

test('anchors body inspection to Path and System markers without losing the relay', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  const seed = await restore(page)
  const relay = node(page, 'relay:1')
  await relay.press('Enter')
  for (const scope of ['Path', 'System']) {
    if (scope === 'System') await system(page)
    const target = scope === 'System' ? jool(page) : node(page, 'a')
    const camera = await map(page).getAttribute('data-camera')
    const point = await exposed(target)
    await page.mouse.click(point.x, point.y, { button: 'right' })
    const card = await inspectAt(page, scope === 'System' ? 'Jool' : 'Kerbin', point)
    await page.keyboard.press('Escape')
    await expect(card).toHaveCount(0)
    await expect(target).toBeFocused()
    await expect(relay).toHaveAttribute('aria-pressed', 'true')
    await expect(map(page)).toHaveAttribute('data-camera', camera!)
    expect(await record(page)).toEqual(seed)
  }
})

test('a System overlap returns body information to the chosen marker', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  const seed = await restore(page)
  await system(page)
  const kerbin = node(page, 'a')
  const eve = map(page).locator('[data-signal-map-body="stock:eve"]')
  const [a, b] = await Promise.all([kerbin, eve].map(item => item.locator('circle').first().boundingBox()))
  const x = (a!.x + b!.x) / 2 + 13
  const y = (a!.y + b!.y) / 2 + 13
  expect(Math.hypot(a!.x - b!.x, a!.y - b!.y)).toBeLessThan(25)
  await page.mouse.click(x, y, { button: 'right' })
  await expect(panel(page)).toHaveAccessibleName('Choose a target')
  await expect(command(page, 'Kerbin')).toBeVisible()
  await command(page, 'Eve').click()
  await subject(page, 'Eve', 'stock:eve')
  await command(page, 'View body information').click()
  await expect(page.getByRole('dialog', { name: 'Body information for Eve' })).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(eve).toBeFocused()
  expect(await record(page)).toEqual(seed)
})
