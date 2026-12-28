// Released cores, independent orbital vectors, synthetic service only.
import { expect } from '@playwright/test'
import { diagnostics, fixture, launch, stop } from './runtime.mjs'
import { target } from './release.mjs'

const browser = await launch()
const app = diagnostics()
const shots = process.argv.includes('--screenshots')

async function run(protocol, fault = '') {
  const core = fixture(protocol, 50, '--fast', '--profile', target, '--region', 'duna',
    '--trace', '--fault', fault, ...fault ? [] : ['--uncertain'])
  const page = await browser.newPage({ viewport: { width: 1400, height: 980 }, permissions: ['clipboard-read','clipboard-write'] })
  const at = id => page.locator('#' + id)
  const errors = []
  page.on('pageerror', e => errors.push(e.name))
  const select = (id, value) => at(id).selectOption(value)
  const click = id => at(id).click()
  async function capture(name) {
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
    if (shots && protocol === 3) await page.screenshot({ fullPage: true, path: '../../docs/assets/krpc-review/hybrid-' + name + '.png' })
  }
  async function start(mode, count) {
    await select('mode', mode)
    if (count) await at('size').fill(String(count))
    await click('run')
  }
  try {
    await Promise.all([app.ready, core.ready])
    await page.goto('http://127.0.0.1:4179/')
    await expect(at('source')).toHaveText('Synthetic fixture')
    await expect(at('target')).toHaveText('ws://127.0.0.1:50011/')
    await select('version', String(protocol))
    await click('connect')
    if (fault === 'distance') {
      await expect(at('failureSummary')).toContainText('Kcalbeloh')
      expect(core.inventories).toBe(0)
      await capture('mismatch')
      return
    }
    await expect(at('state')).toHaveText('Connected · idle', { timeout: 35000 })
    await expect.poll(() => core.calls).toBe(1148)
    if (fault === 'mirror') {
      await select('mode', 'model')
      await select('checks', 'on')
      await start('model')
      await expect(at('state')).toContainText('Inconsistent frame')
      await expect(at('geometry')).toBeEmpty()
      await expect(at('clock')).toBeEmpty()
      return
    }
    await click('copyProfile')
    await expect(at('profileCopied')).toContainText('Report copied')
    expect(await page.evaluate(() => navigator.clipboard.readText())).not.toMatch(/Twin|vessel|orbiting|discovered/)
    await select('duration', '0')
    await start('model')
    await expect(at('geometry')).toContainText('3 modeled')
    await expect(at('age')).toContainText('7 calls')
    await capture('path')
    await select('view', 'system')
    await select('date', 'manual')
    await at('manual').fill('1650000')
    await expect(at('geometry')).toContainText('65 modeled')
    await click('history')
    await click('plus')
    await page.locator('#sky').press('ArrowRight')
    await click('fit')
    for (const v of ['path', 'system', 'path', 'system']) await select('view', v)
    await expect(at('geometry')).toContainText('manual UT 1650000')
    await expect(at('graphText')).toContainText('local samples', { timeout: 15000 })
    await capture('system')
    await page.setViewportSize({ width: 390, height: 844 })
    await select('date', 'follow')
    await expect(at('geometry')).toContainText('follow UT')
    await capture('compact')
    await click('stop')
    expect(core.motions).toBe(0)
    await page.setViewportSize({ width: 1400, height: 980 })
    await select('mode', 'coherent')
    await at('size').fill('1')
    for (const region of ['moon','outer','cross','fast']) {
      await select('region', region)
      await expect(at('run')).toBeDisabled()
    }
    await select('region', 'path')
    await select('checks', 'on')
    await select('view', 'path')
    await click('run')
    await expect(at('age')).toContainText('37 calls')
    await expect(at('coverage')).toContainText('Primary measured 3')
    await expect(at('comparison')).toContainText('18 calls')
    await capture('coherent')
    await click('stop')
    await at('phases').locator('summary').click()
    await capture('timing')
    await click('copy')
    await expect(at('copied')).toContainText('copied')
    const copied = await page.evaluate(() => navigator.clipboard.readText())
    expect(copied).toContain('Independent validation')
    expect(copied).not.toMatch(/Twin|1650000|sessionId|parentId|test-|orbiting/i)
    await at('phases').locator('summary').click()
    await start('analysis', 1)
    await expect(at('quality')).toContainText('spatial uncertainty')
    await expect(at('orbits')).toBeEmpty()
    await capture('full')
    await click('stop')
    await start('coherent', 10)
    await expect(at('age')).toContainText('208 calls')
    await select('mode','background')
    await at('tracks').fill('10')
    await click('run')
    await expect(at('mapAge')).toContainText('54 calls')
    await capture('markers')
    // Switch intent during a real read, then tear down while it drains.
    await select('mode','detailed')
    await at('size').fill('10')
    const sent = core.calls
    await click('run')
    await expect.poll(() => core.calls, { intervals: [1,5,10] }).toBeGreaterThan(sent)
    await select('mode','model')
    await expect(at('vectors')).toBeEmpty()
    await click('run')
    await expect(at('age')).toContainText('7 calls')
    await click('disconnect')
    await expect(at('geometry')).toBeEmpty()
    await expect(at('markers')).toBeEmpty()
    await expect.poll(() => page.workers().length).toBe(0)
    expect(await page.evaluate(() => localStorage.length + sessionStorage.length)).toBe(0)
    expect(core.prompts).toBe(1)
    // Each explicit reconnect must install its own teardown handlers.
    for (const event of ['pagehide', 'freeze']) {
      await click('connect')
      await expect(at('state')).toHaveText('Connected · idle', { timeout: 35000 })
      await start('model')
      await expect(at('age')).toContainText('7 calls')
      await page.evaluate(type => {
        if (type === 'pagehide') window.dispatchEvent(new PageTransitionEvent(type))
        else document.dispatchEvent(new Event(type))
      }, event)
      await expect(at('state')).toHaveText('Disconnected')
      await expect(at('connect')).toBeEnabled()
      await expect(at('geometry')).toBeEmpty()
      await expect.poll(() => page.workers().length).toBe(0)
    }
    expect(core.prompts).toBe(3)
    expect(errors).toEqual([])
  } finally {
    await page.close()
    await stop(core)
  }
}

try {
  for (const protocol of [3,2]) {
    for (const fault of ['', 'mirror', 'distance']) await run(protocol, fault)
    console.log('P' + protocol, 'clock-only trace, scoped control, mirror, mismatch, switches, expiry and privacy passed')
  }
} finally {
  await stop(app)
  await browser.close()
}
