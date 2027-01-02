// Node 24, two trusted local production builds. See docs/design/PR19H_WELCOME_TOUR.md.
// Intercept every request on a disposable origin. Never serve a directory or contact a site.
import { chromium, expect } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { createHash } from 'node:crypto'
import assert from 'node:assert/strict'

const [v1, v2 = 'dist'] = process.argv.slice(2)
assert(v1, 'Supply the local v1.3.0 dist directory')
const marker = 'ksp-deltav:welcome:v2'
const preference = 'ksp-deltav:relay-planner-mode'
const origin = 'http://127.0.0.1:4218'
const sha = data => createHash('sha256').update(data).digest('hex')
const digest = root => sha(readFileSync(join(root, 'index.html')))
assert.notEqual(digest(v1), digest(v2))
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM })
const button = (page, name) => page.getByRole('button', { name, exact: true })
const dialog = page => page.locator('dialog.tour[open]')
const total = page => page.getByTestId('route-total')
const plans = page => page.getByRole('dialog', { name: 'Manage & Share plans' })
const station = page => page.getByTestId('signal-orbit-map').locator('[data-chain-node="relay:1"]')
const preferences = page => page.evaluate(() => Object.fromEntries(Object.entries(localStorage)))
const writes = page => page.evaluate(() => window.markerWrites)

let build
async function load(page, root, path = '/') {
  build = root
  const response = await page.goto(path)
  assert.equal(sha(await response.body()), sha(readFileSync(join(root, path === '/' ? 'index.html' : 'signals.html'))))
  assert.equal(page.url(), origin + path)
}

async function session(name, run) {
  const page = await browser.newPage({ baseURL: origin, viewport: { width: 1440, height: 900 }, serviceWorkers: 'block' })
  const context = page.context()
  const errors = []
  page.on('pageerror', error => errors.push(String(error)))
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()) })
  await context.route('**/*', route => {
    const url = new URL(route.request().url())
    const file = url.pathname === '/' ? 'index.html' : url.pathname === '/signals' ? 'signals.html' : url.pathname.slice(1)
    if (url.origin !== origin || !/^(?:index\.html|signals\.html|favicon\.svg|assets\/[\w.-]+\.(?:css|js|webp|svg|png|woff2?))$/.test(file))
      return route.abort()
    const headers = {}
    if (file.endsWith('.html')) headers['Content-Security-Policy'] =
      readFileSync(join(build, '_headers'), 'utf8').match(/Content-Security-Policy: (.+)/)[1]
    return route.fulfill({ path: join(build, file), headers })
  })
  await context.tracing.start({ screenshots: true, snapshots: true, sources: true })
  await page.addInitScript(key => {
    window.markerWrites = []
    const put = Storage.prototype.setItem
    Storage.prototype.setItem = function (name, value) {
      put.call(this, name, value)
      if (name === key) window.markerWrites.push([this === localStorage ? 'local' : 'session', value])
    }
  }, marker)
  try {
    const result = await run(page)
    assert.deepEqual(errors, [])
    await context.tracing.stop()
    return result
  } catch (error) {
    const path = join(tmpdir(), 'welcome-' + name + '-' + Date.now() + '.zip')
    await context.tracing.stop({ path })
    console.error('Failure trace', path)
    throw error
  } finally { await context.close() }
}

function state(page) {
  return page.evaluate(() => new Promise((resolve, reject) => {
    const request = indexedDB.open('ksp-deltav:planning')
    request.onupgradeneeded = () => request.transaction.abort()
    request.onblocked = () => reject(new Error('Planning database blocked'))
    request.onerror = () => reject(request.error)
    request.onsuccess = () => {
      const db = request.result
      if (!db.objectStoreNames.contains('working') || !db.objectStoreNames.contains('named')) {
        db.close()
        return reject(new Error('Missing planning store'))
      }
      const tx = db.transaction(['working', 'named'], 'readonly')
      const working = tx.objectStore('working')
      const current = working.get('current')
      const orbital = working.get('current:orbits-v2')
      const named = tx.objectStore('named').getAll()
      tx.oncomplete = () => {
        db.close()
        resolve({ current: current.result, orbital: orbital.result, named: named.result })
      }
      tx.onabort = () => { db.close(); reject(tx.error) }
    }
  }))
}

async function complete(page) {
  const modal = dialog(page)
  const next = modal.locator('.primary')
  await expect(next).toBeFocused()
  const screens = []
  for (let i = 1; i <= 7; i++) {
    await expect(modal.locator('.steps')).toHaveAccessibleName('Step ' + i + ' of 7')
    const img = modal.locator('figure img')
    await img.evaluate(el => el.decode())
    screens.push([await modal.innerText(), await img.getAttribute('src'), await img.getAttribute('alt')])
    await next.click()
  }
  await expect(modal).toHaveCount(0)
  assert.deepEqual(await writes(page), [['local', '1']])
  assert.equal((await preferences(page))[marker], '1')
  return screens
}

