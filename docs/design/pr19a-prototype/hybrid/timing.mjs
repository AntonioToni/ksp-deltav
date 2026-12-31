// Mounted Mission → independent copy review only. Never activate the save button.
// Run the original and refined study servers at 4319 and 4320 respectively.
import assert from 'node:assert/strict'
import { chromium } from '@playwright/test'

const started = performance.now()
const browser = await chromium.launch({
  executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH ?? '/usr/bin/chromium',
})

function summary(samples) {
  const values = samples.toSorted((a, b) => a - b)
  const n = values.length
  const low = Math.floor((n - 1) / 2)
  const high = Math.floor(n / 2)
  return {
    n,
    median: +((values[low] + values[high]) / 2).toFixed(1),
    p95: +values[Math.ceil(0.95 * n) - 1].toFixed(1),
  }
}

// Start at the actual action, after Playwright auto-waits and section selection.
// Require an enabled primary through a further pair of animation frames.
async function measure(trigger, original) {
  return trigger.evaluate(async (control, original) => {
    const frame = () => new Promise(resolve => requestAnimationFrame(resolve))
    const primary = () => document.querySelector('.study footer button.primary:enabled')
    if (!original && (control.selectedIndex !== 0 || control.options[1]?.text !== 'Red Horizon › Duna expedition')) {
      throw Error('Expected the unset destination followed by the Duna expedition.')
    }
    await frame()
    const start = performance.now()
    if (original) control.click()
    else {
      control.selectedIndex = 1
      control.dispatchEvent(new Event('change', { bubbles: true }))
    }
    for (let i = 0; i < 180; i++) {
      await frame()
      const ready = primary()
      if (!ready || (original && ready.textContent !== 'Save copy & checklist')) continue
      await frame()
      await frame()
      if (primary() === ready) return performance.now() - start
    }
    throw Error('Copy preview did not settle.')
  }, original)
}

async function sample(mode, width, dense) {
  const original = mode === 'original'
  const url = new URL(original ? 'http://127.0.0.1:4319/?flow=H&mission' : 'http://127.0.0.1:4320/')
  if (dense) url.searchParams.set('dense', '1')
  const page = await browser.newPage({
    viewport: { width, height: width === 390 ? 844 : 900 },
    hasTouch: width === 390, reducedMotion: 'reduce', serviceWorkers: 'block',
  })
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  page.on('request', request => {
    if (new URL(request.url()).origin !== url.origin) errors.push('Unexpected request outside the study.')
  })
  const button = name => page.getByRole('button', { name, exact: true })
  const dialog = page.locator('.study')
  const contents = () => page.evaluate(old => (old ? window.studyState() : window.study.read()).catalog, original)
  try {
    await page.goto(url.href)
    if (!original) await button('Show breakdown').click()
    await button('Add to Timeline').waitFor()
    await page.evaluate(() => document.fonts.ready)
    const before = await contents()
    const { missions } = before[0]
    assert.equal(missions.flatMap(mission => mission.events).length, dense ? 1900 : 9)
    assert.equal(missions[0].title, 'Duna expedition')
    const times = []
    for (let trial = 0; trial < 11; trial++) {
      await button('Add to Timeline').click()
      if (original) {
        const mission = dialog.getByLabel('Campaign mission')
        assert.match(await mission.locator('option:checked').innerText(), /^1 · Duna expedition · /)
      } else {
        for (const name of ['Network & Deployment', 'Signals', /10 unscheduled maneuvers/i]) {
          const section = dialog.getByRole('checkbox', { name, exact: typeof name === 'string' })
          assert.equal(await section.isChecked(), false)
          if (mode === 'all') await section.check()
        }
      }
      const trigger = original ? button('Choose plan') : dialog.getByLabel('Campaign and mission')
      times.push(await measure(trigger, original))
      if (original) {
        assert.equal(await dialog.locator('footer button.primary').innerText(), 'Save copy & checklist')
        assert.equal(await dialog.locator('input[type=checkbox]:checked').count(), 4)
      } else {
        for (const name of ['Network & Deployment', 'Signals', /10 unscheduled maneuvers/i]) {
          assert.equal(await dialog.getByRole('checkbox', { name, exact: typeof name === 'string' }).isChecked(), mode === 'all')
        }
        assert.equal(await trigger.evaluate(select => select.selectedIndex), 1)
        assert.equal(await dialog.locator('footer button.primary').innerText(), mode === 'all' ? 'Add plan & checklist' : 'Add plan')
        assert.equal(await dialog.getByRole('checkbox', { name: 'Mission route', exact: true }).isChecked(), true)
      }
      await page.keyboard.press('Escape')
      await dialog.waitFor({ state: 'hidden' })
    }
    assert.deepEqual(await contents(), before)
    assert.deepEqual(errors, [])
    return times
  } finally { await page.close() }
}

try {
  console.log('Chromium', browser.version(), '· preview milliseconds')
  for (const width of [1440, 390]) for (const dense of [false, true]) {
    const cells = { original: [], mission: [], all: [] }
    const modes = Object.keys(cells)
    for (const order of [modes, modes.toReversed()]) {
      for (const mode of order) cells[mode].push(await sample(mode, width, dense))
    }
    for (const [mode, trials] of Object.entries(cells)) {
      const first = trials.map(row => row[0])
      const warm = trials.flatMap(row => row.slice(1))
      console.log(JSON.stringify({ width, dense, mode, first: summary(first), warm: summary(warm) }))
    }
  }
} finally {
  await browser.close()
  console.log('Runner wall seconds', ((performance.now() - started) / 1000).toFixed(1))
}
