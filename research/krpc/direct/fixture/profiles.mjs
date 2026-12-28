// Both unmodified server cores, their matching SDKs and real worker guards.
import { expect } from '@playwright/test'
import { profiles, target } from './release.mjs'
import { diagnostics, fixture, launch, stop } from './runtime.mjs'

const browser = await launch()
const app = diagnostics()
try {
  await app.ready
  for (const id of [target, ...profiles.filter(p => p !== target)]) {
    for (const protocol of [3, 2]) {
      const n = id === target ? 50 : 3
      const core = fixture(protocol, n, '--profile', id)
      const page = await browser.newPage()
      const at = id => page.locator('#' + id)
      try {
        await core.ready
        await page.goto('http://127.0.0.1:4179/')
        await expect(at('target')).toHaveText('ws://127.0.0.1:50011/')
        await expect(at('source')).toHaveText('Synthetic fixture')
        await at('version').selectOption(String(protocol))
        await at('connect').click()
        await expect(at('state')).toHaveText('Connected · idle', { timeout: 35000 })
        await expect(at('mode')).toHaveValue('inventory')
        expect(core.inventories).toBe(1)
        const b = (id.startsWith('opm') ? 32 : 17) + (id.includes('+') ? id.endsWith(':wh') ? 33 : 31 : 0)
        const calls = 3 + (b === 17 ? 12 : 13) * b + 6 * n
        const data = JSON.parse(await at('stats').getAttribute('data-discovery'))
        expect(data.calls).toBe(calls)
        expect(data.peak).toBeLessThanOrEqual(16)
        await expect(at('stats')).toContainText(b + ' bodies')
        if (id.includes('+')) {
          await expect(at('profile')).toContainText('DistanceFactor ' + id.split(':')[1])
          await expect(at('bodies')).toContainText('Simetra · SimeSystem')
        }
        await at('mode').selectOption('analysis')
        await at('size').fill('3')
        await at('run').click()
        await expect(at('age')).toContainText((12 + 2 * b + 57) + ' calls', { timeout: 6500 })
        await expect(at('quality')).toContainText('Fresh')
        await at('disconnect').click()
        await expect(at('vessels')).toBeEmpty()
        await expect.poll(() => page.workers().length).toBe(0)
        console.log('P' + protocol, id, b, n, calls, 'verified')
      } finally {
        await page.close()
        await stop(core)
      }
    }
  }
} finally {
  await stop(app)
  await browser.close()
}
