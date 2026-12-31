// Advancing synthetic time only. Tests and measurements use the actual pair
// of kRPC clock results. No conversion of measured latency into game time.
import { expect } from '@playwright/test'
import { diagnostics, fixture, launch, stop } from './runtime.mjs'
import { target } from './release.mjs'

const browser = await launch()
const app = diagnostics()
const shots = process.argv.includes('--screenshots')

async function scenario(protocol, warp, action, profile = 'stock') {
  const options = ['--profile', profile, '--fast', '--warp', String(warp)]
  if (action === 'recover') options.push('--stall', '--recover')
  if (action === 'reverse') options.push('--reverse')
  if (action === 'reflect') options.push('--fault', 'reflect')
  if (action === 'uncertain') options.push('--uncertain')
  const core = fixture(protocol, 3, ...options)
  const page = await browser.newPage({ viewport: { width: 1440, height: 980 }, permissions: ['clipboard-read', 'clipboard-write'] })
  const at = id => page.locator('#' + id)
  const summary = async () => JSON.parse(await at('metrics').getAttribute('data-summary'))?.primary
  async function capture(name) {
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
    if (shots && protocol === 3) await page.screenshot({ fullPage: true, path: '../../docs/assets/krpc-review/' + name + '.png' })
  }
  try {
    await core.ready
    await page.goto('http://127.0.0.1:4179/')
    await expect(at('source')).toHaveText('Synthetic fixture')
    await expect(at('target')).toHaveText('ws://127.0.0.1:50011/')
    await at('version').selectOption(String(protocol))
    await at('connect').click()
    await expect(at('state')).toHaveText('Connected · idle', { timeout: 35000 })
    await at('mode').selectOption('analysis')
    await at('size').fill('1')
    if (action === 'screen') await at('duration').selectOption('cadence')
    await at('run').click()
    if (action === 'reverse' || action === 'reflect') {
      await expect(at('state')).toContainText(action === 'reverse' ? 'UT reversed' : 'Inconsistent frame', { timeout: 7500 })
      await expect(at('orbits')).toBeEmpty()
      await expect(at('clock')).toBeEmpty()
      await expect(at('vessels')).toBeEmpty()
      await expect.poll(() => page.workers().length).toBe(0)
      console.log(JSON.stringify({ protocol, profile, warp, action, disconnected: true }))
      return
    }
    if (action === 'uncertain') {
      await expect(at('quality')).toContainText('0.2400 s bracket exceeds the spatial uncertainty limit')
      await expect(at('state')).toHaveText('Connected · rejected')
      await expect(at('clock')).toBeEmpty()
      await expect(at('orbits')).toBeEmpty()
      await capture('combined-withheld')
      await at('stop').click()
      expect((await summary()).skew).toBeGreaterThan(0)
    } else if (profile !== 'stock') {
      // sqrt(1.4264336307375e12 / 550000) from Efil's release GM.
      for (const label of ['Efil', '100000.000 m', '1610.440 m/s', '30.0000°']) {
        await expect(at('orbits')).toContainText(label)
      }
      const local = async () => (await at('vectors').textContent()).match(/Parent frame \[([^\]]+)/)?.[1]
      const initial = await local()
      expect(initial).toBeTruthy()
      await expect.poll(async () => {
        const next = await local()
        return !!next && next !== initial
      }).toBe(true)
      if (profile === target) await capture('combined-orbit')
    }
    if (action === 'recover') {
      await expect.poll(async () => (await summary())?.n ?? 0, { timeout: 7500, intervals: [50] }).toBeGreaterThanOrEqual(2)
      await expect(at('quality')).toContainText('Return to 1×')
      await expect(at('clock')).toBeEmpty()
      await expect(at('orbits')).toBeEmpty()
      await expect(at('state')).toHaveText('Connected · rejected')
      expect((await summary()).span).toBeGreaterThan(1)
      await capture('warp-withheld')
      await expect(at('quality')).toHaveText('Fresh · coherent')
      await expect(at('orbits')).toContainText('Twin')
      await expect(at('quality')).not.toContainText('Return')
      await capture('warp-recovered')
      await at('stop').click()
      expect((await summary()).skew).toBeGreaterThan(0)
    } else await expect(at('stop')).toBeDisabled({ timeout: 35000 })

    const row = await summary()
    expect(row.calls).toBe(profile === 'stock' ? 65 : 161)
    expect(row.peak).toBeLessThanOrEqual(16)
    expect(row.n).toBe(row.accepted + row.skew)
    if (action === 'uncertain') expect(row.accepted).toBe(0)
    else if (warp === 1) expect(row.accepted).toBeGreaterThan(0)
    for (const phase of ['dispatch', 'opening', 'closing', 'decode', 'bodies', 'vessels', 'delivery', 'render', 'schedule']) {
      expect(row.timings[phase].n).toBe(row.n)
    }
    if (profile === target && action === 'screen') {
      await at('phases').locator('summary').click()
      await capture('combined-performance')
    }
    await at('copy').click()
    await expect(at('copied')).toHaveText('Aggregate copied')
    const copied = await page.evaluate(() => navigator.clipboard.readText())
    expect(copied).toContain('Scheduler delay')
    expect(copied).not.toMatch(/Twin|Test [0-9]|markers\[|sessionId|timeOrigin|pointer|clientX/)
    expect(core.prompts).toBe(1)
    console.log(JSON.stringify({ protocol, profile, warp, action, ...row }))
    await at('disconnect').click()
    await expect.poll(() => page.workers().length).toBe(0)
  } finally {
    await page.close()
    await stop(core)
  }
}

try {
  await app.ready
  for (const protocol of [3, 2]) {
    for (const warp of [1, 5, 100]) await scenario(protocol, warp, 'screen')
    await scenario(protocol, 100, 'recover')
    await scenario(protocol, 1, 'reverse')
    await scenario(protocol, 1, 'screen', target)
    await scenario(protocol, 1, 'screen', 'opm+kcalbeloh:1:wh')
    await scenario(protocol, 1, 'reflect', target)
    await scenario(protocol, 1, 'uncertain', target)
  }
} finally {
  await stop(app)
  await browser.close()
}
