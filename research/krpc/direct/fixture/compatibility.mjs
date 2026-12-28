import { expect } from '@playwright/test'
import { diagnostics, fixture, launch, stop } from './runtime.mjs'
import { target } from './release.mjs'

const browser = await launch()
const app = diagnostics()
const shots = process.argv.includes('--screenshots')

async function check(protocol, fault) {
  const count = 50
  const core = fixture(protocol, count, '--profile', target, ...fault ? ['--fault', fault] : [])
  const page = await browser.newPage({ viewport: { width: 1440, height: 980 }, permissions: ['clipboard-read', 'clipboard-write'] })
  const at = id => page.locator('#' + id)
  const errors = []
  page.on('pageerror', e => errors.push(e.name))
  const connect = async () => {
    await at('connect').focus()
    await page.keyboard.press('Enter')
  }
  async function capture(name) {
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
    if (shots && protocol === 3) await page.screenshot({ fullPage: true, path: '../../docs/assets/krpc-review/' + name + '.png' })
  }
  try {
    await core.ready
    await page.goto('http://127.0.0.1:4179/')
    await expect(at('target')).toHaveText('ws://127.0.0.1:50011/')
    await expect(at('source')).toHaveText('Synthetic fixture')
    await at('version').selectOption(String(protocol))
    await connect()
    if (fault === 'label') {
      await expect(at('state')).toHaveText('Connected · idle', { timeout: 35000 })
      await at('count').click()
      await expect(at('vessels')).toContainText('<b>private-label</b>')
      await expect(at('vessels').locator('b')).toHaveCount(0)
      await at('mode').selectOption('analysis')
      await at('size').fill('1')
      await at('run').click()
      await expect(at('orbits')).toContainText('<b>private-label</b>')
      await expect(at('orbits').locator('b')).toHaveCount(0)
      await at('stop').click()
      await at('copy').click()
      await expect(at('copied')).toHaveText('Aggregate copied')
      expect(await page.evaluate(() => navigator.clipboard.readText())).not.toMatch(/private|Twin|<b>|test-/)
      await at('disconnect').click()
      await expect(at('vessels')).toBeEmpty()
      await expect(at('orbits')).toBeEmpty()
      await expect.poll(() => page.workers().length).toBe(0)
    } else if (fault) {
      await expect(at('compatibility')).toBeVisible({ timeout: 35000 })
      await expect.poll(() => page.workers().length).toBe(0)
      await expect(at('controls')).toBeHidden()
      await expect(at('run')).toBeDisabled()
      await expect(at('clock')).toBeEmpty()
      await expect(at('vessels')).toBeEmpty()
      await expect(at('stats')).toBeEmpty()
      await expect(at('failureSummary')).toContainText(fault === 'partial'
        ? 'expected 63 or 65 · observed 64' : 'expected 65 · observed 65')
      await expect(at('failureSummary')).toContainText({
        partial: 'Missing ID · kcalbeloh:wh3141b',
        epoch: 'Unavailable reference', distance: 'Orbital period', alias: 'Unrecognized or duplicate object #',
      }[fault])
      await at('copyFailure').focus()
      await page.keyboard.press('Enter')
      await expect(at('failureCopied')).toHaveText('Report copied')
      const copy = await page.evaluate(() => navigator.clipboard.readText())
      expect(copy).toBe(await at('failureSummary').textContent())
      expect(copy).not.toMatch(/private|device|unknown private|Twin|Test [0-9]|Vessel|UT |<|[a-f0-9]{25}/)
      expect(copy.length).toBeLessThan(640)
      expect(core.inventories).toBe(0)
      expect(core.prompts).toBe(1)
      if (fault === 'epoch') await capture('unverified')
      await page.setViewportSize({ width: 320, height: 760 })
      await capture('unverified-' + fault + '-compact')
      if (fault === 'alias' || fault === 'partial') {
        await at('clearFailure').click()
        await expect(at('connect')).toBeFocused()
      } else if (fault === 'distance') {
        await at('version').selectOption(protocol === 3 ? '2' : '3')
      } else {
        await connect()
        await expect(at('compatibility')).toBeHidden()
        await expect(at('failureSummary')).toBeEmpty()
        await expect(at('compatibility')).toBeVisible({ timeout: 35000 })
        expect(core.inventories).toBe(0)
        await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent('pagehide')))
      }
      await expect(at('compatibility')).toBeHidden()
      await expect(at('failureSummary')).toBeEmpty()
    } else {
      await expect(at('state')).toHaveText('Connected · idle', { timeout: 35000 })
      await expect(at('profile')).toContainText('OPM + Kcalbeloh · wormholes on · DistanceFactor 0.1')
      await expect(at('settings')).toContainText('27.18 Tm')
      await expect(at('scope')).toContainText('Synthetic match only')
      await expect(at('mode')).toHaveValue('inventory')
      await expect(at('run')).toBeDisabled()
      await expect(at('clock')).toBeEmpty()
      await capture('combined')
      await at('mode').selectOption('mixed')
      await at('count').click()
      await at('vessels').getByRole('checkbox', { name: 'Select 1. Twin' }).check()
      await at('vessels').getByRole('checkbox', { name: 'Track 2. Twin' }).check()
      await at('next').click()
      await at('vessels').getByRole('checkbox', { name: 'Select 30. Test 30' }).check()
      await at('tracks').fill('50')
      await expect(at('count')).toContainText('50 discovered · 2 selected · 50 tracked')
      await expect(at('range')).toHaveText('26–50 of 50')
      await capture('combined-inventory')
      await page.setViewportSize({ width: 390, height: 844 })
      await capture('combined-compact')
      await page.setViewportSize({ width: 320, height: 720 })
      await at('prev').click()
      await expect(at('vessels').getByRole('checkbox', { name: 'Select 1. Twin' })).toBeChecked()
      await capture('combined-narrow')
      await at('disconnect').click()
      await expect(at('profile')).toBeEmpty()
      await expect(at('vessels')).toBeEmpty()
      await expect.poll(() => page.workers().length).toBe(0)
    }
    expect(errors).toEqual([])
    console.log('P' + protocol, fault || 'target', 'passed')
  } finally {
    await page.close()
    await stop(core)
  }
}

try {
  await app.ready
  for (const protocol of [3, 2]) {
    for (const fault of ['epoch', 'distance', 'alias', 'partial', 'label', '']) await check(protocol, fault)
  }
} finally {
  await stop(app)
  await browser.close()
}
