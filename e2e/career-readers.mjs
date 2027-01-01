// Feed the synthetic download from career.spec.ts through both production readers.
// Switch the served build for one loopback origin so IndexedDB survives rollback.
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { chromium, expect } from '@playwright/test'
import { readAttached } from './fixtures/attachedPlans.ts'
import { inspect, inspection, row } from './fixtures/eventSignals.ts'
import { button } from './fixtures/timeline.ts'

const [file, base = '4218', candidate = '4219'] = process.argv.slice(2)
for (const port of [base, candidate]) assert.match(port, /^\d{1,5}$/)
assert.notEqual(base, candidate)
const bytes = await readFile(file)
const { campaign } = JSON.parse(bytes)
const event = campaign.missions[0].events.find(e => e.utS === 9_201_000.5)
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM ?? '/usr/bin/chromium' })
const baseURL = 'http://127.0.0.1:' + base

async function readThrough(ports, buffer) {
  const page = await browser.newPage({ baseURL, serviceWorkers: 'block' })
  let source, initial
  await page.route('**/*', async route => {
    const url = new URL(route.request().url())
    if (url.origin !== baseURL) return route.abort()
    url.port = source
    await route.fulfill({ response: await route.fetch({ url: url.href, maxRedirects: 0 }) })
  })
  for (const port of ports) {
    source = port
    await page.goto('/timeline')
    if (!initial) {
      await button(page, 'Restore backup').click()
      await page.locator('input[type=file]').setInputFiles({ name: 'Duna.json', mimeType: 'application/json', buffer })
      await button(page, 'Confirm restore').click()
      await page.locator('.tl .campaign').waitFor()
      initial = await readAttached(page, campaign.id)
    } else await page.getByRole('button', { name: /Red Horizon.*Open/ }).click()
    await page.locator('.tl .campaign').click()
    page.once('dialog', d => d.accept())
    const download = page.waitForEvent('download')
    await button(page, 'Export backup').click()
    buffer = await readFile(await (await download).path())
    assert.deepEqual(buffer, bytes)
    await button(page, 'Close dialog').click()
    await button(page, 'Agenda').click()
    await row(page, event.id).click()
    await inspect(page).click()
    const dialog = inspection(page)
    await expect(dialog.locator('.inspection-strength')).toHaveText('25.41%')
    await dialog.locator('summary').click()
    if (port === candidate) {
      await button(page, 'Recheck').click()
      await expect(dialog).toContainText('Up to date.')
    } else await expect(button(page, 'Recheck')).toHaveCount(0)
    await button(page, 'Return to Timeline').click()
    await expect(inspect(page)).toBeFocused()
    assert.deepEqual(await readAttached(page, campaign.id), initial)
    console.log(port, buffer.length, 'bytes identical, generation unchanged')
  }
  await page.close()
  return buffer
}

try {
  const exported = await readThrough([base, candidate, base, candidate], bytes)
  await readThrough([base], await readThrough([candidate], exported))
} finally { await browser.close() }