async function restored(page) {
  await expect(total(page)).toHaveText('5,376 m/s')
  await expect(dialog(page)).toHaveCount(0)
  await button(page, 'Plans').click()
  await expect(button(page, 'Open Landing')).toBeVisible()
  await expect(plans(page).getByText('Changes since named save')).toBeVisible()
  await button(page, 'Done').click()
  await expect(plans(page)).toBeHidden()
}

try {
  const fresh = await session('clean', async page => {
    await load(page, v2)
    return complete(page)
  })
  await session('upgrade', async page => {
    await load(page, v1)
    const relay = page.getByRole('dialog', { name: 'CommNet relay planner', exact: true })
    await button(page, 'CommNet relay planner').click()
    await button(relay, 'Advanced').click()
    await expect(button(relay, 'Advanced')).toHaveAttribute('aria-pressed', 'true')
    await button(relay, 'Close').click()
    await expect(relay).toBeHidden()
    for (const body of ['kerbin', 'mun']) await page.locator('[data-node-id="stock:' + body + ':surface"]').press('Enter')
    await expect(total(page)).toHaveText('5,120 m/s')
    await button(page, 'Plans').click()
    await button(page, 'Save as').click()
    const field = page.getByLabel('Plan name', { exact: true })
    await field.fill('Landing')
    await field.press('Enter')
    await expect(plans(page).getByText('Named plan up to date')).toBeVisible()
    await expect(plans(page).getByText('Working plan saved locally')).toBeVisible()
    await button(page, 'Done').click()
    await page.getByRole('slider', { name: 'Delta-V reserve' }).press('ArrowRight')
    await expect.poll(async () => (await state(page)).current.draft.inputs.mission.redundancy).toBe(5)
    await expect(total(page)).toHaveText('5,376 m/s')
    const old = await state(page)
    const original = await preferences(page)
    assert.equal(old.named.length, 1)
    assert.equal(old.named[0].draft.inputs.mission.redundancy, 0)
    assert.equal(old.orbital, undefined)
    assert.equal(original[preference], 'advanced')
    assert.equal(original[marker], undefined)

    await load(page, v2)
    assert.deepEqual(await complete(page), fresh)
    assert.deepEqual(await state(page), old)
    assert.deepEqual(await preferences(page), { ...original, [marker]: '1' })
    await restored(page)

    // The restored route is local to Kerbin. Compare the rendered preview in
    // that frame and the authored stellar orbit separately.
    await load(page, v2, '/signals')
    await button(page, 'Place orbital relay').click()
    await page.getByRole('textbox', { name: 'Orbital radius (Gm)' }).fill('17')
    await page.getByRole('textbox', { name: 'Orbital angle (°)' }).fill('-90')
    const preview = page.getByTestId('orbital-relay-preview')
    await expect(preview).toBeVisible()
    const position = await preview.evaluate(el => [el.getAttribute('data-x-m'), el.getAttribute('data-y-m')])
    async function samePosition() {
      await expect(station(page)).toHaveAttribute('data-x-m', position[0])
      await expect(station(page)).toHaveAttribute('data-y-m', position[1])
    }
    await button(page, 'Confirm relay').press('Enter')
    await samePosition()
    await expect.poll(async () => (await state(page)).orbital?.draft.version).toBe(3)
    const next = await state(page)
    const settings = await preferences(page)
    const orbit = next.orbital.draft.inputs.signals.relays[0].orbit
    assert.equal(orbit.radiusM, 17e9)
    assert.equal(orbit.phaseRad, -Math.PI / 2)
    assert.deepEqual(next.current, old.current)
    assert.deepEqual(next.named, old.named)
    assert.deepEqual(await writes(page), [])

    await load(page, v1)
    await restored(page)
    await button(page, 'CommNet relay planner').click()
    await expect(button(relay, 'Advanced')).toHaveAttribute('aria-pressed', 'true')
    await button(relay, 'Close').click()
    await expect(relay).toBeHidden()
    assert.deepEqual(await state(page), next)
    assert.deepEqual(await preferences(page), settings)
    assert.deepEqual(await writes(page), [])

    await load(page, v2)
    await restored(page)
    assert.deepEqual(await writes(page), [])
    assert.deepEqual(await page.evaluate(() => performance.getEntriesByType('resource').filter(e => e.name.includes('WelcomeTour'))), [])
    await load(page, v2, '/signals')
    await samePosition()
    assert.deepEqual(await state(page), next)
    assert.deepEqual(await preferences(page), settings)
    assert.deepEqual(await writes(page), [])
    console.log('Same seven screens, one marker, named save, working draft and orbital state preserved', digest(v1), digest(v2))
  })
} finally { await browser.close() }
