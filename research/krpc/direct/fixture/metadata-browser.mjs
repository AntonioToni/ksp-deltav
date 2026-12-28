// Run from research/krpc after catalog-scale.mjs. Only synthetic listeners.
import assert from 'node:assert/strict'
import { pathToFileURL } from 'node:url'
import { expect, firefox } from '@playwright/test'
import { diagnostics, catalogFixture, launch, stop } from './runtime.mjs'
import { target } from './release.mjs'

// Shared by Playwright and Firefox WebDriver BiDi.
export async function metadataBrowser(browser, gecko, bidi = false) {
  const app = diagnostics()
  try {
    await app.ready
    for (const protocol of [2, 3]) {
      const page = await browser.newPage(gecko ? {} : { permissions: ['clipboard-read', 'clipboard-write'] })
      const text = id => page.$eval('#' + id, el => el.textContent)
      const click = id => page.click('#' + id)
      const errors = []
      page.on('pageerror', error => {
        // Firefox BiDi also surfaces the automatic favicon request. Keep
        // default-src 'none' and report that specific local denial separately.
        if (gecko && error.message.startsWith('Content-Security-Policy:')
          && error.message.includes('(img-src) at http://127.0.0.1:4179/favicon.ico ')
          && error.message.includes("default-src 'none'")) {
          console.log('Firefox blocked the local favicon under default-src')
        } else errors.push('page error')
      })
      page.setDefaultTimeout(35000)
      try {
        await page.bringToFront()
        await page.goto('http://127.0.0.1:4179/')
        assert.equal(await text('target'), 'ws://127.0.0.1:50011/')
        assert.equal(await text('source'), 'Synthetic fixture')
        if (bidi) await page.select('#version', String(protocol))
        else await page.selectOption('#version', String(protocol))
        for (const variant of ['limit', 'signature', protocol === 3 ? 'mods' : 'large']) {
          const core = catalogFixture(protocol, variant, '--fast', '--profile', target)
          try {
            await core.ready
            assert.equal(core.prompts, 0)
            await click('connect')
            await page.waitForFunction(() => document.getElementById('state').textContent === 'Connected · idle'
              || !document.getElementById('compatibility').hidden)
            if (variant === 'limit' || variant === 'signature') {
              const summary = await text('failureSummary')
              assert(variant === 'limit' ? /limit exceeded.*\nStage · Service catalog\nBytes \d+ · Services seen 65/.test(summary)
                : /signature mismatch.*\nStage · Reviewed declarations\nBytes \d+ · Services seen 15/.test(summary))
              assert(summary.length < 400 && !/SyntheticPanel|SyntheticLens|SyntheticOffset|private|Twin|[<>]|file:|Error:/.test(summary))
              assert(await page.evaluate(() => document.getElementById('controls').hidden
                && document.getElementById('run').disabled && !/SyntheticPanel|SyntheticLens/.test(document.body.innerText)))
              for (const id of ['vessels','stats','clock']) assert.equal(await text(id), '')
              await click('copyFailure')
              await page.waitForFunction(() => document.getElementById('failureCopied').textContent !== '')
              assert.equal(await text('failureCopied'), 'Report copied')
              if (gecko) {
                // Firefox requires a user gesture to paste. Read back this
                // copy in a transient field without overriding clipboard APIs.
                await page.evaluate(() => document.body.appendChild(document.createElement('textarea')).focus())
                await page.keyboard.down('Control')
                await page.keyboard.press('v')
                await page.keyboard.up('Control')
                await page.waitForFunction(() => document.activeElement.value?.length > 0)
                assert.equal(await page.evaluate(() => document.activeElement.value) === summary, true)
                await page.evaluate(() => document.activeElement.remove())
              } else assert.equal(await page.evaluate(() => navigator.clipboard.readText()) === summary, true)
              if (variant === 'limit') {
                await click('clearFailure')
                assert.equal(await text('failureSummary'), '')
              }
              assert.equal(core.calls, 1)
              assert.equal(core.inventories, 0)
            } else {
              assert.equal(await text('state'), 'Connected · idle')
              assert.equal(await text('failureSummary'), '')
              assert.match(await text('stats'), /65 bodiesVessels50 /)
              const stats = await page.$eval('#stats', el => JSON.parse(el.dataset.discovery))
              assert.equal(stats.calls, 1148)
              assert(stats.peak <= 16)
              assert.equal(core.inventories, 1)
              assert.equal(core.calls, 1148)
              await click('disconnect')
              await page.waitForFunction(() => !document.getElementById('connect').disabled)
              assert.equal(await text('stats'), '')
            }
            if (!bidi) await expect.poll(() => page.workers().length).toBe(0)
            assert.equal(core.prompts, 1)
            assert.deepEqual(errors, [])
            console.log('Browser', await browser.version(), protocol, variant, 'passed')
          } finally { await stop(core) }
        }
      } finally { await page.close() }
    }
  } finally { await stop(app) }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const gecko = process.argv.includes('--firefox')
  const browser = gecko ? await firefox.launch() : await launch()
  try { await metadataBrowser(browser, gecko) } finally { await browser.close() }
}
