// Run only against the synthetic server and the local fixture build.
// Uses the repository's existing Playwright installation.
import { existsSync } from 'node:fs'
import { chromium, expect } from '@playwright/test'

const executablePath = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH
  ?? (existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined)
const browser = await chromium.launch({ executablePath })
try {
  const page = await browser.newPage()
  const workers = []
  page.on('worker', worker => workers.push(worker.url()))
  await page.goto('http://127.0.0.1:4179/')
  const at = id => page.locator('#' + id)
  await expect(at('target')).toHaveText('kRPC 0.8.0 · Synthetic fixture · ws://127.0.0.1:50011/')
  await expect(at('state')).toHaveText('Disconnected')
  expect(workers).toHaveLength(0)
  await at('connect').click()
  await expect(at('state')).toHaveText('fresh', { timeout: 35000 })
  await expect(at('stats')).toContainText('17 bodies · 200 vessels')
  await expect(at('clock')).toContainText('UT -0.25 → -0.25 s')
  await expect(at('positions')).toBeHidden()
  await at('spatial').check()
  await expect(at('vectors')).toContainText('Minmus')
  await expect(at('vectors')).not.toContainText('Parent frame')
  await at('count').click()
  const boxes = at('vessels').getByRole('checkbox')
  await expect(boxes).toHaveCount(200)
  await boxes.first().check()
  await expect(at('vectors')).toContainText('1. Twin · Mun')
  await expect(at('vectors')).toContainText('Parent frame [250000.000, 1000.000, 0.000] m')
  for (let i = 1; i < 5; i++) await boxes.nth(i).check()
  await expect(boxes.nth(5)).toBeDisabled()
  await expect(at('vectors')).toContainText('5. Test 5 · Mun')
  await expect(at('vectors')).toContainText('2. Twin · Mun')
  await expect(at('vectors')).toContainText('3. Unnamed · Mun')
  await expect(at('age')).toContainText('141 calls')
  await at('disconnect').click()
  await expect(at('state')).toHaveText('disconnected')
  await expect(boxes).toHaveCount(0)
  for (const id of ['vectors', 'frame', 'clock', 'stats', 'bodies']) await expect(at(id)).toHaveText('')
  expect(await page.evaluate(async () => [localStorage.length, sessionStorage.length, (await indexedDB.databases()).length])).toEqual([0, 0, 0])
  expect(workers).toHaveLength(1)
  console.log('Synthetic provider passed, including five selections, teardown and storage isolation.')
} finally {
  await browser.close()
}
