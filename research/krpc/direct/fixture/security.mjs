// Fixed local synthetic server only. No game connection, browser overrides
// or raw messages in the output.
import { setTimeout as wait } from 'node:timers/promises'
import { expect } from '@playwright/test'
import { diagnostics, fixture, launch, stop } from './runtime.mjs'
import { exerciseWire } from './wire-check.mjs'

const browser = await launch()
const app = diagnostics()

async function scenario(protocol, flag, run) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } })
  const at = id => page.locator('#' + id)
  const core = fixture(protocol, 3, ...flag ? [flag] : [])
  let workers = 0
  page.on('worker', () => workers++)
  try {
    await core.ready
    await page.goto('http://127.0.0.1:4179/')
    await expect(at('source')).toHaveText('Synthetic fixture')
    await expect(at('target')).toHaveText('ws://127.0.0.1:50011/')
    await at('version').selectOption(String(protocol))
    async function connect() {
      const expected = workers + 1
      await at('connect').click()
      await expect.poll(() => workers).toBe(expected)
    }
    async function ended(message) {
      await expect(at('state')).toContainText(message, { timeout: 15000 })
      await expect(at('stats')).toBeEmpty()
      await expect(at('vessels')).toBeEmpty()
      await expect(at('vectors')).toBeEmpty()
      await expect(at('markers')).toBeEmpty()
      await expect.poll(() => page.workers().length).toBe(0)
      await expect(at('version')).toBeEnabled()
      expect(workers).toBe(1)
    }
    async function shot(name) {
      if (protocol === 3 && process.argv.includes('--screenshots')) {
        await page.screenshot({ fullPage: true, path: '../../docs/assets/krpc-review/' + name + '.png' })
      }
    }
    const ready = () => expect(at('state')).toHaveText('Connected · idle', { timeout: 35000 })
    await run({ page, at, core, connect, ready, ended, shot })
    console.log('Protocol', protocol, flag || run.name, 'passed')
  } finally {
    if (process.platform === 'linux' && core.exitCode === null && !core.signalCode) core.kill('SIGCONT')
    await page.close()
    await stop(core)
  }
}

try {
  await app.ready
  for (const protocol of [3, 2]) {
    await scenario(protocol, '', async function mismatch({ at, connect, ended, shot }) {
      await at('version').selectOption(protocol === 2 ? '3' : '2')
      await connect()
      await ended('mismatch')
      await shot('mismatch')
    })
    await scenario(protocol, '--wrong-version', async ({ connect, ended }) => {
      await connect()
      await ended('mismatch')
    })
    await scenario(protocol, '--deny', async ({ connect, core, ended }) => {
      await connect()
      await ended('denied')
      expect(core.prompts).toBe(1)
    })
    await scenario(protocol, '--https', async ({ connect, core, ended }) => {
      // The exact HTTPS origin excludes the local HTTP page before approval.
      await connect()
      await ended('allowed origin')
      expect(core.prompts).toBe(0)
    })
    await scenario(protocol, '--skew', async ({ at, connect, ready, shot }) => {
      await connect()
      await ready()
      await at('mode').selectOption('analysis')
      await at('size').fill('3')
      await at('run').click()
      await expect(at('quality')).toContainText('temporal skew')
      await expect(at('metrics')).toContainText('4.0000 s')
      await expect(at('orbits')).toBeEmpty()
      await expect(at('state')).toHaveText('Connected · rejected')
      await shot('skew')
    })
    await scenario(protocol, '--manual', async ({ core, at, connect, ready, ended }) => {
      await connect()
      await expect.poll(() => core.prompts).toBe(1)
      await expect(at('state')).toHaveText('awaiting approval')
      await expect(at('stats')).toBeEmpty()
      core.stdin.write('allow\n')
      await ready()
      await at('mode').selectOption('background')
      await at('tracks').fill('3')
      await at('delay').selectOption('5')
      await at('run').click()
      await expect(at('markers')).toContainText('Twin')
      await expect(at('mapAge')).toContainText('Stale')
      await expect(at('markers')).toBeEmpty()
      await stop(core)
      await ended('Socket unavailable')
    })
    await scenario(protocol, '', async function recovery({ page, core, at, connect, ready, ended }) {
      // New explicit session after the previous server interruption.
      await connect()
      await ready()
      await at('disconnect').click()
      await ended('Disconnected')
      await exerciseWire(page, protocol)
      if (process.platform !== 'linux') return
      await connect()
      await ready()
      await at('mode').selectOption('detailed')
      await at('size').fill('3')
      core.kill('SIGSTOP')
      await at('run').click()
      await wait(2700)
      core.kill('SIGCONT')
      await expect(at('quality')).toContainText('processing budget')
      await expect(at('orbits')).toBeEmpty()
      await expect(at('orbits')).toContainText('Twin')
      core.kill('SIGSTOP')
      await expect(at('state')).toContainText('Timed out', { timeout: 12000 })
      await expect(at('orbits')).toBeEmpty()
      await expect.poll(() => page.workers().length).toBe(0)
      const result = JSON.parse(await at('metrics').getAttribute('data-summary'))
      expect(result.primary).toMatchObject({ timeout: 1, duration: 1 })
    })
  }
} finally {
  await stop(app)
  await browser.close()
}
