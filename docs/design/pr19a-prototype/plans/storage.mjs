// Follow e2e/fixtures/campaignBundle.ts. No server, files, real origins or shared browser contexts.
import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { chromium } from '@playwright/test'
import { build } from 'vite'

const result = await build({
  configFile: false, logLevel: 'silent',
  plugins: [{
    name: 'study-namespace',
    transform(code, id) {
      if (id.endsWith('/src/build/runtime.ts')) return code.replace('deployment.storagePrefix', '"study-only:"')
    },
  }],
  build: { write: false, lib: {
    entry: fileURLToPath(new URL('./storage.ts', import.meta.url)), name: 'Study', formats: ['iife'],
  } },
})
const content = (Array.isArray(result) ? result[0] : result).output.find(entry => entry.type === 'chunk').code
const executablePath = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH
  ?? (existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined)
const browser = await chromium.launch({ executablePath })

async function run(operation, arg) {
  const page = await browser.newPage({ serviceWorkers: 'block' })
  try {
    const url = 'http://127.0.0.1/__study'
    await page.route('**/*', route => route.request().url() === url
      ? route.fulfill({ contentType: 'text/html', body: '<!doctype html>' })
      : route.abort())
    await page.goto(url)
    await page.addScriptTag({ content })
    return await page.evaluate(operation, arg)
  } finally { await page.close() }
}

try {
  console.log(browser.version())
  for (const events of [6, 500]) {
    const { text, ...results } = await run(count => window.Study.measure(count), events)
    const databases = await run(doc => window.Study.verify(doc), text)
    assert.deepEqual(databases, ['study-only:ksp-deltav:campaigns'])
    console.log(JSON.stringify(results, null, 2))
  }
} finally { await browser.close() }
